package io.github.angelcmdev.pixelcouch;

import android.content.Context;
import java.io.*;
import java.util.*;
import java.util.regex.Pattern;
import java.util.zip.*;

/** Copies of saves: a trash for overwritten ones, and one zip with everything. */
final class Backup {
    private Backup() {}
    private static final Pattern SAFE = Pattern.compile("(saves/[a-f0-9]{16}\\.srm|states/[a-f0-9]{16}-(auto|[1-8])\\.state|shots/[a-f0-9]{16}-(auto|[1-8])\\.png|cheats/[a-f0-9]{16}\\.json)");
    private static final String[] KINDS = {"saves", "states", "shots", "cheats"};
    private static final int KEEP = 8;

    // ---- Trash: the last 8 overwritten saves of each game ----
    static void trash(Context c, String id, String slot) {
        File state = Library.data(c, "states", id + "-" + slot + ".state"), shot = Library.data(c, "shots", id + "-" + slot + ".png");
        byte[] d = state.exists() ? Library.read(state) : null;
        if (d == null) return;
        String name = id + "-" + slot + "-" + state.lastModified();
        Library.write(Library.data(c, "trash", name + ".state"), d);
        byte[] s = shot.exists() ? Library.read(shot) : null;
        if (s != null) Library.write(Library.data(c, "trash", name + ".png"), s);
        List<File> all = trashed(c, id);
        for (int i = KEEP; i < all.size(); i++) {
            new File(all.get(i).getPath().replace(".state", ".png")).delete();
            all.get(i).delete();
        }
    }
    /** Newest first. */
    static List<File> trashed(Context c, String id) {
        File[] f = new File(c.getFilesDir(), "trash").listFiles((d, n) -> n.startsWith(id + "-") && n.endsWith(".state"));
        List<File> out = f == null ? new ArrayList<>() : new ArrayList<>(Arrays.asList(f));
        out.sort((a, b) -> Long.compare(time(b), time(a)));
        return out;
    }
    static long time(File f) { String n = f.getName(); try { return Long.parseLong(n.substring(n.lastIndexOf('-') + 1, n.lastIndexOf('.'))); } catch (RuntimeException e) { return 0; } }
    static String slot(File f) { return f.getName().split("-")[1]; }

    // ---- Shared with a PC ----
    static String hex(byte[] d) { StringBuilder b = new StringBuilder(); for (byte x : d) b.append(String.format(Locale.ROOT, "%02x", x)); return b.toString(); }
    /** The file of a known name, or null. */
    static File file(Context c, String name) {
        if (!SAFE.matcher(name).matches()) return null;
        String[] p = name.split("/");
        return Library.data(c, p[0], p[1]);
    }
    private static final Map<String, String> hashes = new HashMap<>(); // path:size:time -> hash
    private static String hash(File f) {
        String k = f.getPath() + ":" + f.length() + ":" + f.lastModified(), h = hashes.get(k);
        if (h != null) return h;
        byte[] d = Library.read(f);
        if (d == null) return null;
        try { h = hex(java.security.MessageDigest.getInstance("SHA-1").digest(d)); } catch (java.security.NoSuchAlgorithmException e) { return null; }
        hashes.put(k, h);
        return h;
    }
    /** name -> time and hash of every save. */
    static String index(Context c) {
        org.json.JSONObject all = new org.json.JSONObject();
        for (String k : KINDS) {
            File[] list = new File(c.getFilesDir(), k).listFiles();
            if (list != null) for (File f : list) {
                String name = k + "/" + f.getName();
                if (!SAFE.matcher(name).matches() || f.length() == 0) continue;
                String h = hash(f);
                if (h != null) try { all.put(name, new org.json.JSONObject().put("time", f.lastModified()).put("hash", h)); } catch (org.json.JSONException ignored) {}
            }
        }
        return all.toString();
    }
    static boolean put(Context c, String name, byte[] d, long time) {
        File f = file(c, name);
        if (f == null) return false;
        if (name.startsWith("states/")) trash(c, f.getName().substring(0, 16), f.getName().substring(17, f.getName().indexOf('.')));
        if (!Library.write(f, d)) return false; // the replaced one stays beside it as .bak
        if (time > 0) f.setLastModified(time);
        return true;
    }

    // ---- Everything in one zip ----
    static void zip(Context c, OutputStream out) throws IOException {
        ZipOutputStream z = new ZipOutputStream(out);
        for (String k : KINDS) {
            File[] list = new File(c.getFilesDir(), k).listFiles();
            if (list == null) continue;
            for (File f : list) {
                String name = k + "/" + f.getName();
                if (!SAFE.matcher(name).matches()) continue;
                z.putNextEntry(new ZipEntry(name));
                try (FileInputStream in = new FileInputStream(f)) { byte[] b = new byte[65536]; for (int n; (n = in.read(b)) > 0; ) z.write(b, 0, n); }
                z.closeEntry();
            }
        }
        z.finish();
    }
    /** Restores only files with known names; the replaced saves go to the trash. */
    static int restore(Context c, InputStream in) throws IOException {
        ZipInputStream z = new ZipInputStream(in);
        int n = 0;
        long total = 0;
        for (ZipEntry e; (e = z.getNextEntry()) != null && n < 5000; ) {
            if (!SAFE.matcher(e.getName()).matches()) continue;
            byte[] d = Library.readAll(z, 4 << 20);
            total += d.length;
            if (total > 400L << 20) throw new IOException("backup too large");
            String[] p = e.getName().split("/");
            if (p[0].equals("states")) trash(c, p[1].substring(0, 16), p[1].substring(17, p[1].indexOf('.')));
            if (Library.write(Library.data(c, p[0], p[1]), d)) n++;
        }
        return n;
    }
}
