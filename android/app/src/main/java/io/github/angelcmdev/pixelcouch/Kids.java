package io.github.angelcmdev.pixelcouch;

import android.content.Context;
import android.content.SharedPreferences;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.time.LocalDate;
import java.util.*;

/** Kids mode: only chosen games, a daily time limit, and a PIN to leave. */
final class Kids {
    private Kids() {}
    static boolean on(Context c) { return Library.prefs(c).getBoolean("kids", false); }
    static void set(Context c, boolean on) { Library.prefs(c).edit().putBoolean("kids", on).apply(); }
    static Set<String> allowed(Context c) { return new HashSet<>(Library.list(c, "kidsGames")); }
    static void toggle(Context c, String id) {
        List<String> l = Library.list(c, "kidsGames");
        if (!l.remove(id)) l.add(id);
        Library.setList(c, "kidsGames", l);
    }

    // ---- PIN: only a salted hash is kept ----
    static boolean hasPin(Context c) { return !Library.prefs(c).getString("kidsPin", "").isEmpty(); }
    static void setPin(Context c, String pin) {
        byte[] salt = new byte[16];
        new SecureRandom().nextBytes(salt);
        String s = hex(salt);
        Library.prefs(c).edit().putString("kidsPin", s + ":" + hash(s, pin)).putInt("kidsWrong", 0).apply();
    }
    /** After five wrong tries, waits one minute. */
    static boolean check(Context c, String pin) {
        SharedPreferences p = Library.prefs(c);
        long now = System.currentTimeMillis();
        if (now < p.getLong("kidsWait", 0) && p.getLong("kidsWait", 0) - now <= 60000) return false;
        String[] k = p.getString("kidsPin", "").split(":");
        boolean ok = k.length == 2 && MessageDigest.isEqual(hash(k[0], pin).getBytes(), k[1].getBytes());
        int wrong = ok ? 0 : p.getInt("kidsWrong", 0) + 1;
        p.edit().putInt("kidsWrong", wrong % 5).putLong("kidsWait", wrong >= 5 ? now + 60000 : 0).apply();
        return ok;
    }
    private static String hash(String salt, String pin) {
        try {
            byte[] h = (salt + pin).getBytes(StandardCharsets.UTF_8);
            MessageDigest d = MessageDigest.getInstance("SHA-256");
            for (int i = 0; i < 20000; i++) h = d.digest(h);
            return hex(h);
        } catch (NoSuchAlgorithmException e) { throw new IllegalStateException(e); }
    }
    private static String hex(byte[] b) { StringBuilder s = new StringBuilder(); for (byte x : b) s.append(String.format("%02x", x)); return s.toString(); }

    // ---- Time ----
    static int limit(Context c) { return Library.prefs(c).getInt("kidsLimit", 60); }
    static int used(Context c) {
        SharedPreferences p = Library.prefs(c);
        return LocalDate.now().toString().equals(p.getString("kidsDay", "")) ? p.getInt("kidsUsed", 0) : 0;
    }
    static void minute(Context c) { int u = used(c) + 1; Library.prefs(c).edit().putString("kidsDay", LocalDate.now().toString()).putInt("kidsUsed", u).apply(); }
    static boolean over(Context c) { return on(c) && limit(c) > 0 && used(c) >= limit(c); }
}
