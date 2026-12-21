// Orthographic height-field rendering for site/terrain.js. No imports, I/O,
// platform libraries or persistent state. Colours are packed with elevation
// in the high byte; zero marks ocean. See identity/README.md for the build.
static float blend(unsigned a, unsigned b, unsigned c, unsigned d,
                   float wa, float wb, float wc, float wd, int shift) {
    return ((a >> shift) & 255) * wa + ((b >> shift) & 255) * wb
         + ((c >> shift) & 255) * wc + ((d >> shift) & 255) * wd;
}

__attribute__((export_name("draw")))
void draw(const unsigned *land, int cols, int rows, unsigned *out, int w, int h,
          float ox, float oy, float xx, float xy, float yx, float yy, float lift, int smooth) {
    // Trace each screen column from the foreground to the horizon. Only the
    // portion above the highest visible ridge so far can still be visible.
    for (int x = 0; x < w; ++x) {
        int edge = h;
        float u = ox + x * xx, v = oy + x * xy;
        for (int y = h + (int)(255 * lift); y >= 0 && edge; --y) {
            float px = u + y * yx, py = v + y * yy;
            int i = (int)px, j = (int)py;
            unsigned sample = 0;
            float z = 0;
            if (px >= 0 && py >= 0 && i < cols && j < rows) {
                const unsigned *cell = land + j * cols + i;
                sample = *cell;
                z = sample >> 24;
                // Interpolate between cell centres only when magnified.
                // Exclude water from the colour and elevation averages.
                if (smooth && i + 1 < cols && j + 1 < rows) {
                    unsigned a = sample, b = cell[1], c = cell[cols], d = cell[cols + 1];
                    float fx = px - i, fy = py - j;
                    float wa = a ? (1-fx)*(1-fy) : 0, wb = b ? fx*(1-fy) : 0;
                    float wc = c ? (1-fx)*fy : 0, wd = d ? fx*fy : 0;
                    float sum = wa + wb + wc + wd;
                    if (sum < .5f) {
                        sample = 0;
                        z = 0;
                    } else {
                        wa /= sum; wb /= sum; wc /= sum; wd /= sum;
                        z = blend(a,b,c,d,wa,wb,wc,wd,24);
                        sample = 0xff000000u | (unsigned)blend(a,b,c,d,wa,wb,wc,wd,0)
                               | ((unsigned)blend(a,b,c,d,wa,wb,wc,wd,8) << 8)
                               | ((unsigned)blend(a,b,c,d,wa,wb,wc,wd,16) << 16);
                    }
                }
            }
            int top = y - (int)(z * lift);
            if (top < 0) top = 0;
            while (edge > top)
                out[--edge * w + x] = sample ? sample | 0xff000000u : 0;
        }
    }
}
