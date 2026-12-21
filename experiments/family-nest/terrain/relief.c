// Orthographic height-field rendering for site/terrain.js. No imports, I/O,
// platform libraries or persistent state. Colours are packed with elevation
// in the high byte; zero marks ocean. See identity/README.md for the build.
__attribute__((export_name("draw")))
void draw(const unsigned *land, int cols, int rows, unsigned *out, int w, int h,
          float ox, float oy, float xx, float xy, float yx, float yy, float lift) {
    // Trace each screen column from the foreground to the horizon. Only the
    // portion above the highest visible ridge so far can still be visible.
    for (int x = 0; x < w; ++x) {
        int edge = h;
        float u = ox + x * xx, v = oy + x * xy;
        for (int y = h + (int)(255 * lift); y >= 0 && edge; --y) {
            int i = (int)(u + y * yx), j = (int)(v + y * yy);
            unsigned sample = (unsigned)i < (unsigned)cols && (unsigned)j < (unsigned)rows
                              ? land[j * cols + i] : 0;
            int top = y - (int)((sample >> 24) * lift);
            if (top < 0) top = 0;
            while (edge > top)
                out[--edge * w + x] = sample ? sample | 0xff000000u : 0;
        }
    }
}
