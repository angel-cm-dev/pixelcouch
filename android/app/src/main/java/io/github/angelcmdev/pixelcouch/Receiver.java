package io.github.angelcmdev.pixelcouch;

import android.content.Context;
import android.util.Log;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.*;

/**
 * Receives games over the home Wi-Fi while its screen is open, with the code shown on the TV.
 * After a PC was paired it also listens, quietly, while the library is in front, so both keep the same saves:
 * that needs the key given to that PC. It answers only to the local network.
 */
final class Receiver {
    final String code = String.format(Locale.ROOT, "%06d", new SecureRandom().nextInt(1000000));
    private ServerSocket server;
    private final Context app;
    private final Runnable onGame;
    private volatile int wrong;

    private final boolean quiet;

    Receiver(Context c, boolean quiet, Runnable onGame) { app = c.getApplicationContext(); this.quiet = quiet; this.onGame = onGame; }

    static String key(Context c) { return Library.prefs(c).getString("syncKey", ""); }

    /** The address to type in a browser, or null when there is no local network. */
    String start() {
        try {
            InetAddress me = localAddress();
            if (me == null) return null;
            for (int port : new int[]{8080, 8090, 0}) try { server = new ServerSocket(port, 8, me); break; } catch (IOException ignored) {}
            if (server == null) return null;
            new Thread(this::loop).start();
            return "http://" + me.getHostAddress() + ":" + server.getLocalPort();
        } catch (Exception e) { Log.w("PixelCouch", e); return null; }
    }
    void stop() { try { if (server != null) server.close(); } catch (IOException ignored) {} }

