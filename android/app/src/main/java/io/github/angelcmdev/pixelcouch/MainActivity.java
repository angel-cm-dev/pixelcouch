package io.github.angelcmdev.pixelcouch;

import android.app.*;
import android.content.*;
import android.database.Cursor;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.*;
import android.provider.OpenableColumns;
import android.text.*;
import android.util.Log;
import android.view.*;
import android.view.animation.Interpolator;
import android.widget.*;
import androidx.recyclerview.widget.*;
import java.io.InputStream;
import java.util.*;

/** The library: one design that adapts to phones, tablets and TVs of any size. */
public class MainActivity extends Activity implements UsbPad.Changed, android.hardware.input.InputManager.InputDeviceListener {
    private boolean tv;
    private SkyView sky;
    private RecyclerView grid;
    private TextView heroTitle, heroMeta, heroLabel, empty;
    private ImageView heroArt;
    private EditText search;
    private LinearLayout tabs, heroBox;
    private Panel panel;
    private FrameLayout root;
    private String tab = "all", query = "";
    private List<Library.Game> shown = new ArrayList<>();
    private Set<String> favorites = new HashSet<>();
    private final Adapter adapter = new Adapter();
    private Receiver receiver;
    private final Handler main = new Handler(Looper.getMainLooper());
    private int columns, cell, artH;
    private boolean launching, firstFocus = true;
    private Library.Game hero;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        tv = Ui.isTv(this);
        Ui.immersive(this);
        Theme.load(this);
        Sfx.init(this);
        if (Library.all().isEmpty()) Library.cached(this); // shows the last library at once
        build();
        if (!Library.all().isEmpty()) apply();
        if (state == null && !welcomed) {
            welcomed = true;
            splash = new LoadingView(this, null, Ui.t("Preparando tu sofá…", "Getting your couch ready…"));
            root.addView(splash);
            Sfx.start(this);
            main.postDelayed(this::endSplash, 8000); // never longer than this
        }
        rescan();
        takeIntent(getIntent());
    }
    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); takeIntent(i); }
    @Override public void onConfigurationChanged(android.content.res.Configuration c) { super.onConfigurationChanged(c); build(); apply(); if (splash != null) splash = null; }

    private static boolean welcomed;
    private LoadingView splash;
    private void endSplash() {
        if (splash == null) return;
        LoadingView s = splash;
        s.finish(1900, () -> {
            if (splash == s) splash = null;
            if (tv) { firstFocus = true; apply(); }
        });
    }

    // ---- Layout ----
    private void build() {
        root = new FrameLayout(this);
        root.setClipChildren(false);
        getWindow().setBackgroundDrawable(null); // the sky covers everything: do not paint the screen twice
        sky = new SkyView(this);
        root.addView(sky);
        sky.run(hasWindowFocus());
        int sw = getResources().getDisplayMetrics().widthPixels, sh = getResources().getDisplayMetrics().heightPixels;
        boolean wide = sw > sh;
        int side = tv ? Ui.px(this, 48) : Ui.px(this, wide ? 40 : 18); // TVs may hide the very edge of the picture
        int top = tv ? Ui.px(this, 24) : Ui.px(this, wide ? 14 : 40);
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setClipChildren(false);
        root.addView(col);

        // Top bar
        LinearLayout bar = new LinearLayout(this);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setPadding(side, top, side, Ui.px(this, 6));
        bar.setClipChildren(false);
        bar.setClipToPadding(false);
        ImageView logo = new ImageView(this);
        // Own rounded shape: some TVs show app icons as plain squares.
        logo.setImageResource(R.drawable.ic_launcher_foreground);
        logo.setBackgroundResource(R.drawable.ic_launcher_background);
        logo.setScaleType(ImageView.ScaleType.MATRIX);
        int ls = Ui.px(this, 42);
        float lk = ls / 72f;
        android.graphics.drawable.Drawable art = logo.getDrawable();
        Matrix lm = new Matrix();
        lm.setScale(lk * 108 / art.getIntrinsicWidth(), lk * 108 / art.getIntrinsicHeight());
        lm.postTranslate(-18 * lk, -18 * lk);
        logo.setImageMatrix(lm);
        logo.setOutlineProvider(new ViewOutlineProvider() { @Override public void getOutline(View v, Outline o) { o.setRoundRect(0, 0, v.getWidth(), v.getHeight(), v.getWidth() * .32f); } });
        logo.setClipToOutline(true);
        bar.addView(logo, new LinearLayout.LayoutParams(ls, ls));
        tabs = new LinearLayout(this);
        tabs.setClipChildren(false);
        tabs.setPadding(Ui.px(this, 10), 0, 0, 0);
        String[][] list = {{"all", Ui.t("Todos", "All")}, {"fav", Ui.t("Favoritos", "Favorites")}, {"recent", Ui.t("Recientes", "Recent")}, {"col", Ui.t("Colecciones", "Collections")}};
        for (String[] x : list) {
            TextView b = Ui.button(this, x[1], () -> { if (x[0].equals("col")) { collectionsPage(); return; } tab = x[0]; apply(); });
            b.setTag(x[0]);
            b.setPadding(Ui.px(this, 13), 0, Ui.px(this, 15), 0);
            b.setCompoundDrawablePadding(Ui.px(this, 8));
            b.setCompoundDrawables(Ui.icon(this, x[0].equals("all") ? R.drawable.i_grid : x[0].equals("fav") ? R.drawable.i_star : x[0].equals("recent") ? R.drawable.i_clock : R.drawable.i_stack, 17), null, null, null);
            LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-2, -2);
            p.rightMargin = Ui.px(this, 6);
            tabs.addView(b, p);
        }
        LinearLayout.LayoutParams tp = new LinearLayout.LayoutParams(wide ? -2 : 0, -2, wide ? 0 : 1);
        if (wide) bar.addView(tabs, tp);
        else bar.addView(new Space(this), tp);
        if (wide && !tv) bar.addView(new Space(this), new LinearLayout.LayoutParams(0, 1, 1));
        search = new EditText(this);
        search.setHint(Ui.t("Buscar", "Search"));
        search.setHintTextColor(Ui.MUTED);
        search.setTextColor(Ui.TEXT);
        search.setTextSize(android.util.TypedValue.COMPLEX_UNIT_PX, Ui.px(this, 15));
        search.setSingleLine();
        search.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);
        search.setImeOptions(android.view.inputmethod.EditorInfo.IME_ACTION_SEARCH | android.view.inputmethod.EditorInfo.IME_FLAG_NO_EXTRACT_UI);
        search.setBackground(Ui.states(this, Ui.SURFACE, Ui.ACCENT, Ui.px(this, 22)));
        search.setTextColor(Ui.ink(Ui.TEXT));
        search.setPadding(Ui.px(this, 16), 0, Ui.px(this, 16), 0);
        search.setText(query);
        search.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int a, int b, int c) {}
            @Override public void onTextChanged(CharSequence s, int a, int b, int c) {}
            @Override public void afterTextChanged(Editable s) { String q = s.toString(); if (!q.equals(query)) { query = q; apply(); } }
        });
        LinearLayout.LayoutParams sp = new LinearLayout.LayoutParams(tv ? 0 : Ui.px(this, wide ? 170 : 130), Ui.px(this, 44), tv ? 1 : 0); // on a TV it takes the room left
        sp.rightMargin = Ui.px(this, 8);
        bar.addView(search, sp);
        TextView add = Ui.iconButton(this, R.drawable.i_plus, Ui.t("Agregar juegos", "Add games"), () -> grownUp(this::addPage));
        TextView set = Ui.iconButton(this, R.drawable.i_gear, Ui.t("Ajustes", "Settings"), () -> grownUp(this::settingsPage));
        TextView tune = Ui.iconButton(this, R.drawable.i_music, Ui.t("Música", "Music"), () -> musicPage(null));
        padChip = Ui.text(this, "", 13, Ui.MUTED, Ui.BOLD);
        padChip.setCompoundDrawables(Ui.icon(this, R.drawable.i_pad, 18), null, null, null);
        padChip.setCompoundDrawablePadding(Ui.px(this, 5));
        padChip.setVisibility(View.GONE);
        main.post(this::padsChanged);
        LinearLayout.LayoutParams cp = new LinearLayout.LayoutParams(-2, -2);
        cp.rightMargin = Ui.px(this, 6);
        bar.addView(padChip, cp);
        TextView off = Ui.iconButton(this, R.drawable.i_power, Ui.t("Cerrar PixelCouch", "Close PixelCouch"), this::closePage);
        for (TextView b : tv ? new TextView[]{tune, add, set, off} : new TextView[]{tune, add, set}) {
            LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(Ui.px(this, 44), Ui.px(this, 44));
            p.leftMargin = Ui.px(this, 4);
            bar.addView(b, p);
        }
        col.addView(bar);
        if (!wide) {
            tabs.setPadding(side, Ui.px(this, 2), side, Ui.px(this, 6));
            HorizontalScrollView hs = new HorizontalScrollView(this);
            hs.setHorizontalScrollBarEnabled(false);
            hs.addView(tabs);
            col.addView(hs);
        }

        // Featured game
        heroBox = new LinearLayout(this);
        heroBox.setGravity(Gravity.CENTER_VERTICAL);
        heroBox.setPadding(side, Ui.px(this, 4), side, Ui.px(this, 8));
        LinearLayout words = new LinearLayout(this);
        words.setOrientation(LinearLayout.VERTICAL);
        heroLabel = Ui.text(this, "", 12, Ui.GOLD, Ui.BOLD);
        heroLabel.setLetterSpacing(.18f);
        heroTitle = Ui.text(this, "", (tv ? 34 : wide ? 26 : 24) * (Theme.now.mono ? .86f : 1), Ui.TEXT, Ui.HEAVY);
        heroTitle.setMaxLines(2);
        heroTitle.setEllipsize(TextUtils.TruncateAt.END);
        heroTitle.setPadding(0, Ui.px(this, 6), 0, Ui.px(this, 6));
        heroMeta = Ui.text(this, "", 14, Ui.MUTED, Ui.BOLD);
        words.addView(heroLabel);
        words.addView(heroTitle);
        words.addView(heroMeta);
        heroBox.addView(words, new LinearLayout.LayoutParams(0, -2, 1));
        heroArt = new ImageView(this);
        heroArt.setScaleType(ImageView.ScaleType.FIT_END);
        heroArt.setAdjustViewBounds(true);
        heroArt.setOutlineProvider(new ViewOutlineProvider() { @Override public void getOutline(View v, Outline o) { o.setRoundRect(0, 0, v.getWidth(), v.getHeight(), Ui.px(MainActivity.this, 14)); } });
        heroArt.setClipToOutline(true);
        int hh = tv ? Ui.px(this, 118) : Ui.px(this, wide ? 78 : 96);
        heroArt.setMaxWidth((int) (hh * 1.6f));
        heroBox.addView(heroArt, new LinearLayout.LayoutParams(-2, hh));
        if (!tv) heroBox.setOnClickListener(v -> { if (hero != null) launch(hero, heroArt, false); });
        col.addView(heroBox, new LinearLayout.LayoutParams(-1, -2));

        // Games
        int want = Ui.px(this, tv ? 148 : wide ? 138 : 150);
        columns = Math.max(2, (sw - side * 2) / want);
        cell = (sw - side * 2) / columns;
        artH = (int) ((cell - Ui.px(this, 14)) * .72f);
        grid = new RecyclerView(this);
        grid.setLayoutManager(new GridLayoutManager(this, columns) {
            // The chosen row glides to the same place, and the next rows are already built.
            @Override public boolean requestChildRectangleOnScreen(RecyclerView rv, View child, Rect rect, boolean immediate, boolean visible) {
                if (!tv) return super.requestChildRectangleOnScreen(rv, child, rect, immediate, visible);
                int dy = getDecoratedTop(child) - (rv.getPaddingTop() + Ui.px(MainActivity.this, 6));
                if (dy == 0) return false;
                if (immediate) rv.scrollBy(0, dy); else rv.smoothScrollBy(0, dy, (Interpolator) Ui.OUT, 260);
                return true;
            }
            @Override protected void calculateExtraLayoutSpace(RecyclerView.State st, int[] extra) { extra[0] = artH; extra[1] = artH * 2; }
        });
        grid.setAdapter(adapter);
        grid.setItemAnimator(null);
        grid.setHasFixedSize(true);
        grid.setItemViewCacheSize(columns * 2);
        grid.setClipToPadding(false);
        grid.setClipChildren(false);
        grid.setPadding(side, Ui.px(this, 10), side, tv ? sh / 3 : Ui.px(this, 48));
        grid.setDescendantFocusability(ViewGroup.FOCUS_AFTER_DESCENDANTS);
        FrameLayout body = new FrameLayout(this);
        body.setClipChildren(true);
        body.addView(grid, new FrameLayout.LayoutParams(-1, -1));
        empty = Ui.text(this, "", 17, Ui.MUTED, Ui.BOLD);
        empty.setGravity(Gravity.CENTER);
        empty.setLineSpacing(0, 1.35f);
        empty.setPadding(side, 0, side, 0);
        body.addView(empty, new FrameLayout.LayoutParams(-1, -1));
        col.addView(body, new LinearLayout.LayoutParams(-1, 0, 1));
        panel = new Panel(this);
        root.addView(panel);
        setContentView(root);
        Ui.enter(bar, 0, 0, -Ui.px(this, 20));
        Ui.enter(heroBox, 2, -Ui.px(this, 30), 0);
        hero = null;
    }

    // ---- Content ----
    private void rescan() {
        new Thread(() -> {
            List<Library.Game> old = Library.all(), g = Library.scan(this);
            boolean same = old.size() == g.size();
            for (int i = 0; same && i < g.size(); i++) same = old.get(i).id.equals(g.get(i).id) && Objects.equals(old.get(i).cover, g.get(i).cover);
            boolean keep = same && !g.isEmpty();
            main.post(() -> { if (!isDestroyed() && !keep) apply(); if (!isDestroyed()) endSplash(); Log.i("PixelCouch", "games " + g.size()); });
        }).start();
    }
    private void apply() {
        List<String> fav = Library.list(this, "favorites"), rec = Library.list(this, "recents");
        favorites = new HashSet<>(fav);
        List<Library.Game> src = new ArrayList<>();
        if (tab.equals("recent")) { for (String id : rec) { Library.Game g = Library.byId(id); if (g != null) src.add(g); } }
        else if (tab.startsWith("col:")) { Set<String> in = new HashSet<>(Library.list(this, tab)); for (Library.Game g : Library.all()) if (in.contains(g.id)) src.add(g); }
        else {
            // Favorites come first.
            for (Library.Game g : Library.all()) if (favorites.contains(g.id)) src.add(g);
            if (tab.equals("all")) for (Library.Game g : Library.all()) if (!favorites.contains(g.id)) src.add(g);
        }
        if (Kids.on(this)) { Set<String> ok = Kids.allowed(this); src.removeIf(g -> !ok.contains(g.id)); }
        String q = Library.plain(query.trim());
        if (!q.isEmpty()) src.removeIf(g -> !Library.plain(g.title + " " + g.file).contains(q));
        shown = src;
        adapter.notifyDataSetChanged();
        for (int i = 0; i < tabs.getChildCount(); i++) tabs.getChildAt(i).setSelected(tab.equals(tabs.getChildAt(i).getTag()) || tab.startsWith("col:") && "col".equals(tabs.getChildAt(i).getTag()));
        boolean none = src.isEmpty();
        empty.setVisibility(none ? View.VISIBLE : View.GONE);
        heroBox.setVisibility(none ? View.GONE : View.VISIBLE);
        empty.setText(Library.all().isEmpty() ? Ui.t("Aún no hay juegos.\nPulsa ＋ para agregar los tuyos.", "No games yet.\nPress ＋ to add yours.")
            : !q.isEmpty() ? Ui.t("Ningún juego coincide.", "No game matches.") : Kids.on(this) ? Ui.t("No hay juegos elegidos para el modo niños.", "No games were chosen for kids mode.") : tab.startsWith("col:") ? Ui.t("Mantén pulsado un juego para agregarlo a esta colección.", "Hold a game to add it to this collection.") : tab.equals("fav") ? Ui.t("Mantén pulsado un juego para marcarlo con ★.", "Hold a game to mark it with ★.") : Ui.t("Aquí verás lo último que jugaste.", "Your last games will show up here."));
        if (!none) {
            Library.Game last = rec.isEmpty() ? null : Library.byId(rec.get(0));
            show(!tv && last != null && (!Kids.on(this) || src.contains(last)) ? last : src.get(0));
        }
        Covers.warm(this, shown, 0, columns * 4, cell);
        if (tv && firstFocus) {
            firstFocus = false;
            grid.post(() -> { RecyclerView.ViewHolder h = grid.findViewHolderForAdapterPosition(0); if (h != null) h.itemView.requestFocus(); else if (none) tabs.getChildAt(0).requestFocus(); });
        }
    }
    /** While moving fast only the last game is shown, so the buttons never wait for the pictures. */
    private Library.Game soon;
    private final Runnable showNow = () -> { if (soon != null && !isDestroyed()) show(soon); };
    private void showSoon(Library.Game g) {
        soon = g;
        main.removeCallbacks(showNow);
        main.postDelayed(showNow, 110);
    }
    /** Shows a game in the top area, with its color in the sky. */
    private void show(Library.Game g) {
        if (g == hero) return;
        hero = g;
        boolean started = Library.data(this, "states", g.id + "-auto.state").exists();
        heroLabel.setText((started ? Ui.t("Seguir jugando", "Continue playing") : favorites.contains(g.id) ? Ui.t("★ Favorito", "★ Favorite") : Ui.t("Listo para jugar", "Ready to play")).toUpperCase());
        heroTitle.setText(g.title);
        heroMeta.setText((g.region.isEmpty() ? "" : g.region + "  ·  ") + (g.hack ? "HACK  ·  " : "") + String.format(Locale.getDefault(), "%.1f MB", g.size / 1048576f));
        sky.tint(Theme.now.style == Theme.BLOCKS ? Theme.now.glow : Theme.now.style == Theme.QUIET ? Ui.mix(Ui.hsl(Ui.hue(g.title), .7f, .6f), 0xFF000000, .55f) : Ui.hsl(Ui.hue(g.title), Theme.now.light ? .45f : .72f, Theme.now.light ? .9f : .62f));
        heroArt.animate().cancel();
        heroArt.setAlpha(1f);
        Covers.into(heroArt, g, cell, null);
        main.removeCallbacks(preview);
        if (started) main.postDelayed(preview, 700);
        if (Ui.motion(this)) {
            for (View v : new View[]{heroTitle, heroMeta, heroArt}) {
                v.animate().cancel();
                v.setTranslationX(Ui.px(this, v == heroArt ? 24 : -14));
                v.animate().translationX(0).setDuration(260).setInterpolator(Ui.OUT).start();
            }
        }
    }

    /** After a moment on a game: the picture of where it was left. */
    private final Runnable preview = () -> {
        Library.Game g = hero;
        if (g == null || isDestroyed()) return;
        new Thread(() -> {
            BitmapFactory.Options o = new BitmapFactory.Options();
            o.inPreferredConfig = Bitmap.Config.RGB_565;
            Bitmap b = BitmapFactory.decodeFile(Library.data(this, "shots", g.id + "-auto.png").getPath(), o);
            if (b != null) main.post(() -> {
                if (hero != g || isDestroyed()) return;
                heroArt.setTag(null);
                heroArt.animate().alpha(0).setDuration(160).withEndAction(() -> { if (hero == g) heroArt.setImageBitmap(b); heroArt.animate().alpha(1).setDuration(240).start(); }).start();
            });
        }).start();
    };

    private final class Card extends RecyclerView.ViewHolder {
        final FrameLayout art;
        final ImageView img;
        final TextView initials, name, star;
        Library.Game game;
        private final Runnable roll = () -> { name().setEllipsize(TextUtils.TruncateAt.MARQUEE); name().setSelected(true); };
        private TextView name() { return name; }
        Card(LinearLayout box) {
            super(box);
            Context c = box.getContext();
            art = new FrameLayout(c);
            art.setClipToOutline(true);
            initials = Ui.text(c, "", 34, 0xE6FFFFFF, Ui.HEAVY);
            initials.setGravity(Gravity.CENTER);
            art.addView(initials, new FrameLayout.LayoutParams(-1, -1));
            img = new ImageView(c);
            img.setScaleType(ImageView.ScaleType.CENTER_CROP);
            art.addView(img, new FrameLayout.LayoutParams(-1, -1));
            star = Ui.text(c, "★", 16, Ui.GOLD, Ui.BOLD);
            star.setPadding(0, Ui.px(c, 6), Ui.px(c, 8), 0);
            star.setShadowLayer(Ui.px(c, 3), 0, 1, 0xCC000000);
            art.addView(star, new FrameLayout.LayoutParams(-2, -2, Gravity.TOP | Gravity.END));
            box.addView(art, new LinearLayout.LayoutParams(-1, artH));
            name = Ui.text(c, "", 13, Ui.TEXT, Ui.BOLD);
            name.setSingleLine();
            name.setEllipsize(TextUtils.TruncateAt.END);
            name.setPadding(Ui.px(c, 3), Ui.px(c, 7), Ui.px(c, 3), 0);
            box.addView(name);
            box.setFocusable(true);
            View ring = new View(c);
            GradientDrawable d = new GradientDrawable();
            d.setCornerRadius(Ui.px(c, 14));
            d.setStroke(Ui.px(c, 3), Ui.ACCENT);
            d.setColor(Ui.alpha(Ui.ACCENT, 26));
            ring.setBackground(d);
            ring.setAlpha(0);
            art.addView(ring, new FrameLayout.LayoutParams(-1, -1));
            box.setOnFocusChangeListener((v, on) -> {
                v.animate().scaleX(on ? 1.1f : 1f).scaleY(on ? 1.1f : 1f).translationZ(on && !tv ? Ui.px(c, 12) : 0).setDuration(on ? 180 : 130).setInterpolator(Ui.OUT).start();
                ring.animate().alpha(on ? 1 : 0).setDuration(140).start();
                name.setTextColor(on ? Ui.ACCENT : Ui.TEXT);
                main.removeCallbacks(roll);
                if (on) main.postDelayed(roll, 900); else { name.setEllipsize(TextUtils.TruncateAt.END); name.setSelected(false); }
                if (on) { v.setZ(tv ? .1f : v.getZ()); Sfx.move(c); if (game != null) showSoon(game); Covers.warm(c, shown, getBindingAdapterPosition() + columns * 2, getBindingAdapterPosition() + columns * 4, cell); } else if (tv) v.setZ(0);
            });
            box.setOnClickListener(v -> launch(game, art, false));
            box.setOnLongClickListener(v -> { gamePage(game, getBindingAdapterPosition()); return true; });
            Ui.dip(box);
        }
    }
    private final class Adapter extends RecyclerView.Adapter<Card> {
        Adapter() { setHasStableIds(true); }
        @Override public long getItemId(int i) { return Long.parseUnsignedLong(shown.get(i).id, 16); }
        @Override public int getItemCount() { return shown.size(); }
        @Override public Card onCreateViewHolder(ViewGroup p, int type) {
            LinearLayout b = new LinearLayout(p.getContext());
            b.setOrientation(LinearLayout.VERTICAL);
            int m = Ui.px(p.getContext(), 7);
            RecyclerView.LayoutParams lp = new RecyclerView.LayoutParams(-1, -2);
            lp.setMargins(m, m, m, m);
            b.setLayoutParams(lp);
            return new Card(b);
        }
        @Override public void onBindViewHolder(Card c, int i) {
            Library.Game g = shown.get(i);
            c.game = g;
            c.name.setText(g.title);
            c.itemView.setContentDescription(g.title);
            c.star.setVisibility(favorites.contains(g.id) ? View.VISIBLE : View.GONE);
            int h = Ui.hue(g.title);
            GradientDrawable d = new GradientDrawable(GradientDrawable.Orientation.TL_BR, new int[]{Ui.hsl(h, .65f, .75f), Ui.hsl(h + 50, .75f, .42f)});
            d.setCornerRadius(Ui.px(MainActivity.this, 14));
            c.art.setBackground(d);
            c.initials.setText(initials(g.title));
            Covers.into(c.img, g, cell, null);
        }
    }
    private static String initials(String t) {
        String[] w = t.replaceAll("[^\\p{L}\\p{N} ]", " ").trim().split("\\s+");
        if (w.length == 0 || w[0].isEmpty()) return "?";
        return (w.length == 1 ? w[0].substring(0, Math.min(2, w[0].length())) : w[0].substring(0, 1) + w[1].charAt(0)).toUpperCase();
    }

    // ---- Opening a game: its cover flies to the middle of the screen ----
    private void launch(Library.Game g, View from, boolean fresh) {
        if (launching || g == null) return;
        main.removeCallbacks(showNow);
        if (Kids.over(this)) { Ui.toast(this, Ui.t("Se acabó el tiempo de hoy", "Time is up for today")); return; }
        launching = true;
        Sfx.select(this);
        main.removeCallbacks(preview);
        hero = null;
        Runnable go = () -> {
            startActivity(new Intent(this, PlayActivity.class).putExtra("id", g.id).putExtra("fresh", fresh));
            overridePendingTransition(android.R.anim.fade_in, android.R.anim.fade_out);
        };
        if (!Ui.motion(this)) { go.run(); return; }
        int[] a = new int[2], b = new int[2];
        from.getLocationInWindow(a);
        root.getLocationInWindow(b);
        FrameLayout layer = new FrameLayout(this);
        layer.setTag("launch");
        View dark = new View(this);
        dark.setBackgroundColor(Ui.BG);
        dark.setAlpha(0);
        layer.addView(dark);
        FrameLayout pic = new FrameLayout(this);
        int h = Ui.hue(g.title);
        GradientDrawable bg = new GradientDrawable(GradientDrawable.Orientation.TL_BR, new int[]{Ui.hsl(h, .65f, .75f), Ui.hsl(h + 50, .75f, .42f)});
        bg.setCornerRadius(Ui.px(this, 14));
        pic.setBackground(bg);
        pic.setClipToOutline(true);
        TextView in = Ui.text(this, initials(g.title), 34, 0xE6FFFFFF, Ui.HEAVY);
        in.setGravity(Gravity.CENTER);
        pic.addView(in, new FrameLayout.LayoutParams(-1, -1));
        ImageView im = new ImageView(this);
        im.setScaleType(ImageView.ScaleType.CENTER_CROP);
        pic.addView(im, new FrameLayout.LayoutParams(-1, -1));
        Covers.into(im, g, cell, null);
        int w = from.getWidth(), ht = from.getHeight();
        layer.addView(pic, new FrameLayout.LayoutParams(w, ht));
        pic.setX(a[0] - b[0]);
        pic.setY(a[1] - b[1]);
        root.addView(layer);
        dark.animate().alpha(1).setDuration(360).start();
        float s = Math.min(root.getWidth() * .5f / w, root.getHeight() * .5f / ht);
        pic.animate().x((root.getWidth() - w) / 2f).y((root.getHeight() - ht) / 2f).scaleX(s).scaleY(s).setDuration(420).setInterpolator(Ui.OUT)
            .withEndAction(() -> { go.run(); pic.animate().alpha(0).setDuration(200).start(); }).start();
    }
    @Override protected void onResume() {
        super.onResume();
        launching = false;
        listen(true);
        Music.here(this, true);
        UsbPad.attach(this);
        ((android.hardware.input.InputManager) getSystemService(INPUT_SERVICE)).registerInputDeviceListener(this, main);
        padsChanged();
        sky.onResume();
        View l = root.findViewWithTag("launch");
        if (l != null) l.animate().alpha(0).setDuration(260).withEndAction(() -> root.removeView(l)).start();
        if (!Library.all().isEmpty()) {
            // Keep the selected card while refreshing recents and labels.
            View f = getCurrentFocus();
            Library.Game keep = f != null && grid.findContainingViewHolder(f) instanceof Card ? ((Card) grid.findContainingViewHolder(f)).game : null;
            apply();
            if (keep != null) { int i = shown.indexOf(keep); if (i >= 0) { show(keep); grid.post(() -> { RecyclerView.ViewHolder h = grid.findViewHolderForAdapterPosition(i); if (h != null) h.itemView.requestFocus(); }); } }
        }
    }

    @Override protected void onPause() { super.onPause(); listen(false); UsbPad.detach(this); ((android.hardware.input.InputManager) getSystemService(INPUT_SERVICE)).unregisterInputDeviceListener(this); sky.run(false); sky.onPause(); if (!(launching && Music.inGame(this))) Music.here(this, false); main.removeCallbacks(preview); }

    // ---- Controllers ----
    private TextView padChip;
    /** Shows how many controllers are ready. */
    @Override public void padsChanged() {
        if (padChip == null) return;
        int n = UsbPad.names().size();
        for (InputDevice d : Pads.connected()) if (Pads.real(d)) n++;
        padChip.setVisibility(n > 0 ? View.VISIBLE : View.GONE);
        padChip.setText(String.valueOf(n));
        padChip.setContentDescription(n + Ui.t(" mandos conectados", " controllers connected"));
    }
    @Override public void onInputDeviceAdded(int id) {
        InputDevice d = InputDevice.getDevice(id);
        if (Pads.real(d)) Ui.toast(this, "🎮 " + d.getName());
        padsChanged();
    }
    @Override public void onInputDeviceRemoved(int id) { if (pads != null) pads.removed(id); padsChanged(); }
    @Override public void onInputDeviceChanged(int id) { padsChanged(); }

    // ---- Closing ----
    private void closePage() {
        panel.page("PixelCouch", Ui.t("¿Cerrar PixelCouch?", "Close PixelCouch?"), this::closePanel);
        View f = panel.icon(R.drawable.i_power).row(Ui.t("Cerrar", "Close"), null, () -> { Music.here(this, false); finishAndRemoveTask(); });
        panel.icon(R.drawable.i_back).row(Ui.t("Seguir aquí", "Stay here"), null, this::closePanel);
        panel.show(f);
    }

    // ---- Kids mode ----
    /** Runs at once, or after the PIN while kids mode is on. */
    private void grownUp(Runnable r) {
        if (!Kids.on(this)) { r.run(); return; }
        askPin(Ui.t("Escribe el PIN", "Type the PIN"), pin -> { if (Kids.check(this, pin)) r.run(); else Ui.toast(this, Ui.t("PIN incorrecto", "Wrong PIN")); });
    }
    private interface Pin { void typed(String pin); }
    private void askPin(String title, Pin p) {
        EditText e = new EditText(this);
        e.setInputType(InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_VARIATION_PASSWORD);
        e.setFilters(new InputFilter[]{new InputFilter.LengthFilter(8)});
        e.setGravity(Gravity.CENTER);
        new AlertDialog.Builder(this, Theme.now.light ? android.R.style.Theme_Material_Light_Dialog_Alert : android.R.style.Theme_Material_Dialog_Alert).setTitle(title).setView(e)
            .setPositiveButton("OK", (d, w) -> p.typed(e.getText().toString())).setNegativeButton(Ui.t("Cancelar", "Cancel"), null).show();
    }
    private void kidsPage() {
        boolean on = Kids.on(this);
        panel.page(Ui.t("Ajustes", "Settings"), Ui.t("Modo niños", "Kids mode"), this::settingsPage);
        panel.note(Ui.t("Solo se ven los juegos que elijas, con un tiempo por día. Para salir se pide el PIN.", "Only the games you choose are shown, with a daily time. Leaving asks for the PIN."));
        panel.row(on ? Ui.t("Apagar modo niños", "Turn kids mode off") : Ui.t("Encender modo niños", "Turn kids mode on"), null, () -> {
            if (on) { Kids.set(this, false); closePanel(); apply(); return; }
            if (Kids.allowed(this).isEmpty()) { Ui.toast(this, Ui.t("Primero elige los juegos", "Choose the games first")); return; }
            askPin(Ui.t("Crea un PIN de 4 a 8 números", "Create a PIN, 4 to 8 digits"), pin -> {
                if (pin.length() < 4) { Ui.toast(this, Ui.t("Usa al menos 4 números", "Use at least 4 digits")); return; }
                Kids.setPin(this, pin);
                Kids.set(this, true);
                tab = "all";
                closePanel();
                apply();
            });
        });
        panel.row(Ui.t("Juegos permitidos", "Allowed games"), String.valueOf(Kids.allowed(this).size()), () -> kidsGames(0));
        int l = Kids.limit(this);
        panel.row(Ui.t("Tiempo por día", "Time per day"), l == 0 ? Ui.t("Sin límite", "No limit") : l + " min", () -> {
            Library.prefs(this).edit().putInt("kidsLimit", l >= 120 ? 0 : l + 15).apply();
            kidsPage();
        });
        panel.icon(R.drawable.i_back).row(Ui.t("Volver", "Back"), null, this::settingsPage);
        panel.show(null);
    }
    private void kidsGames(int focus) {
        panel.page(Ui.t("Modo niños", "Kids mode"), Ui.t("Juegos permitidos", "Allowed games"), this::kidsPage);
        Set<String> ok = Kids.allowed(this);
        View f = panel.icon(R.drawable.i_check).row(Ui.t("Listo", "Done"), null, this::kidsPage);
        List<Library.Game> all = Library.all();
        for (int i = 0; i < all.size(); i++) {
            Library.Game g = all.get(i);
            TextView[] dot = new TextView[1];
            LinearLayout v = (LinearLayout) panel.check(g.title, null, ok.contains(g.id), () -> { Kids.toggle(this, g.id); dot[0].setText(Kids.allowed(this).contains(g.id) ? "●" : "○"); });
            dot[0] = (TextView) v.getChildAt(v.getChildCount() - 1);
        }
        panel.show(f);
    }

    // ---- Collections ----
    private void collectionsPage() {
        panel.page("PixelCouch", Ui.t("Colecciones", "Collections"), this::closePanel);
        for (String n : Library.collections(this)) {
            View v = panel.row(n, String.valueOf(Library.list(this, "col:" + n).size()), () -> { tab = "col:" + n; closePanel(); firstFocus = tv; grid.scrollToPosition(0); apply(); });
            if (!Kids.on(this)) v.setOnLongClickListener(x -> {
                new AlertDialog.Builder(this, Theme.now.light ? android.R.style.Theme_Material_Light_Dialog_Alert : android.R.style.Theme_Material_Dialog_Alert).setTitle(Ui.t("¿Borrar esta colección?", "Delete this collection?")).setMessage(n + "\n" + Ui.t("Los juegos no se borran.", "The games are kept."))
                    .setPositiveButton(Ui.t("Borrar", "Delete"), (d, w) -> { Library.removeCollection(this, n); if (tab.equals("col:" + n)) { tab = "all"; apply(); } collectionsPage(); })
                    .setNegativeButton(Ui.t("Cancelar", "Cancel"), null).show();
                return true;
            });
        }
        if (!Kids.on(this)) panel.icon(R.drawable.i_plus).row(Ui.t("Nueva colección", "New collection"), "＋", () -> newCollection(this::collectionsPage));
        panel.icon(R.drawable.i_back).row(Ui.t("Volver", "Back"), null, this::closePanel);
        panel.show(null);
    }
    private void newCollection(Runnable then) {
        EditText e = new EditText(this);
        e.setSingleLine();
        e.setFilters(new InputFilter[]{new InputFilter.LengthFilter(30)});
        new AlertDialog.Builder(this, Theme.now.light ? android.R.style.Theme_Material_Light_Dialog_Alert : android.R.style.Theme_Material_Dialog_Alert).setTitle(Ui.t("Nombre de la colección", "Collection name")).setView(e)
            .setPositiveButton("OK", (d, w) -> { Library.addCollection(this, e.getText().toString()); then.run(); }).setNegativeButton(Ui.t("Cancelar", "Cancel"), null).show();
    }
    private void gameCollections(Library.Game g) {
        panel.page(Ui.t("Colecciones", "Collections"), g.title, () -> gamePage(g, 0));
        for (String n : Library.collections(this)) {
            TextView[] dot = new TextView[1];
            LinearLayout v = (LinearLayout) panel.check(n, null, Library.inCollection(this, n, g.id), () -> { Library.toggleCollection(this, n, g.id); dot[0].setText(Library.inCollection(this, n, g.id) ? "●" : "○"); });
            dot[0] = (TextView) v.getChildAt(v.getChildCount() - 1);
        }
        panel.icon(R.drawable.i_plus).row(Ui.t("Nueva colección", "New collection"), "＋", () -> newCollection(() -> gameCollections(g)));
        panel.icon(R.drawable.i_check).row(Ui.t("Listo", "Done"), null, () -> { closePanel(); apply(); });
        panel.show(null);
    }

    // ---- Panels ----
    /** Once a PC was paired, it can bring and take saves while the library is in front. */
    private Receiver quiet;
    private void listen(boolean on) {
        Receiver old = quiet;
        quiet = null;
        if (old != null) old.stop();
        if (!on || Receiver.key(this).isEmpty()) return;
        Receiver r = quiet = new Receiver(this, true, () -> main.post(() -> { main.removeCallbacks(savesCame); main.postDelayed(savesCame, 1500); }));
        new Thread(r::start).start();
    }
    private final Runnable savesCame = () -> { if (quiet != null && !panel.isOpen()) { hero = null; apply(); } };
    private void closePanel() {
        if (receiver != null) { receiver.stop(); receiver = null; listen(true); }
        panel.hide();
        grid.requestFocus();
    }
    private void gamePage(Library.Game g, int pos) {
        panel.page(Ui.t("Juego", "Game"), g.title, this::closePanel);
        boolean started = Library.data(this, "states", g.id + "-auto.state").exists();
        panel.icon(R.drawable.i_play).row(started ? Ui.t("Seguir jugando", "Continue playing") : Ui.t("Jugar", "Play"), null, () -> { closePanel(); launch(g, heroArt, false); });
        if (started) panel.icon(R.drawable.i_restart).row(Ui.t("Empezar desde el inicio", "Start over"), null, () -> { closePanel(); launch(g, heroArt, true); });
        panel.icon(R.drawable.i_star).row(favorites.contains(g.id) ? Ui.t("Quitar de favoritos", "Remove from favorites") : Ui.t("Agregar a favoritos", "Add to favorites"), "★", () -> { if (Library.toggleFavorite(this, g.id)) Sfx.star(this); closePanel(); hero = null; apply(); });
        if (!Kids.on(this)) panel.icon(R.drawable.i_stack).row(Ui.t("Colecciones", "Collections"), null, () -> gameCollections(g));
        panel.icon(R.drawable.i_back).row(Ui.t("Volver", "Back"), null, this::closePanel);
        panel.show(null);
    }
    private void addPage() {
        panel.page("PixelCouch", Ui.t("Agregar juegos", "Add games"), this::closePanel);
        panel.icon(R.drawable.i_wifi).row(Ui.t("Recibir por Wi‑Fi", "Receive over Wi‑Fi"), null, this::wifiPage);
        if (!tv) panel.icon(R.drawable.i_folder).row(Ui.t("Elegir carpeta", "Choose folder"), null, () -> {
            try { startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE), 1); } catch (Exception e) { Ui.toast(this, Ui.t("No disponible aquí", "Not available here")); }
        });
        panel.icon(R.drawable.i_restart).row(Ui.t("Buscar de nuevo", "Scan again"), null, () -> { closePanel(); rescan(); });
        panel.note(Ui.t("También puedes abrir un juego desde tu explorador de archivos y elegir PixelCouch, o copiarlo en una memoria USB, en la carpeta:", "You can also open a game from your file manager and choose PixelCouch, or copy it to a USB drive, in the folder:")
            + "\n\nAndroid/data/" + getPackageName() + "/files/games");
        panel.icon(R.drawable.i_back).row(Ui.t("Volver", "Back"), null, this::closePanel);
        panel.show(null);
    }
    private void wifiPage() {
        int[] n = {0};
        TextView[] count = new TextView[1];
        listen(false);
        receiver = new Receiver(this, false, () -> main.post(() -> { n[0]++; if (count[0] != null) count[0].setText(n[0] + Ui.t(" archivos recibidos", " files received")); }));
        String url = receiver.start();
        Runnable done = () -> { closePanel(); if (n[0] > 0) rescan(); };
        panel.page(Ui.t("Recibir por Wi‑Fi", "Receive over Wi‑Fi"), url == null ? Ui.t("Sin red", "No network") : Ui.t("Abre esto en tu celular o PC", "Open this on your phone or PC"), done);
        if (url == null) panel.note(Ui.t("Conecta este aparato a tu Wi‑Fi.", "Connect this device to your Wi‑Fi."));
        else {
            TextView u = Ui.text(this, url.replace("http://", ""), 24, Ui.GOLD, Ui.HEAVY);
            panel.add(u);
            panel.note(Ui.t("Código:", "Code:"));
            TextView k = Ui.text(this, receiver.code, 44, Ui.TEXT, Ui.HEAVY);
            k.setLetterSpacing(.12f);
            panel.add(k);
            panel.note(Ui.t("Los dos aparatos deben usar la misma red. Esto se apaga al salir de aquí.", "Both devices must use the same network. This turns off when you leave."));
            count[0] = panel.note(Ui.t("Esperando…", "Waiting…"));
        }
        panel.icon(R.drawable.i_check).row(Ui.t("Terminar", "Done"), null, done);
        panel.show(null);
    }
    private void musicPage(String focus) {
        panel.page(Ui.t("Música", "Music"), Music.on(this) ? Music.title(this) : Ui.t("Apagada", "Off"), this::closePanel);
        View f = null, v;
        if (Music.on(this)) {
            boolean stop = Music.paused(this), quiet = Music.muted(this);
            v = panel.icon(stop ? R.drawable.i_play : R.drawable.i_pause).row(stop ? Ui.t("Reproducir", "Play") : Ui.t("Pausar", "Pause"), null, () -> { Music.setPaused(this, !stop); musicPage("pause"); }); if ("pause".equals(focus)) f = v;
            v = panel.icon(R.drawable.i_next).row(Ui.t("Siguiente", "Next"), null, () -> { Music.skip(this, 1); musicPage("next"); }); if ("next".equals(focus)) f = v;
            v = panel.icon(R.drawable.i_prev).row(Ui.t("Anterior", "Previous"), null, () -> { Music.skip(this, -1); musicPage("prev"); }); if ("prev".equals(focus)) f = v;
            v = panel.icon(R.drawable.i_sound).row(Ui.t("Subir volumen", "Volume up"), Music.volume(this) + " %", () -> { Music.setVolume(this, Music.volume(this) + 5); musicPage("up"); }); if ("up".equals(focus)) f = v;
            v = panel.icon(R.drawable.i_minus).row(Ui.t("Bajar volumen", "Volume down"), null, () -> { Music.setVolume(this, Music.volume(this) - 5); musicPage("down"); }); if ("down".equals(focus)) f = v;
            v = panel.icon(R.drawable.i_mute).row(quiet ? Ui.t("Activar sonido", "Unmute") : Ui.t("Silenciar", "Mute"), null, () -> { Music.setMuted(this, !quiet); musicPage("mute"); }); if ("mute".equals(focus)) f = v;
            boolean g = Music.inGame(this);
            v = panel.icon(R.drawable.i_pad).row(Ui.t("También al jugar", "Also while playing"), g ? Ui.t("Sí", "On") : "No", () -> { Music.setInGame(this, !g); musicPage("game"); }); if ("game".equals(focus)) f = v;
        }
        boolean on = Music.on(this);
        v = panel.icon(R.drawable.i_music).row(on ? Ui.t("Quitar música", "Turn music off") : Ui.t("Poner música", "Turn music on"), null, () -> { Music.setOn(this, !on); musicPage("on"); }); if ("on".equals(focus)) f = v;
        panel.icon(R.drawable.i_back).row(Ui.t("Volver", "Back"), null, this::closePanel);
        panel.show(f);
    }
    private void themesPage() {
        panel.page(Ui.t("Ajustes", "Settings"), Ui.t("Temas", "Themes"), this::settingsPage);
        View f = null;
        for (Theme t : Theme.ALL) {
            View v = panel.slot(t.name() + (t == Theme.now ? "  ●" : ""), t.note(), t.swatch(Ui.px(this, 76), Ui.px(this, 60)), () -> {
                Theme.choose(this, t);
                build();
                apply();
                themesPage();
            });
            if (t == Theme.now) f = v;
        }
        panel.icon(R.drawable.i_back).row(Ui.t("Volver", "Back"), null, this::settingsPage);
        panel.show(f);
    }
    private void settingsPage() {
        panel.page("PixelCouch", Ui.t("Ajustes", "Settings"), this::closePanel);
        panel.icon(R.drawable.i_palette).row(Ui.t("Temas", "Themes"), Theme.now.name(), this::themesPage);
        panel.icon(R.drawable.i_picture).row(Ui.t("Buscar portadas en internet", "Find box art online"), null, () -> {
            closePanel();
            Ui.toast(this, Ui.t("Buscando portadas…", "Looking for box art…"));
            Covers.download(this, Library.all(), (done, total, found, error) -> {
                if (isDestroyed()) return;
                if (error != null) Ui.toast(this, Ui.t("No hay conexión con el servidor de portadas", "The box art server is not reachable"));
                else if (done == total && !Covers.busy) { adapter.notifyDataSetChanged(); Ui.toast(this, found + Ui.t(" portadas nuevas", " new covers")); }
                else if (done % 12 == 0) adapter.notifyDataSetChanged();
            });
        });
        int p = Library.prefs(this).getInt("profile", Engine.ENHANCED);
        panel.icon(R.drawable.i_sliders).row(Ui.t("Imagen de todos los juegos", "Picture for all games"), new String[]{Ui.t("Mejora", "Enhanced"), Ui.t("Antiguo", "Retro TV"), Ui.t("TV curva", "Curved TV"), Ui.t("Suave", "Soft"), "Original"}[p], () -> {
            Library.prefs(this).edit().putInt("profile", (p + 1) % 5).apply();
            settingsPage();
        });
        android.content.SharedPreferences sp = Library.prefs(this);
        boolean snd = sp.getBoolean("sounds", true);
        panel.icon(R.drawable.i_sound).row(Ui.t("Sonidos del menú", "Menu sounds"), snd ? Ui.t("Sí", "On") : "No", () -> { sp.edit().putBoolean("sounds", !snd).apply(); settingsPage(); });
        panel.icon(R.drawable.i_music).row(Ui.t("Música", "Music"), Music.on(this) ? Music.volume(this) + " %" : "No", () -> musicPage(null));
        panel.icon(R.drawable.i_kids).row(Ui.t("Modo niños", "Kids mode"), Kids.on(this) ? Ui.t("Encendido", "On") : null, this::kidsPage);
        panel.icon(R.drawable.i_wifi).row(Ui.t("Compartir partidas con la PC", "Share saves with the PC"), Receiver.key(this).isEmpty() ? null : Ui.t("Conectada", "Connected"), this::wifiPage);
        panel.icon(R.drawable.i_box).row(Ui.t("Copia de mis partidas", "Copy of my saves"), null, this::wifiPage);
        panel.icon(R.drawable.i_power).row(Ui.t("Cerrar PixelCouch", "Close PixelCouch"), null, this::closePage);
        panel.note("PixelCouch " + BuildConfig.VERSION_NAME + "\n" + Ui.t("Gratis y sin fines comerciales. Emulación: Snes9x. No incluye juegos.", "Free and non-commercial. Emulation: Snes9x. Includes no games."));
        panel.icon(R.drawable.i_back).row(Ui.t("Volver", "Back"), null, this::closePanel);
        panel.show(null);
    }

    // ---- Files from outside ----
    @Override protected void onActivityResult(int code, int result, Intent d) {
        super.onActivityResult(code, result, d);
        if (Kids.on(this)) return;
        if (code != 1 || result != RESULT_OK || d == null || d.getData() == null) return;
        getContentResolver().takePersistableUriPermission(d.getData(), Intent.FLAG_GRANT_READ_URI_PERMISSION);
        Library.prefs(this).edit().putString("tree", d.getData().toString()).apply();
        closePanel();
        rescan();
    }
    private void takeIntent(Intent i) {
        List<Uri> list = new ArrayList<>();
        if (Intent.ACTION_VIEW.equals(i.getAction()) && i.getData() != null) list.add(i.getData());
        if (Intent.ACTION_SEND.equals(i.getAction())) { Uri u = i.getParcelableExtra(Intent.EXTRA_STREAM); if (u != null) list.add(u); }
        if (Intent.ACTION_SEND_MULTIPLE.equals(i.getAction())) { List<Uri> u = i.getParcelableArrayListExtra(Intent.EXTRA_STREAM); if (u != null) list.addAll(u); }
        list.removeIf(u -> !"content".equals(u.getScheme())); // never read plain paths another app names
        if (list.isEmpty() || Kids.on(this)) return;
        new Thread(() -> {
            int ok = 0;
            for (Uri u : list) try (Cursor q = getContentResolver().query(u, null, null, null, null)) {
                if (q == null || !q.moveToFirst()) continue;
                int nameAt = q.getColumnIndex(OpenableColumns.DISPLAY_NAME), sizeAt = q.getColumnIndex(OpenableColumns.SIZE);
                if (nameAt < 0) continue;
                try (InputStream in = getContentResolver().openInputStream(u)) {
                    if (Library.importFile(this, q.getString(nameAt), in, sizeAt < 0 || q.isNull(sizeAt) ? -1 : q.getLong(sizeAt))) ok++;
                }
            } catch (Exception e) { Log.w("PixelCouch", e); }
            int n = ok;
            main.post(() -> { Ui.toast(this, n > 0 ? n + Ui.t(" juegos agregados", " games added") : Ui.t("Ese archivo no es un juego", "That file is not a game")); if (n > 0) rescan(); });
        }).start();
    }

    // ---- Keys ----
    private Pads pads;
    private long lastMove;
    @Override public boolean dispatchKeyEvent(KeyEvent e) {
        int k = e.getKeyCode();
        if (splash != null && splash.isAttachedToWindow() && k != KeyEvent.KEYCODE_BACK) return true;
        // Holding a direction moves at a steady pace instead of piling up.
        if (k >= KeyEvent.KEYCODE_DPAD_UP && k <= KeyEvent.KEYCODE_DPAD_RIGHT && e.getAction() == KeyEvent.ACTION_DOWN) {
            if (e.getRepeatCount() > 0 && e.getEventTime() - lastMove < 85) return true;
            lastMove = e.getEventTime();
        }
        if (pads == null) pads = new Pads(this);
        int bit = Pads.isPadKey(k) ? pads.map(k, e.getDevice()) : 0;
        if (bit == Engine.B) return super.dispatchKeyEvent(PlayActivity.copy(e, KeyEvent.KEYCODE_DPAD_CENTER));
        if (bit == Engine.A) return super.dispatchKeyEvent(PlayActivity.copy(e, KeyEvent.KEYCODE_BACK));
        boolean up = e.getAction() == KeyEvent.ACTION_UP;
        if (k == KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE && Music.on(this)) { if (e.getAction() == KeyEvent.ACTION_UP) Music.setPaused(this, !Music.paused(this)); return true; }
        if (!panel.isOpen()) {
            View f = getCurrentFocus();
            RecyclerView.ViewHolder h = f == null ? null : grid.findContainingViewHolder(f);
            if (bit == Engine.X || k == KeyEvent.KEYCODE_MENU || bit == Engine.START) { if (up && h instanceof Card) gamePage(((Card) h).game, 0); return true; }
            if (bit == Engine.L || bit == Engine.R) {
                if (up) { List<String> t = Arrays.asList("all", "fav", "recent"); tab = t.get((Math.max(0, t.indexOf(tab)) + (bit == Engine.R ? 1 : 2)) % 3); firstFocus = tv; grid.scrollToPosition(0); apply(); }
                return true;
            }
        }
        return super.dispatchKeyEvent(e);
    }
    @Override public void onBackPressed() {
        if (panel.isOpen()) { panel.back(); return; }
        if (!query.isEmpty()) { search.setText(""); return; }
        if (tv && grid.computeVerticalScrollOffset() > artH) { grid.scrollToPosition(0); grid.post(() -> { RecyclerView.ViewHolder h = grid.findViewHolderForAdapterPosition(0); if (h != null) h.itemView.requestFocus(); }); return; }
        if (!tab.equals("all")) { tab = "all"; apply(); return; }
        if (tv) { closePage(); return; }
        super.onBackPressed();
    }
    @Override public void onWindowFocusChanged(boolean on) { super.onWindowFocusChanged(on); sky.run(on || panel.isOpen()); if (on && !search.hasFocus()) Ui.immersive(this); }
    @Override protected void onStop() { super.onStop(); if (receiver != null) { closePanel(); rescan(); } }
}
