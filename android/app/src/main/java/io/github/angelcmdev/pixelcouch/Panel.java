package io.github.angelcmdev.pixelcouch;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.drawable.GradientDrawable;
import android.view.*;
import android.widget.*;

/** Side panel used for the pause menu, settings and their pages. Works by touch, remote, controller and keyboard. */
final class Panel extends FrameLayout {
    private final LinearLayout rows;
    private final TextView title, label;
    private final ScrollView scroll;
    private final View shade;
    private final LinearLayout card;
    Runnable onBack;
    private int count, nextIcon;
    Panel icon(int res) { nextIcon = res; return this; }

    Panel(Context c) {
        super(c);
        shade = new View(c);
        shade.setBackgroundColor(Ui.alpha(Ui.BG, 0xB8));
        shade.setOnClickListener(v -> back());
        addView(shade, new LayoutParams(-1, -1));
        card = new LinearLayout(c);
        card.setOrientation(LinearLayout.VERTICAL);
        int pad = Ui.px(c, 24);
        card.setPadding(pad + Ui.px(c, Ui.isTv(c) ? 16 : 0), pad, pad, pad / 2);
        GradientDrawable g = new GradientDrawable(GradientDrawable.Orientation.LEFT_RIGHT, new int[]{Theme.now.panelA, Theme.now.panelB});
        float r = Ui.px(c, 28);
        g.setCornerRadii(new float[]{0, 0, r, r, r, r, 0, 0});
        card.setBackground(g);
        card.setClipToPadding(false);
        card.setClickable(true);
        label = Ui.text(c, "", 12, Ui.ACCENT, Ui.BOLD);
        label.setLetterSpacing(.2f);
        title = Ui.text(c, "", Theme.now.mono ? 23 : 26, Ui.TEXT, Ui.HEAVY);
        title.setMaxLines(2);
        title.setPadding(0, Ui.px(c, 6), 0, Ui.px(c, 16));
        rows = new LinearLayout(c);
        rows.setOrientation(LinearLayout.VERTICAL);
        rows.setClipChildren(false);
        rows.setPadding(Ui.px(c, 12), Ui.px(c, 6), Ui.px(c, 12), Ui.px(c, 24));
        rows.setClipToPadding(false);
        scroll = new ScrollView(c);
        scroll.setVerticalScrollBarEnabled(false);
        scroll.setClipChildren(false);
        scroll.addView(rows);
        card.addView(label);
        card.addView(title);
        LinearLayout.LayoutParams sp = new LinearLayout.LayoutParams(-1, 0, 1);
        sp.leftMargin = sp.rightMargin = -Ui.px(c, 12); // room for the selected row to grow
        card.addView(scroll, sp);
        int screen = getResources().getDisplayMetrics().widthPixels;
        addView(card, new LayoutParams(Math.min(Ui.px(c, 400), (int) (screen * .9f)), -1));
        setVisibility(GONE);
    }
    /** While it is open the selection never leaves for what is behind. */
    @Override public View focusSearch(View from, int direction) {
        View to = super.focusSearch(from, direction);
        for (Object p = to; p instanceof View; p = ((View) p).getParent()) if (p == this) return to;
        return isOpen() ? from : to;
    }
    boolean isOpen() { return getVisibility() == VISIBLE && getAlpha() > 0 && isEnabled(); }

