package io.github.angelcmdev.pixelcouch;

import android.content.Context;
import java.io.*;
import java.util.*;
import java.util.regex.Pattern;
import java.util.zip.*;

/** Copies of saves: a trash for overwritten ones, and one zip with everything. */
final class Backup {
    private Backup() {}
    private static final Pattern SAFE = Pattern.compile("(saves/[a-f0-9]{16}\\.srm|states/[a-f0-9]{16}-(auto|[1-4])\\.state|shots/[a-f0-9]{16}-(auto|[1-4])\\.png|cheats/[a-f0-9]{16}\\.json)");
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
