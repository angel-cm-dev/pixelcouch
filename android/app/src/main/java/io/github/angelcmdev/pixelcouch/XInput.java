package io.github.angelcmdev.pixelcouch;

/** Reads the reports of Xbox 360 style controllers. No Android here, so it can be tested on its own. */
final class XInput {
    private XInput() {}
    static final int UP = 1, DOWN = 2, LEFT = 4, RIGHT = 8, START = 0x10, SELECT = 0x20, L3 = 0x40, R3 = 0x80,
        LB = 0x100, RB = 0x200, GUIDE = 0x400, A = 0x1000, B = 0x2000, X = 0x4000, Y = 0x8000, LT = 0x10000, RT = 0x20000;

    /** What is pressed, or -1 when the report is about something else. The wireless receiver adds four bytes in front. */
    static int decode(byte[] d, int n, boolean wireless) {
        int o = 0;
        if (wireless) {
            if (n < 14 || (d[1] & 1) == 0) return -1;
            o = 4;
        }
        if (n < o + 14 || d[o] != 0) return -1;
        if (!wireless && (d[1] & 255) < 14) return -1;
        int m = d[o + 2] & 255 | (d[o + 3] & 255) << 8;
        m &= ~0x800;
        if ((d[o + 4] & 255) > 100) m |= LT;
        if ((d[o + 5] & 255) > 100) m |= RT;
        float x = (short) (d[o + 6] & 255 | d[o + 7] << 8) / 32768f, y = (short) (d[o + 8] & 255 | d[o + 9] << 8) / 32768f;
        if (x * x + y * y > .2f) { // eight directions with equal room for diagonals
            float ax = Math.abs(x), ay = Math.abs(y);
            if (ax > ay * .41f) m |= x < 0 ? LEFT : RIGHT;
            if (ay > ax * .41f) m |= y < 0 ? DOWN : UP;
        }
        if ((m & 12) == 12) m &= ~12;
        if ((m & 3) == 3) m &= ~3;
        return m;
    }
}