    /** Starts a page: its rows are added next. */
    Panel page(String lab, String tit, Runnable back) {
        label.setText(lab.toUpperCase());
        title.setText(tit);
        rows.removeAllViews();
        count = 0;
        scroll.scrollTo(0, 0);
        onBack = back;
        return this;
    }
    View row(String name, String value, Runnable r) {
        Context c = getContext();
        LinearLayout l = new LinearLayout(c);
        l.setGravity(Gravity.CENTER_VERTICAL);
        l.setPadding(Ui.px(c, 16), Ui.px(c, 8), Ui.px(c, 16), Ui.px(c, 8));
        l.setMinimumHeight(Ui.px(c, 48));
        l.setBackground(Ui.states(c, Ui.SURFACE, Ui.ACCENT, Ui.px(c, 14)));
        if (nextIcon != 0) {
            ImageView i = new ImageView(c);
            i.setImageResource(nextIcon);
            i.setImageTintList(Ui.ink(Ui.ACCENT));
            i.setDuplicateParentStateEnabled(true);
            LinearLayout.LayoutParams ip = new LinearLayout.LayoutParams(Ui.px(c, 22), Ui.px(c, 22));
            ip.rightMargin = Ui.px(c, 14);
            l.addView(i, ip);
            nextIcon = 0;
        }
        TextView nm = Ui.text(c, name, 16, Ui.TEXT, Ui.BOLD);
        nm.setTextColor(Ui.ink(Ui.TEXT));
        nm.setDuplicateParentStateEnabled(true);
        l.addView(nm, new LinearLayout.LayoutParams(0, -2, 1));
        if (value != null) {
            TextView vl = Ui.text(c, value, 14, Ui.GOLD, Ui.BOLD);
            vl.setTextColor(Ui.ink(Ui.GOLD));
            vl.setDuplicateParentStateEnabled(true);
            l.addView(vl);
        }
        return put(l, r);
    }
    View check(String name, String note, boolean on, Runnable r) {
        Context c = getContext();
        LinearLayout l = (LinearLayout) row(name, on ? "●" : "○", r);
        if (note != null) {
            LinearLayout col = new LinearLayout(c);
            col.setOrientation(LinearLayout.VERTICAL);
            View first = l.getChildAt(0);
            l.removeView(first);
            col.setDuplicateParentStateEnabled(true);
            col.addView(first, new LinearLayout.LayoutParams(-1, -2));
            TextView n = Ui.text(c, note, 12, Ui.MUTED, android.graphics.Typeface.DEFAULT);
            n.setPadding(0, Ui.px(c, 4), Ui.px(c, 8), 0);
            n.setTextColor(Ui.ink(Ui.MUTED));
            n.setDuplicateParentStateEnabled(true);
            col.addView(n);
            l.addView(col, 0, new LinearLayout.LayoutParams(0, -2, 1));
        }
        return l;
    }
    View slot(String name, String note, Bitmap shot, Runnable r) {
        Context c = getContext();
        LinearLayout l = (LinearLayout) check(name, note, false, r);
        l.removeViewAt(l.getChildCount() - 1);
        ImageView i = new ImageView(c);
        i.setBackground(Ui.round(0x66000000, Ui.px(c, 8)));
        i.setClipToOutline(true);
        i.setScaleType(ImageView.ScaleType.CENTER_CROP);
        if (shot != null) i.setImageBitmap(shot);
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(Ui.px(c, 76), Ui.px(c, 60));
        p.rightMargin = Ui.px(c, 14);
        l.addView(i, 0, p);
        l.setPadding(Ui.px(c, 8), Ui.px(c, 8), Ui.px(c, 14), Ui.px(c, 8));
        return l;
    }
    TextView note(String s) {
        TextView v = Ui.text(getContext(), s, 14, Ui.MUTED, android.graphics.Typeface.DEFAULT);
        v.setLineSpacing(0, 1.3f);
        v.setPadding(Ui.px(getContext(), 4), Ui.px(getContext(), 4), 0, Ui.px(getContext(), 12));
        add(v);
        return v;
    }
    void add(View v) {
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-1, -2);
        p.bottomMargin = Ui.px(getContext(), 8);
        rows.addView(v, p);
        Ui.enter(v, count++, -Ui.px(getContext(), 28), 0);
    }
    private View put(View v, Runnable r) {
        v.setFocusable(true);
        v.setOnClickListener(x -> { Sfx.select(getContext()); r.run(); });
        v.setOnFocusChangeListener((x, on) -> { if (on) Sfx.move(getContext()); x.animate().scaleX(on ? 1.03f : 1).scaleY(on ? 1.03f : 1).setDuration(on ? 220 : 140).setInterpolator(on ? Ui.SPRING : Ui.OUT).start(); });
        Ui.dip(v);
        add(v);
        return v;
    }
    /** Shows the page. Focus goes to the given row, or to the first one. */
    void show(View focus) {
        boolean opening = getVisibility() != VISIBLE || !isEnabled();
        setEnabled(true);
        setVisibility(VISIBLE);
        if (opening) {
            Sfx.open(getContext());
            shade.animate().cancel();
            shade.setAlpha(0);
            shade.animate().alpha(1).setDuration(220).start();
            card.animate().cancel();
            card.setTranslationX(-Ui.px(getContext(), 420));
            card.animate().translationX(0).setDuration(320).setInterpolator(Ui.OUT).start();
        }
        View f = focus;
        for (int i = 0; f == null && i < rows.getChildCount(); i++) if (rows.getChildAt(i).isFocusable()) f = rows.getChildAt(i);
        if (f != null) { View x = f; x.requestFocus(); post(x::requestFocus); }
    }
    void hide() {
        if (!isEnabled() || getVisibility() != VISIBLE) return;
        setEnabled(false);
        shade.animate().alpha(0).setDuration(180).start();
        card.animate().translationX(-Ui.px(getContext(), 420)).setDuration(200).setInterpolator(Ui.OUT).withEndAction(() -> { if (!isEnabled()) setVisibility(GONE); }).start();
    }
    void back() { Sfx.back(getContext()); if (onBack != null) onBack.run(); else hide(); }
}