    private static InetAddress localAddress() throws SocketException {
        InetAddress other = null;
        for (NetworkInterface n : Collections.list(NetworkInterface.getNetworkInterfaces())) {
            if (!n.isUp() || n.isLoopback() || n.isPointToPoint()) continue;
            for (InetAddress a : Collections.list(n.getInetAddresses())) if (a instanceof Inet4Address && a.isSiteLocalAddress()) {
                if (n.getName().startsWith("wlan") || n.getName().startsWith("eth")) return a;
                other = a;
            }
        }
        return other;
    }
    private void loop() {
        while (!server.isClosed()) try {
            Socket s = server.accept();
            s.setSoTimeout(15000);
            serve(s); // one at a time: simple and light
        } catch (IOException ignored) {}
    }
    private void serve(Socket s) throws IOException {
        try (Socket x = s; InputStream in = new BufferedInputStream(s.getInputStream()); OutputStream out = s.getOutputStream()) {
            if (!s.getInetAddress().isSiteLocalAddress()) return;
            String first = line(in);
            Map<String, String> head = new HashMap<>();
            for (String l; !(l = line(in)).isEmpty() && head.size() < 60; ) {
                int i = l.indexOf(':');
                if (i > 0) head.put(l.substring(0, i).toLowerCase(Locale.ROOT), l.substring(i + 1).trim());
            }
            String[] r = first.split(" ");
            if (r.length < 2) return;
            if (r[0].equals("GET") && quiet) { reply(out, "404 Not Found", "text/plain", "PixelCouch"); return; }
            if (r[0].equals("GET")) { reply(out, "200 OK", "text/html; charset=utf-8", page()); return; }
            // A custom header cannot be sent by another website without permission, so other pages cannot post here.
            String mine = key(app), theirs = head.get("x-key");
            if (r[0].equals("POST") && theirs != null) {
                if (mine.isEmpty() || !java.security.MessageDigest.isEqual(mine.getBytes(StandardCharsets.US_ASCII), theirs.getBytes(StandardCharsets.US_ASCII))) { reply(out, "403 Forbidden", "text/plain", "key"); return; }
                sync(head, in, out);
                return;
            }
            String given = head.get("x-code");
            if (quiet) { reply(out, "403 Forbidden", "text/plain", "code"); return; }
            if (!r[0].equals("POST") || given == null) { reply(out, "400 Bad Request", "text/plain", "bad"); return; }
            if (wrong >= 10 || !given.equals(code)) { wrong++; reply(out, "403 Forbidden", "text/plain", "code"); return; }
            if ("pair".equals(head.get("x-do"))) {
                if (mine.isEmpty()) {
                    byte[] k = new byte[16];
                    new SecureRandom().nextBytes(k);
                    mine = Backup.hex(k);
                    Library.prefs(app).edit().putString("syncKey", mine).apply();
                }
                reply(out, "200 OK", "text/plain", mine);
                return;
            }
            long size = Long.parseLong(head.getOrDefault("content-length", "-1"));
            String name = URLDecoder.decode(head.getOrDefault("x-name", ""), "UTF-8");
            if ("backup".equals(head.get("x-do"))) {
                File f = new File(app.getCacheDir(), "backup.zip");
                try (OutputStream z = new BufferedOutputStream(new FileOutputStream(f))) { Backup.zip(app, z); }
                out.write(("HTTP/1.1 200 OK\r\nContent-Type: application/zip\r\nContent-Length: " + f.length() + "\r\nConnection: close\r\n\r\n").getBytes(StandardCharsets.US_ASCII));
                try (InputStream z = new FileInputStream(f)) { byte[] b = new byte[65536]; for (int n; (n = z.read(b)) > 0; ) out.write(b, 0, n); }
                out.flush();
                f.delete();
                return;
            }
            if ("restore".equals(head.get("x-do"))) {
                int n = size > 0 && size <= 300L << 20 ? Backup.restore(app, new Limited(in, size)) : 0;
                reply(out, n > 0 ? "200 OK" : "415 No", "text/plain", String.valueOf(n));
                return;
            }
            boolean ok = size > 0 && size <= Library.MAX_ROM && Library.importFile(app, name, new Limited(in, size), size);
            reply(out, ok ? "200 OK" : "415 No", "text/plain", ok ? "ok" : "no");
            if (ok) onGame.run();
        } catch (NumberFormatException e) { Log.w("PixelCouch", e); }
    }
    /** What a paired PC may ask: the list of saves, one of them, or to put one here. */
    private void sync(Map<String, String> head, InputStream in, OutputStream out) throws IOException {
        String name = head.getOrDefault("x-name", ""), what = head.getOrDefault("x-do", "");
        if (what.equals("list")) { reply(out, "200 OK", "application/json", Backup.index(app)); return; }
        File f = Backup.file(app, name);
        if (f == null) { reply(out, "400 Bad Request", "text/plain", "name"); return; }
        if (what.equals("get")) {
            byte[] d = f.exists() ? Library.read(f) : null;
            if (d == null) { reply(out, "404 Not Found", "text/plain", "none"); return; }
            out.write(("HTTP/1.1 200 OK\r\nContent-Type: application/octet-stream\r\nContent-Length: " + d.length + "\r\nConnection: close\r\n\r\n").getBytes(StandardCharsets.US_ASCII));
            out.write(d);
            out.flush();
            return;
        }
        long size = Long.parseLong(head.getOrDefault("content-length", "-1")), time = Long.parseLong(head.getOrDefault("x-time", "0"));
        if (!what.equals("put") || size <= 0 || size > 8 << 20) { reply(out, "400 Bad Request", "text/plain", "put"); return; }
        byte[] d = Library.readAll(new Limited(in, size), 8 << 20);
        boolean ok = d.length == size && Backup.put(app, name, d, time); // never a file cut on the way
        reply(out, ok ? "200 OK" : "415 No", "text/plain", ok ? "ok" : "no");
        if (ok && quiet) onGame.run();
    }
    private static final class Limited extends FilterInputStream {
        long left;
        Limited(InputStream in, long n) { super(in); left = n; }
        @Override public int read() throws IOException { if (left <= 0) return -1; int b = in.read(); if (b >= 0) left--; return b; }
        @Override public int read(byte[] b, int o, int l) throws IOException {
            if (left <= 0) return -1;
            int n = in.read(b, o, (int) Math.min(l, left));
            if (n > 0) left -= n;
            return n;
        }
    }
    private static String line(InputStream in) throws IOException {
        StringBuilder b = new StringBuilder();
        for (int c; (c = in.read()) >= 0 && c != '\n'; ) { if (c != '\r') b.append((char) c); if (b.length() > 4000) throw new IOException("long line"); }
        return b.toString();
    }
    private static void reply(OutputStream o, String status, String type, String body) throws IOException {
        byte[] b = body.getBytes(StandardCharsets.UTF_8);
        o.write(("HTTP/1.1 " + status + "\r\nContent-Type: " + type + "\r\nContent-Length: " + b.length + "\r\nConnection: close\r\n\r\n").getBytes(StandardCharsets.US_ASCII));
        o.write(b);
        o.flush();
    }
    private static String page() {
        return "<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'><title>PixelCouch</title><style>"
            + "body{margin:0;min-height:100vh;display:grid;place-items:center;background:radial-gradient(circle at 80% 0,#6d35e0,#0d0a1a 60%);color:#f3efff;font:17px/1.5 system-ui}"
            + "main{width:min(420px,88vw);display:grid;gap:16px}h1{margin:0;font-size:30px}b{color:#f5c542}input,button{font:inherit;padding:14px 16px;border-radius:14px;border:1px solid #ffffff33;background:#ffffff14;color:inherit;width:100%;box-sizing:border-box}"
            + "#c{font-size:28px;letter-spacing:.3em;text-align:center}button{background:#9b6bff;border:0;font-weight:700}progress{width:100%}</style><main><h1>Pixel<b>Couch</b></h1>"
            + "<div>" + Ui.t("Escribe el código de la pantalla y elige tus juegos.", "Type the code on the screen and choose your games.") + "</div>"
            + "<input id=c inputmode=numeric maxlength=6 placeholder=000000 aria-label=code><input id=f type=file multiple><button id=b>" + Ui.t("Enviar", "Send") + "</button><progress id=p value=0 hidden></progress><hr style='width:100%;border:0;border-top:1px solid #ffffff22'><button id=k style='background:#ffffff1f'>" + Ui.t("Guardar copia de mis partidas", "Download my saves") + "</button><label style='font-size:14px;color:#a8a0cc'>" + Ui.t("Recuperar una copia", "Restore a copy") + "<input id=r type=file accept=.zip></label><div id=m role=status></div></main><script>"
            + "const $=i=>document.getElementById(i);$('b').onclick=async()=>{const fs=[...$('f').files];if(!fs.length)return;$('b').disabled=true;$('p').hidden=false;$('p').max=fs.length;let ok=0,bad=[];"
            + "for(const [i,f] of fs.entries()){$('m').textContent=f.name;try{const r=await fetch('/',{method:'POST',headers:{'X-Code':$('c').value,'X-Name':encodeURIComponent(f.name)},body:f});"
            + "if(r.status==403){$('m').textContent='" + Ui.t("Código incorrecto", "Wrong code") + "';$('b').disabled=false;return}r.ok?ok++:bad.push(f.name)}catch(e){bad.push(f.name)}$('p').value=i+1}"
            + "$('m').textContent=ok+' " + Ui.t("enviados", "sent") + "'+(bad.length?'. " + Ui.t("No se pudo", "Failed") + ": '+bad.join(', '):'');$('b').disabled=false};"
            + "const ask=(d,b)=>fetch('/',{method:'POST',headers:{'X-Code':$('c').value,'X-Do':d},body:b||' '});"
            + "$('k').onclick=async()=>{const r=await ask('backup');if(!r.ok){$('m').textContent='" + Ui.t("Código incorrecto", "Wrong code") + "';return}const a=document.createElement('a');a.href=URL.createObjectURL(await r.blob());a.download='pixelcouch-partidas.zip';a.click();$('m').textContent='OK'};"
            + "$('r').onchange=async()=>{const f=$('r').files[0];if(!f)return;const r=await ask('restore',f);$('m').textContent=r.ok?(await r.text())+' " + Ui.t("archivos recuperados", "files restored") + "':'" + Ui.t("No se pudo", "Failed") + "'}</script>";
    }
}
