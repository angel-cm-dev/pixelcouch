package io.github.angelcmdev.pixelcouch;

import android.content.Context;
import android.graphics.*;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.util.LruCache;
import android.widget.ImageView;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.*;
import java.util.regex.*;

/** Loads box art in the background with a small memory limit, and downloads it when asked. */
final class Covers {
    private Covers() {}
    private static final ExecutorService pool = Executors.newFixedThreadPool(2);
    private static final Handler main = new Handler(Looper.getMainLooper());
    private static final LruCache<String, Bitmap> cache = new LruCache<String, Bitmap>((int) Math.min(24 << 20, Runtime.getRuntime().maxMemory() / 8)) {
        @Override protected int sizeOf(String k, Bitmap b) { return b.getByteCount(); }
    };
    static File downloaded(Context c, String id) { return Library.data(c, "covers", id + ".png"); }
    static Uri uri(Context c, Library.Game g) {
        if (g.cover != null) return g.cover;
        File f = downloaded(c, g.id);
        return f.exists() ? Uri.fromFile(f) : null;
    }
    static void into(ImageView v, Library.Game g, int width, Runnable onArt) {
        v.setTag(g.id);
        Bitmap hit = cache.get(g.id);
        if (hit != null) { v.setImageBitmap(hit); if (onArt != null) onArt.run(); return; }
        v.setImageDrawable(null);
        Context app = v.getContext().getApplicationContext();
        pool.execute(() -> {
            if (!g.id.equals(v.getTag())) return; // scrolled away already
            Bitmap b = load(app, g, width);
            if (b == null) return;
            cache.put(g.id, b);
            main.post(() -> {
                if (!g.id.equals(v.getTag())) return;
                v.setImageBitmap(b);
                v.setAlpha(0f);
                v.animate().alpha(1f).setDuration(200).start();
                if (onArt != null) onArt.run();
            });
        });
    }
    private static Bitmap load(Context c, Library.Game g, int width) {
        Uri u = uri(c, g);
        if (u == null) return null;
        File thumb = new File(c.getCacheDir(), "t2-" + g.id + "-" + Integer.toHexString(u.hashCode()) + ".jpg");
        BitmapFactory.Options small = new BitmapFactory.Options();
        small.inPreferredConfig = Bitmap.Config.RGB_565;
        if (thumb.exists()) { Bitmap t = BitmapFactory.decodeFile(thumb.getPath(), small); if (t != null) return t; }
        try {
            byte[] d;
            try (InputStream in = c.getContentResolver().openInputStream(u)) { d = Library.readAll(in, 12 << 20); }
            BitmapFactory.Options o = new BitmapFactory.Options();
            o.inJustDecodeBounds = true;
            BitmapFactory.decodeByteArray(d, 0, d.length, o);
            o.inSampleSize = 1;
            while (o.outWidth / (o.inSampleSize * 2) >= width) o.inSampleSize *= 2;
            o.inJustDecodeBounds = false;
            o.inPreferredConfig = Bitmap.Config.RGB_565;
            Bitmap b = BitmapFactory.decodeByteArray(d, 0, d.length, o);
            if (b == null) return null;
            if (b.getWidth() > width) b = Bitmap.createScaledBitmap(b, width, Math.max(1, b.getHeight() * width / b.getWidth()), true);
            try (FileOutputStream out = new FileOutputStream(thumb)) { b.compress(Bitmap.CompressFormat.JPEG, 88, out); }
            return b;
        } catch (Exception e) { return null; }
    }

    /** Prepares the covers around the visible ones. */
    static void warm(Context c, List<Library.Game> list, int from, int to, int width) {
        Context app = c.getApplicationContext();
        for (int i = Math.max(0, from); i < Math.min(list.size(), to); i++) {
            Library.Game g = list.get(i);
            if (cache.get(g.id) == null) pool.execute(() -> { if (cache.get(g.id) == null) { Bitmap b = load(app, g, width); if (b != null) cache.put(g.id, b); } });
        }
    }

    // ---- Download (libretro-thumbnails), only when the person asks ----
    private static final String API = "https://api.github.com/repos/libretro-thumbnails/Nintendo_-_Super_Nintendo_Entertainment_System/git/trees/";
    private static final String BASE = "https://raw.githubusercontent.com/libretro-thumbnails/Nintendo_-_Super_Nintendo_Entertainment_System/master/Named_Boxarts/";
    static volatile boolean busy;
    interface Progress { void at(int done, int total, int found, String error); }

