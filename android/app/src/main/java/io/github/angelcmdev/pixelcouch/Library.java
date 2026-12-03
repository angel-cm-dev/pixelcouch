package io.github.angelcmdev.pixelcouch;

import android.content.*;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.util.Log;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.text.Normalizer;
import java.util.*;
import java.util.regex.*;
import java.util.zip.*;
import org.json.*;

/** The games, where they live, and everything saved about them. Ids match the Windows app (file name + size). */
final class Library {
    static final class Game {
        String id, file, title, region = "";
        boolean hack;
        Uri uri;
        long size;
        Uri cover;
    }
    static final Set<String> EXT = new HashSet<>(Arrays.asList("smc", "sfc", "fig", "swc", "bs", "zip"));
    static final int MAX_ROM = 9 << 20;
    private static List<Game> games = new ArrayList<>();

    private Library() {}
    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("pixelcouch", 0); }
    static List<Game> all() { return games; }
    static Game byId(String id) { for (Game g : games) if (g.id.equals(id)) return g; return null; }

    // ---- The last list, to show the library at once while scanning ----
    static List<Game> cached(Context c) {
        byte[] d = read(data(c, "cache", "library.json"));
        List<Game> out = new ArrayList<>();
        if (d != null) try {
            JSONArray a = new JSONArray(new String(d, StandardCharsets.UTF_8));
            for (int i = 0; i < a.length(); i++) {
                JSONObject o = a.getJSONObject(i);
                Game g = new Game();
                g.file = o.getString("f"); g.size = o.getLong("s"); g.uri = Uri.parse(o.getString("u"));
                if (o.has("c")) g.cover = Uri.parse(o.getString("c"));
                g.id = o.getString("i");
                describe(g);
                out.add(g);
            }
        } catch (JSONException e) { out.clear(); }
        return games = out;
    }
    private static void remember(Context c, List<Game> list) {
        JSONArray a = new JSONArray();
        try {
            for (Game g : list) {
                JSONObject o = new JSONObject().put("f", g.file).put("s", g.size).put("u", g.uri.toString()).put("i", g.id);
                if (g.cover != null) o.put("c", g.cover.toString());
                a.put(o);
            }
        } catch (JSONException e) { return; }
        write(data(c, "cache", "library.json"), a.toString().getBytes(StandardCharsets.UTF_8));
    }

    // ---- Collections ----
    static List<String> collections(Context c) {
        List<String> out = new ArrayList<>();
        String s = prefs(c).getString("collections", null);
        if (s == null) s = Ui.t("RPG\nCarreras\nPeleas\nPara dos", "RPG\nRacing\nFighting\nFor two");
        for (String x : s.split("\n")) if (!x.isEmpty()) out.add(x);
        return out;
    }
    static void addCollection(Context c, String name) {
        name = name.replaceAll("\\p{Cntrl}", " ").trim();
        List<String> l = collections(c);
        if (name.isEmpty() || name.length() > 30 || l.contains(name) || l.size() >= 30) return;
        l.add(name);
        prefs(c).edit().putString("collections", String.join("\n", l)).apply();
    }
    static void removeCollection(Context c, String name) {
        List<String> l = collections(c);
        l.remove(name);
        prefs(c).edit().putString("collections", String.join("\n", l)).remove("col:" + name).apply();
    }
    static boolean inCollection(Context c, String name, String id) { return list(c, "col:" + name).contains(id); }
    static void toggleCollection(Context c, String name, String id) {
        List<String> l = list(c, "col:" + name);
        if (!l.remove(id)) l.add(id);
        setList(c, "col:" + name, l);
    }

    // ---- Scanning ----
    static synchronized List<Game> scan(Context c) {
        Map<String, Game> found = new LinkedHashMap<>();
        for (File root : roots(c)) walk(root, 0, found);
        String tree = prefs(c).getString("tree", "");
        if (!tree.isEmpty()) try {
            Uri u = Uri.parse(tree);
            walkTree(c, u, DocumentsContract.getTreeDocumentId(u), 0, found);
        } catch (Exception e) { Log.w("PixelCouch", "folder not available", e); }
        List<Game> list = new ArrayList<>(found.values());
        list.sort((a, b) -> a.title.compareToIgnoreCase(b.title));
        remember(c, list);
        return games = list;
    }
    /** The app's own folder, also on USB drives and SD cards (Android/data/…/files/games). */
    static List<File> roots(Context c) {
        List<File> out = new ArrayList<>();
        for (File f : c.getExternalFilesDirs(null)) if (f != null) out.add(new File(f, "games"));
        for (File f : out) f.mkdirs();
        return out;
    }
    private static void walk(File dir, int depth, Map<String, Game> out) {
        File[] list = dir.listFiles();
        if (list == null) return;
        Map<String, File> images = new HashMap<>();
        for (File f : list) if (isImage(f.getName())) images.put(base(f.getName()), f);
        for (String sub : new String[]{"covers", "portadas", "boxart"}) {
            File[] in = new File(dir, sub).listFiles();
            if (in != null) for (File f : in) if (isImage(f.getName())) images.putIfAbsent(base(f.getName()), f);
        }
        for (File f : list) {
            if (f.isDirectory()) { if (depth < 4 && !f.getName().startsWith(".")) walk(f, depth + 1, out); continue; }
            File img = images.get(f.getName().contains(".") && EXT.contains(ext(f.getName())) ? base(f.getName()) : f.getName().toLowerCase(Locale.ROOT));
            add(f.getName(), f.length(), Uri.fromFile(f), img == null ? null : Uri.fromFile(img), out);
        }
    }
    private static void walkTree(Context c, Uri tree, String docId, int depth, Map<String, Game> out) {
        List<String[]> files = new ArrayList<>(), dirs = new ArrayList<>();
        Map<String, Uri> images = new HashMap<>();
        try (Cursor q = c.getContentResolver().query(DocumentsContract.buildChildDocumentsUriUsingTree(tree, docId),
            new String[]{"document_id", "_display_name", "mime_type", "_size"}, null, null, null)) {
            if (q == null) return;
            while (q.moveToNext()) {
                String[] r = {q.getString(0), q.getString(1), q.getString(2), q.getString(3)};
                if (r[1] == null) continue;
                if (DocumentsContract.Document.MIME_TYPE_DIR.equals(r[2])) dirs.add(r);
                else if (isImage(r[1])) images.put(base(r[1]), DocumentsContract.buildDocumentUriUsingTree(tree, r[0]));
                else files.add(r);
            }
        }
        for (String[] d : dirs) if (d[1].matches("(?i)covers|portadas|boxart")) {
            try (Cursor q = c.getContentResolver().query(DocumentsContract.buildChildDocumentsUriUsingTree(tree, d[0]),
                new String[]{"document_id", "_display_name"}, null, null, null)) {
                while (q != null && q.moveToNext()) if (isImage(q.getString(1))) images.putIfAbsent(base(q.getString(1)), DocumentsContract.buildDocumentUriUsingTree(tree, q.getString(0)));
            }
        }
        for (String[] f : files) {
            String key = EXT.contains(ext(f[1])) ? base(f[1]) : f[1].toLowerCase(Locale.ROOT);
            long size = 0;
            try { size = Long.parseLong(f[3]); } catch (Exception ignored) {}
            add(f[1], size, DocumentsContract.buildDocumentUriUsingTree(tree, f[0]), images.get(key), out);
        }
        if (depth < 4) for (String[] d : dirs) if (!d[1].startsWith(".")) walkTree(c, tree, d[0], depth + 1, out);
    }
    private static void add(String name, long size, Uri uri, Uri cover, Map<String, Game> out) {
        if (!isRom(name, size)) return;
        Game g = new Game();
        g.file = name; g.size = size; g.uri = uri; g.cover = cover;
        g.id = id(name, size);
        describe(g);
        out.putIfAbsent(g.id, g);
    }
    static boolean isRom(String name, long size) {
        String e = ext(name);
        if (EXT.contains(e)) return size > 0 && size <= MAX_ROM;
        boolean noExt = !e.matches("[a-z][a-z0-9+]{0,3}");
        return noExt && size >= 131072 && size <= 8 * 1048576 + 512 && (size % 1024 == 0 || size % 1024 == 512);
    }
    static String ext(String n) { int i = n.lastIndexOf('.'); return i < 0 ? "" : n.substring(i + 1).toLowerCase(Locale.ROOT); }
    static String base(String n) { int i = n.lastIndexOf('.'); return (i < 0 ? n : n.substring(0, i)).toLowerCase(Locale.ROOT); }
    private static boolean isImage(String n) { return n.matches("(?i).*\\.(png|jpe?g|webp)"); }
    private static String id(String name, long size) {
        try {
            byte[] h = MessageDigest.getInstance("SHA-1").digest((name.toLowerCase(Locale.ROOT) + ":" + size).getBytes(StandardCharsets.UTF_8));
            StringBuilder s = new StringBuilder();
            for (int i = 0; i < 8; i++) s.append(String.format("%02x", h[i]));
            return s.toString();
        } catch (Exception e) { throw new IllegalStateException(e); }
    }
    private static final Pattern TAG = Pattern.compile("[(\\[]([^)\\]]+)[)\\]]");
    private static void describe(Game g) {
        String b = EXT.contains(ext(g.file)) ? g.file.substring(0, g.file.lastIndexOf('.')) : g.file;
        String low = " " + b.toLowerCase(Locale.ROOT) + " ";
        g.hack = low.contains("hack");
        String t = TAG.matcher(b).replaceAll(" ").replace('_', ' ').replaceAll("(?i)(\\s+(U|E|J|S|ESP|USA|EUR|JAP|IPS|SPA))+\\s*$", "").replaceAll("\\s+", " ").trim();
        Matcher m = Pattern.compile("(?i)^(.*), (The|El|La|Los|Las)$").matcher(t);
        if (m.matches()) t = m.group(2) + " " + m.group(1);
        g.title = t.isEmpty() ? b : t;
        if (low.matches(".*[^a-z](esp|spa|spain|s)[^a-z].*") && low.matches(".*([(\\[](s|esp|spain|t\\+spa)|\\besp\\b|\\bspa).*")) g.region = "ESP";
        else if (low.matches(".*[(\\[](u|usa)[ ,)\\]].*")) g.region = "USA";
        else if (low.matches(".*[(\\[](e|europe|eur)[ ,)\\]].*")) g.region = "EUR";
        else if (low.matches(".*[(\\[](j|japan|jap)[ ,)\\]].*")) g.region = "JPN";
    }
    static String plain(String s) { return Normalizer.normalize(s, Normalizer.Form.NFD).replaceAll("\\p{M}", "").toLowerCase(Locale.ROOT); }

    // ---- Reading ----
    static byte[] readRom(Context c, Game g) throws IOException {
        try (InputStream in = new BufferedInputStream(c.getContentResolver().openInputStream(g.uri))) {
            if (!ext(g.file).equals("zip")) return readAll(in, MAX_ROM);
            ZipInputStream z = new ZipInputStream(in);
            for (ZipEntry e; (e = z.getNextEntry()) != null; ) {
                String x = ext(e.getName());
                if (!e.isDirectory() && EXT.contains(x) && !x.equals("zip")) return readAll(z, MAX_ROM);
            }
            throw new IOException("no game inside the zip");
        }
    }
    static byte[] readAll(InputStream in, int max) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream(1 << 20);
        byte[] buf = new byte[65536];
        for (int n; (n = in.read(buf)) > 0; ) { out.write(buf, 0, n); if (out.size() > max) throw new IOException("file too large"); }
        return out.toByteArray();
    }
    /** Adds a game to the app's own folder. Only game files and covers are accepted, and nothing is overwritten. */
    static boolean importFile(Context c, String name, InputStream in, long size) throws IOException {
        name = name.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_").replaceAll("^\\.+", "");
        boolean img = isImage(name);
        File dir = roots(c).get(0);
        if (img) { dir = new File(dir, "covers"); dir.mkdirs(); }
        if (name.isEmpty() || name.length() > 180 || (!img && !EXT.contains(ext(name)) && !isRom(name, size))) return false;
        File to = new File(dir, name), tmp = new File(dir, ".part-" + System.nanoTime());
        if (to.exists()) return true;
        byte[] data = readAll(in, MAX_ROM);
        if (size >= 0 && data.length != size) return false;
        try (FileOutputStream o = new FileOutputStream(tmp)) { o.write(data); }
        if (tmp.renameTo(to)) return true;
        tmp.delete();
        return false;
    }

    // ---- Saved data ----
    static File data(Context c, String kind, String name) {
        File d = new File(c.getFilesDir(), kind);
        d.mkdirs();
        return new File(d, name);
    }
    static byte[] read(File f) {
        for (File x : new File[]{f, new File(f.getPath() + ".bak")}) {
            if (!x.exists() || x.length() == 0) continue;
            try (FileInputStream in = new FileInputStream(x)) { return readAll(in, 64 << 20); } catch (IOException e) { Log.w("PixelCouch", e); }
        }
        return null;
    }
    /** Writes aside and then swaps, keeping the previous file: a power cut never ruins a save. */
    static synchronized boolean write(File f, byte[] d) {
        if (d == null || d.length == 0) return false;
        File tmp = new File(f.getPath() + ".tmp"), bak = new File(f.getPath() + ".bak");
        try (FileOutputStream o = new FileOutputStream(tmp)) { o.write(d); o.getFD().sync(); } catch (IOException e) { Log.w("PixelCouch", e); return false; }
        if (f.exists()) { bak.delete(); f.renameTo(bak); }
        return tmp.renameTo(f);
    }
    static List<String> list(Context c, String key) {
        String s = prefs(c).getString(key, "");
        return s.isEmpty() ? new ArrayList<>() : new ArrayList<>(Arrays.asList(s.split(",")));
    }
    static void setList(Context c, String key, List<String> v) { prefs(c).edit().putString(key, String.join(",", v)).apply(); }
    static boolean toggleFavorite(Context c, String id) {
        List<String> f = list(c, "favorites");
        boolean on = !f.remove(id);
        if (on) f.add(id);
        setList(c, "favorites", f);
        return on;
    }
    static void played(Context c, String id) {
        List<String> r = list(c, "recents");
        r.remove(id);
        r.add(0, id);
        setList(c, "recents", r.size() > 20 ? r.subList(0, 20) : r);
    }

    // ---- Cheats ----
    static final class Cheat { String name, code; boolean on; }
    static List<Cheat> cheats(Context c, String id) {
        List<Cheat> out = new ArrayList<>();
        byte[] d = read(data(c, "cheats", id + ".json"));
        if (d != null) try {
            JSONArray a = new JSONArray(new String(d, StandardCharsets.UTF_8));
            for (int i = 0; i < a.length() && i < 200; i++) {
                JSONObject o = a.getJSONObject(i);
                String code = cleanCode(o.optString("code"));
                if (code.isEmpty()) continue;
                Cheat x = new Cheat();
                x.code = code; x.name = o.optString("name", code); x.on = o.optBoolean("on");
                out.add(x);
            }
        } catch (JSONException e) { Log.w("PixelCouch", e); }
        return out;
    }
    static void saveCheats(Context c, String id, List<Cheat> list) {
        JSONArray a = new JSONArray();
        try { for (Cheat x : list) a.put(new JSONObject().put("name", x.name).put("code", x.code).put("on", x.on)); } catch (JSONException e) { return; }
        write(data(c, "cheats", id + ".json"), a.toString().getBytes(StandardCharsets.UTF_8));
    }
    /** Game Genie (DD62-6D07) or Action Replay (7E001905, 7E0019:05). Empty when wrong. */
    static String cleanCode(String s) {
        StringBuilder out = new StringBuilder();
        for (String p : s.toUpperCase(Locale.ROOT).split("[+\\s,;]+")) {
            if (p.isEmpty()) continue;
            String k;
            Matcher m = Pattern.compile("([0-9A-F]{6})[:=]?([0-9A-F]{2})").matcher(p);
            if (p.matches("[0-9A-F]{4}-[0-9A-F]{4}")) k = p;
            else if (m.matches()) k = m.group(1) + m.group(2);
            else return "";
            out.append(out.length() > 0 ? "+" : "").append(k);
        }
        return out.length() > 240 ? "" : out.toString();
    }
}