    static void download(Context c, List<Library.Game> games, Progress p) {
        if (busy) return;
        busy = true;
        Context app = c.getApplicationContext();
        new Thread(() -> {
            int done = 0, found = 0;
            List<Library.Game> todo = new ArrayList<>();
            for (Library.Game g : games) if (uri(app, g) == null) todo.add(g);
            try {
                Map<String, String> index = todo.isEmpty() ? new HashMap<>() : index();
                for (Library.Game g : todo) {
                    String name = match(index, g.title);
                    if (name != null) try {
                        byte[] d = picture(name, 2);
                        if (d != null && Library.write(downloaded(app, g.id), d)) found++;
                    } catch (IOException e) { Log.w("PixelCouch", "cover " + g.title + ": " + e); }
                    int a = ++done, b = found;
                    main.post(() -> p.at(a, todo.size(), b, null));
                }
                int b = found;
                main.post(() -> { busy = false; p.at(todo.size(), todo.size(), b, null); });
            } catch (Exception e) {
                main.post(() -> { busy = false; p.at(0, 0, 0, String.valueOf(e.getMessage())); });
            }
        }).start();
    }
    private static byte[] get(String url, int max) throws IOException {
        HttpURLConnection h = (HttpURLConnection) new URL(url).openConnection();
        h.setConnectTimeout(10000);
        h.setReadTimeout(20000);
        h.setRequestProperty("User-Agent", "PixelCouch");
        try (InputStream in = h.getInputStream()) { return Library.readAll(in, max); } finally { h.disconnect(); }
    }
    /** Some files only contain the name of another one. */
    private static byte[] picture(String name, int hops) throws IOException {
        byte[] d = get(BASE + URLEncoder.encode(name, "UTF-8").replace("+", "%20") + ".png", 12 << 20);
        if (d.length > 8 && (d[0] & 255) == 0x89 && d[1] == 'P') return d;
        String link = d.length < 300 ? new String(d, StandardCharsets.UTF_8).trim() : "";
        return hops > 0 && link.matches("[^/\\\\]+\\.png") ? picture(link.substring(0, link.length() - 4), hops - 1) : null;
    }
    private static Map<String, String> index() throws IOException {
        Map<String, String> out = new HashMap<>();
        try {
            org.json.JSONArray top = new org.json.JSONObject(new String(get(API + "master", 1 << 20), StandardCharsets.UTF_8)).getJSONArray("tree");
            String sha = null;
            for (int i = 0; i < top.length(); i++) if (top.getJSONObject(i).getString("path").equals("Named_Boxarts")) sha = top.getJSONObject(i).getString("sha");
            if (sha == null) throw new IOException("box art list not found");
            org.json.JSONArray all = new org.json.JSONObject(new String(get(API + sha, 8 << 20), StandardCharsets.UTF_8)).getJSONArray("tree");
            for (int i = 0; i < all.length(); i++) {
            String n = all.getJSONObject(i).getString("path");
            if (!n.endsWith(".png")) continue;
            n = n.substring(0, n.length() - 4);
            String k = key(n), old = out.get(k);
            if (old == null || rank(n) < rank(old)) out.put(k, n);
            }
        } catch (org.json.JSONException e) { throw new IOException(e); }
        return out;
    }
    private static int rank(String n) {
        int r = n.contains("(USA") ? 0 : n.contains("(World") ? 1 : n.contains("(Europe") ? 2 : n.contains("(Japan") ? 4 : 5;
        return r + (n.matches(".*\\((Beta|Proto|Sample|Demo).*") ? 20 : 0) + (n.contains("(Virtual Console") ? 8 : 0);
    }
    private static String key(String s) {
        StringBuilder b = new StringBuilder();
        for (String w : Library.plain(s.replaceAll("[(\\[][^)\\]]*[)\\]]", " ").replace("&", " and ")).replaceAll("[^a-z0-9]+", " ").trim().split(" ")) {
            if (w.equals("the") || w.isEmpty()) continue;
            switch (w) { case "ii": w = "2"; break; case "iii": w = "3"; break; case "iv": w = "4"; break; case "vi": w = "6"; break; case "vii": w = "7"; break; }
            b.append(b.length() > 0 ? " " : "").append(w);
        }
        return b.toString();
    }
    private static String match(Map<String, String> index, String title) {
        for (String t : title.contains(" - ") ? new String[]{title, title.split(" - ")[0]} : new String[]{title}) {
            String k = key(t);
            if (k.isEmpty()) continue;
            if (index.containsKey(k)) return index.get(k);
            Set<String> a = new HashSet<>(Arrays.asList(k.split(" ")));
            String best = null;
            double score = 0;
            for (Map.Entry<String, String> e : index.entrySet()) {
                Set<String> b = new HashSet<>(Arrays.asList(e.getKey().split(" ")));
                int all = b.size();
                b.retainAll(a);
                double s = b.size() / (double) (a.size() + all - b.size());
                if (s > score) { score = s; best = e.getValue(); }
            }
            if (score >= .75) return best;
        }
        return null;
    }
}
