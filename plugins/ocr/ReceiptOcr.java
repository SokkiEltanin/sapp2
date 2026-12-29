package com.sokki.sapp2;

import ai.onnxruntime.OnnxTensor;
import ai.onnxruntime.OrtEnvironment;
import ai.onnxruntime.OrtException;
import ai.onnxruntime.OrtSession;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.FloatBuffer;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.regex.Pattern;

/**
 * Czytanie paragonu ze zdjęcia (2026-12-28). PaddleOCR PP-OCRv6 small (Apache 2.0) na ONNX Runtime, bez internetu.
 * Czysta Java bez klas Androida: ten sam plik da się uruchomić na komputerze i zmierzyć na zdjęciach (scripts/ocr-test).
 * Kroki: znajdź linie tekstu (det) → ustaw zdjęcie pionowo → przeczytaj linie (rec) → rozdziel paragony → złóż wiersze.
 */
public final class ReceiptOcr {
  /** Bok obrazu do szukania linii: większy = więcej pamięci (1600 → ok. 300 MB), mniejszy gubi drobny druk. */
  private static final int DET_SIDE = 1600;
  /** Wysokość linii (w obrazie do szukania), przy której nic nie ginie. Mniejsza = druga próba na wyciętym paragonie. */
  private static final float LINE_OK = 22, LINE_WANT = 30;
  private static final float BIN = 0.3f, BOX_MIN = 0.5f, UNCLIP = 1.6f, TEXT_MIN = 0.5f;
  private static final int REC_H = 48, REC_MIN_W = 320, REC_MAX_W = 2400;
  /**
   * Znaki z polskiego paragonu: CHARS[i] ma w modelu numer CLASSES[i] (0 = pusty). Model zna też chińskie i wstawia je w szum,
   * więc wybieramy tylko z tych. Na stałe, bo getMetadata() gubi w Javie znaki spoza BMP i przesuwa numery; model jest
   * przypięty sumą kontrolną w withReceiptOcr.js. Zmiana modelu = nowa tabela (scripts/ocr-test/README.md).
   */
  private static final String CHARS = "!\"#$%&'()*+,-./:;<=>?@[\\]^_`{|}~0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz°Ó×óĄąĆćĘęŁłŃńŚśŹźŻż–”€ !#%&()+,-./0123456789:;=?@ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz|~ ";
  private static final int[] CLASSES = classes(
      1, 94, 108, 108, 143, 143, 147, 147, 175, 175, 192, 195, 212, 213, 253, 256, 278, 279, 309, 312, 698, 698, 705, 705, 757, 757,
      1749, 1749, 17666, 17745, 18709, 18709);
  private static int[] classes(int... runs) {
    int[] o = new int[CHARS.length()]; int k = 0;
    for (int i = 0; i < runs.length; i += 2) for (int c = runs[i]; c <= runs[i + 1]; c++) o[k++] = c;
    return o;
  }

  public static final class Img {
    public final int w, h;
    public final int[] px;
    public Img(int w, int h, int[] px) { this.w = w; this.h = h; this.px = px; }
  }

  /** Czworokąt tekstu: lewy górny, prawy górny, prawy dolny, lewy dolny (piksele zdjęcia). */
  static final class Box {
    final float[] x = new float[4], y = new float[4];
    String text = "";
    float conf;
    float lx() { return (x[0] + x[3]) / 2; }
    float ly() { return (y[0] + y[3]) / 2; }
    float rx() { return (x[1] + x[2]) / 2; }
    float ry() { return (y[1] + y[2]) / 2; }
    float h() { return (float) Math.hypot(x[3] - x[0], y[3] - y[0]); }
    float w() { return (float) Math.hypot(x[1] - x[0], y[1] - y[0]); }
    float cy() { return (y[0] + y[1] + y[2] + y[3]) / 4; }
    float minX() { return Math.min(Math.min(x[0], x[1]), Math.min(x[2], x[3])); }
    float minY() { return Math.min(Math.min(y[0], y[1]), Math.min(y[2], y[3])); }
    float maxY() { return Math.max(Math.max(y[0], y[1]), Math.max(y[2], y[3])); }
    float maxX() { return Math.max(Math.max(x[0], x[1]), Math.max(x[2], x[3])); }
  }

  private final ByteBuffer detModel, recModel;
  private final int threads;

  public ReceiptOcr(ByteBuffer detModel, ByteBuffer recModel, int threads) {
    this.detModel = detModel; this.recModel = recModel; this.threads = threads;
  }

  /** Teksty paragonów ze zdjęcia, od lewej. Pusta lista = brak czytelnego tekstu. */
  public List<String> read(Img img) throws OrtException {
    OrtEnvironment env = OrtEnvironment.getEnvironment();
    List<Box> boxes;
    try (OrtSession det = env.createSession(detModel, options())) { boxes = detect(env, det, img); }
    if (boxes.isEmpty()) return Collections.emptyList();
    try (OrtSession rec = env.createSession(recModel, options())) {
      Rec r = new Rec(env, rec);
      int turn = findTurn(r, img, boxes);
      if (turn != 0) {
        img = rotate(img, turn);
        try (OrtSession det = env.createSession(detModel, options())) { boxes = detect(env, det, img); }
      }
      boxes = closer(env, img, boxes);
      List<Box> ok = new ArrayList<>();
      for (Box b : boxes) { r.run(img, b); if (b.conf >= TEXT_MIN && !b.text.trim().isEmpty()) ok.add(b); }
      List<String> out = new ArrayList<>();
      for (List<Box> part : split(ok, 0)) { String t = rows(part); if (!t.isEmpty()) out.add(t); }
      return out;
    }
  }

  /** Strona PDF rysowana kawałkami: `part(y, h)` = wiersze obrazu od y do y + h. */
  public interface Page { Img part(int y, int h) throws Exception; }

  /** Cała strona jako jeden tekst. Strona wyższa niż `max` idzie kawałkami, ciętymi w pustym miejscu między wierszami druku. */
  public String readPage(Page page, int h, int max) throws Exception {
    StringBuilder out = new StringBuilder();
    for (int y = 0; y < h; ) {
      int n = Math.min(max, h - y);
      Img im = page.part(y, n);
      if (y + n < h) {
        n = gap(im);
        im = new Img(im.w, n, java.util.Arrays.copyOf(im.px, im.w * n));
      }
      for (String t : read(im)) out.append(out.length() > 0 ? "\n" : "").append(t);
      y += n;
    }
    return out.toString();
  }

  /** Środek najwyższego pustego paska w dolnej ćwiartce; bez pustego miejsca cały obraz. */
  static int gap(Img im) {
    int best = 0, at = im.h;
    for (int y = im.h * 3 / 4, from = -1; y <= im.h; y++) {
      boolean blank = false;
      if (y < im.h) {
        int lo = 255, hi = 0;
        for (int x = 0, i = y * im.w; x < im.w; x++, i++) { int g = (im.px[i] >> 8) & 255; if (g < lo) lo = g; if (g > hi) hi = g; }
        blank = hi - lo < 32;
      }
      if (blank && from < 0) from = y;
      if (!blank && from >= 0) { if (y - from > best) { best = y - from; at = from + best / 2; } from = -1; }
    }
    return Math.max(1, at);
  }

  private OrtSession.SessionOptions options() throws OrtException {
    OrtSession.SessionOptions o = new OrtSession.SessionOptions();
    o.setIntraOpNumThreads(threads);
    o.setInterOpNumThreads(1);
    o.setCPUArenaAllocator(false);          // bez zapasu pamięci: szczyt mniejszy o kilkaset MB
    o.setMemoryPatternOptimization(false);  // każda linia ma inną szerokość, wzorzec i tak się nie powtórzy
    return o;
  }

  private static OnnxTensor tensor(OrtEnvironment env, FloatBuffer f, long... shape) throws OrtException {
    f.rewind();
    return OnnxTensor.createTensor(env, f, shape);
  }
  private static FloatBuffer floats(int n) { return ByteBuffer.allocateDirect(n * 4).order(ByteOrder.nativeOrder()).asFloatBuffer(); }

  // ─── Szukanie linii tekstu ──────────────────────────────────────────────────

  private static float scale(Img img) {
    float k = Math.min(1f, DET_SIDE / (float) Math.max(img.w, img.h));
    return Math.min(img.w, img.h) * k < 736 ? Math.min(736f / Math.min(img.w, img.h), DET_SIDE / (float) Math.max(img.w, img.h)) : k;
  }

  /**
   * Długi paragon sfotografowany w całości (Lidl, 2026-12-28): po zmniejszeniu do DET_SIDE linie są tak niskie, że giną kwoty.
   * Drugi raz szukamy tylko na wycinku z tekstem, w powiększeniu, w kawałkach nie większych niż pierwszy obraz (ta sama pamięć).
   */
  private List<Box> closer(OrtEnvironment env, Img img, List<Box> boxes) throws OrtException {
    if (boxes.size() < 8) return boxes;
    List<Float> hs = new ArrayList<>(), xs = new ArrayList<>(), xe = new ArrayList<>(), ys = new ArrayList<>();
    for (Box b : boxes) { hs.add(b.h()); xs.add(b.minX()); xe.add(b.maxX()); ys.add(b.cy()); }
    float h = median(hs), k = scale(img);
    if (h * k >= LINE_OK) return boxes;
    float m = 3 * h;
    int x0 = (int) clamp(Collections.min(xs) - m, img.w), x1 = (int) clamp(Collections.max(xe) + m, img.w);
    int y0 = (int) clamp(Collections.min(ys) - m, img.h), y1 = (int) clamp(Collections.max(ys) + m, img.h);
    int cw = x1 - x0;
    float want = Math.min(LINE_WANT / h, DET_SIDE / (float) cw);
    if (want < k * 1.2f) return boxes;
    int tile = (int) Math.min(y1 - y0, DET_SIDE / want), lap = (int) (4 * h);
    List<Box> out = new ArrayList<>();
    try (OrtSession det = env.createSession(detModel, options())) {
      for (int y = y0; ; y += tile - lap) {
        boolean last = y + tile >= y1;
        if (last) y = Math.max(y0, y1 - tile);
        for (Box b : detect(env, det, crop(img, x0, y, cw, tile), want)) {
          boolean cut = b.minY() < h * .3f && y > y0 || b.maxY() > tile - h * .3f && !last; // przecięta linia jest cała w sąsiednim kawałku
          for (int i = 0; i < 4; i++) { b.x[i] += x0; b.y[i] += y; }
          if (!cut && !seen(out, b)) out.add(b);
        }
        if (last) break;
      }
    }
    return out.size() >= boxes.size() * .8f ? out : boxes;
  }
  private static boolean seen(List<Box> out, Box b) {
    float bx = (b.minX() + b.maxX()) / 2;
    for (Box q : out) {
      if (Math.abs(q.cy() - b.cy()) > .5f * Math.min(q.h(), b.h())) continue;
      if (bx > q.minX() && bx < q.maxX() || (q.minX() + q.maxX()) / 2 > b.minX() && (q.minX() + q.maxX()) / 2 < b.maxX()) return true;
    }
    return false;
  }
  private static Img crop(Img im, int x, int y, int w, int h) {
    int[] o = new int[w * h];
    for (int j = 0; j < h; j++) System.arraycopy(im.px, (y + j) * im.w + x, o, j * w, w);
    return new Img(w, h, o);
  }

  private static List<Box> detect(OrtEnvironment env, OrtSession det, Img img) throws OrtException { return detect(env, det, img, scale(img)); }

  private static List<Box> detect(OrtEnvironment env, OrtSession det, Img img, float k) throws OrtException {
    int w = Math.max(32, Math.round(img.w * k / 32) * 32), h = Math.max(32, Math.round(img.h * k / 32) * 32);
    float sx = img.w / (float) w, sy = img.h / (float) h;
    FloatBuffer in = floats(3 * w * h);
    int n = w * h;
    float[] c = new float[3];
    for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) {
      sample(img, (x + .5f) * sx - .5f, (y + .5f) * sy - .5f, Math.max(sx, sy), c);
      int i = y * w + x;
      in.put(i, c[0] / 127.5f - 1); in.put(n + i, c[1] / 127.5f - 1); in.put(2 * n + i, c[2] / 127.5f - 1);
    }
    float[] p = new float[n];
    try (OnnxTensor t = tensor(env, in, 1, 3, h, w);
         OrtSession.Result r = det.run(Collections.singletonMap(det.getInputNames().iterator().next(), t))) {
      ((OnnxTensor) r.get(0)).getFloatBuffer().get(p);
    }
    return boxes(p, w, h, sx, sy, img);
  }

  private static List<Box> boxes(float[] p, int w, int h, float sx, float sy, Img img) {
    int n = w * h;
    boolean[] on = new boolean[n];
    for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) if (p[y * w + x] > BIN) { // pogrubienie 2×2, żeby nie rwać słów
      on[y * w + x] = true;
      if (x + 1 < w) on[y * w + x + 1] = true;
      if (y + 1 < h) { on[(y + 1) * w + x] = true; if (x + 1 < w) on[(y + 1) * w + x + 1] = true; }
    }
    List<Box> out = new ArrayList<>();
    int[] stack = new int[n];
    int[] lo = new int[h], hi = new int[h];
    for (int s = 0; s < n; s++) {
      if (!on[s]) continue;
      int top = 0, y0 = h, y1 = -1;
      stack[top++] = s; on[s] = false;
      List<Integer> touched = new ArrayList<>();
      while (top > 0) {
        int q = stack[--top], qx = q % w, qy = q / w;
        if (qy < y0 || qy > y1 || lo[qy] < 0) { if (!touched.contains(qy)) { touched.add(qy); lo[qy] = qx; hi[qy] = qx; } }
        lo[qy] = Math.min(lo[qy], qx); hi[qy] = Math.max(hi[qy], qx);
        y0 = Math.min(y0, qy); y1 = Math.max(y1, qy);
        for (int dy = -1; dy <= 1; dy++) for (int dx = -1; dx <= 1; dx++) {
          int nx = qx + dx, ny = qy + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          int m = ny * w + nx;
          if (on[m]) { on[m] = false; stack[top++] = m; }
        }
      }
      float[][] rect = minRect(lo, hi, y0, y1);
      if (rect == null) continue;
      if (score(p, w, h, rect) < BOX_MIN) continue;
      Box b = unclip(rect, sx, sy, img);
      if (b != null) out.add(b);
    }
    return out;
  }

  /** Najmniejszy prostokąt (dowolnie obrócony) na punktach: rogi w kolejności LG, PG, PD, LD. null = za mały. */
  private static float[][] minRect(int[] lo, int[] hi, int y0, int y1) {
    List<float[]> pts = new ArrayList<>();
    for (int y = y0; y <= y1; y++) { pts.add(new float[]{lo[y], y}); if (hi[y] != lo[y]) pts.add(new float[]{hi[y], y}); }
    List<float[]> hull = hull(pts);
    float best = Float.MAX_VALUE; float[][] rect = null;
    int m = hull.size();
    for (int i = 0; i < m; i++) {
      float[] a = hull.get(i), b = hull.get((i + 1) % m);
      float dx = b[0] - a[0], dy = b[1] - a[1], len = (float) Math.hypot(dx, dy);
      if (len == 0) { if (m > 1) continue; dx = 1; dy = 0; len = 1; }
      dx /= len; dy /= len;
      float u0 = Float.MAX_VALUE, u1 = -Float.MAX_VALUE, v0 = Float.MAX_VALUE, v1 = -Float.MAX_VALUE;
      for (float[] q : hull) {
        float u = q[0] * dx + q[1] * dy, v = -q[0] * dy + q[1] * dx;
        u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
      }
      float area = (u1 - u0) * (v1 - v0);
      if (area < best) {
        best = area;
        rect = new float[][]{pt(u0, v0, dx, dy), pt(u1, v0, dx, dy), pt(u1, v1, dx, dy), pt(u0, v1, dx, dy)};
      }
    }
    if (rect == null) return null;
    if (Math.min(dist(rect[0], rect[1]), dist(rect[1], rect[2])) < 3) return null;
    return order(rect);
  }
  private static float[] pt(float u, float v, float dx, float dy) { return new float[]{u * dx - v * dy, u * dy + v * dx}; }
  private static float dist(float[] a, float[] b) { return (float) Math.hypot(a[0] - b[0], a[1] - b[1]); }

  private static float[][] order(float[][] r) {
    float[][] s = r.clone();
    Arrays.sort(s, (a, b) -> Float.compare(a[0], b[0]));
    float[][] l = {s[0], s[1]}, p = {s[2], s[3]};
    Arrays.sort(l, (a, b) -> Float.compare(a[1], b[1]));
    Arrays.sort(p, (a, b) -> Float.compare(a[1], b[1]));
    return new float[][]{l[0], p[0], p[1], l[1]};
  }

  private static List<float[]> hull(List<float[]> pts) {
    pts.sort((a, b) -> a[0] != b[0] ? Float.compare(a[0], b[0]) : Float.compare(a[1], b[1]));
    if (pts.size() < 3) return pts;
    float[][] h = new float[pts.size() * 2][];
    int k = 0;
    for (float[] q : pts) { while (k >= 2 && cross(h[k - 2], h[k - 1], q) <= 0) k--; h[k++] = q; }
    for (int i = pts.size() - 2, t = k + 1; i >= 0; i--) { float[] q = pts.get(i); while (k >= t && cross(h[k - 2], h[k - 1], q) <= 0) k--; h[k++] = q; }
    return new ArrayList<>(Arrays.asList(h).subList(0, Math.max(1, k - 1)));
  }
  private static float cross(float[] o, float[] a, float[] b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); }

  /** Średnia pewność w prostokącie. */
  private static float score(float[] p, int w, int h, float[][] r) {
    float lenU = Math.max(1, dist(r[0], r[1])), lenV = Math.max(1, dist(r[0], r[3]));
    int nu = Math.max(1, Math.round(lenU)), nv = Math.max(1, Math.round(lenV));
    double sum = 0;
    for (int j = 0; j <= nv; j++) for (int i = 0; i <= nu; i++) {
      float u = i / (float) nu, v = j / (float) nv;
      int x = Math.round(r[0][0] + (r[1][0] - r[0][0]) * u + (r[3][0] - r[0][0]) * v), y = Math.round(r[0][1] + (r[1][1] - r[0][1]) * u + (r[3][1] - r[0][1]) * v);
      sum += p[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))];
    }
    return (float) (sum / ((nu + 1) * (nv + 1)));
  }

  /** Model zaznacza sam środek liter: rozsuń brzegi o pole × 1,6 / obwód i przelicz na piksele zdjęcia. */
  private static Box unclip(float[][] r, float sx, float sy, Img img) {
    float a = dist(r[0], r[1]), b = dist(r[0], r[3]), d = a * b * UNCLIP / (2 * (a + b));
    if (Math.min(a, b) + 2 * d < 5) return null;
    float ux = (r[1][0] - r[0][0]) / a, uy = (r[1][1] - r[0][1]) / a, vx = (r[3][0] - r[0][0]) / b, vy = (r[3][1] - r[0][1]) / b;
    int[] su = {-1, 1, 1, -1}, sv = {-1, -1, 1, 1};
    Box o = new Box();
    for (int i = 0; i < 4; i++) {
      o.x[i] = clamp((r[i][0] + d * (su[i] * ux + sv[i] * vx)) * sx, img.w - 1);
      o.y[i] = clamp((r[i][1] + d * (su[i] * uy + sv[i] * vy)) * sy, img.h - 1);
    }
    return o.w() <= 3 || o.h() <= 3 ? null : o;
  }
  private static float clamp(float v, float max) { return Math.max(0, Math.min(max, v)); }

  // ─── Czytanie linii ─────────────────────────────────────────────────────────

  private static final class Rec {
    final OrtEnvironment env; final OrtSession session; final String input;

    Rec(OrtEnvironment env, OrtSession session) {
      this.env = env; this.session = session; input = session.getInputNames().iterator().next();
    }

    void run(Img img, Box b) throws OrtException {
      float bw = b.w(), bh = Math.max(1, b.h());
      int tw = Math.max(8, Math.min(REC_MAX_W, (int) Math.ceil(REC_H * bw / bh))), w = Math.max(REC_MIN_W, tw), n = w * REC_H;
      FloatBuffer in = floats(3 * n); // reszta szerokości = 0, tak uczono model
      float[] c = new float[3];
      float step = Math.max(bh / REC_H, bw / tw);
      for (int y = 0; y < REC_H; y++) for (int x = 0; x < tw; x++) {
        float u = (x + .5f) / tw, v = (y + .5f) / REC_H;
        float px = (b.x[0] * (1 - u) + b.x[1] * u) * (1 - v) + (b.x[3] * (1 - u) + b.x[2] * u) * v;
        float py = (b.y[0] * (1 - u) + b.y[1] * u) * (1 - v) + (b.y[3] * (1 - u) + b.y[2] * u) * v;
        sample(img, px - .5f, py - .5f, step, c);
        int i = y * w + x;
        in.put(i, c[0] / 127.5f - 1); in.put(n + i, c[1] / 127.5f - 1); in.put(2 * n + i, c[2] / 127.5f - 1);
      }
      try (OnnxTensor t = tensor(env, in, 1, 3, REC_H, w); OrtSession.Result r = session.run(Collections.singletonMap(input, t))) {
        OnnxTensor o = (OnnxTensor) r.get(0);
        long[] sh = o.getInfo().getShape();
        FloatBuffer f = o.getFloatBuffer();
        int steps = (int) sh[1], cls = (int) sh[2], last = 0, cnt = 0;
        double sum = 0;
        StringBuilder sb = new StringBuilder();
        for (int s = 0; s < steps; s++) {
          int best = 0; float bv = f.get(s * cls); // 0 = pusty, i ≥ 1 = CHARS[i - 1]
          for (int a = 0; a < CLASSES.length; a++) { float q = f.get(s * cls + CLASSES[a]); if (q > bv) { bv = q; best = a + 1; } }
          if (best != 0 && best != last) { sb.append(CHARS.charAt(best - 1)); sum += bv; cnt++; }
          last = best;
        }
        b.text = sb.toString().trim();
        b.conf = cnt == 0 ? 0 : (float) (sum / cnt);
      }
    }
  }

  /** Kolor w punkcie (B, G, R — tak uczono model); przy zmniejszaniu średnia z siatki, żeby cienkie litery nie znikały. */
  private static void sample(Img im, float x, float y, float step, float[] out) {
    int n = step <= 1.25f ? 1 : Math.min(4, (int) Math.ceil(step));
    float b = 0, g = 0, r = 0;
    for (int j = 0; j < n; j++) for (int i = 0; i < n; i++) {
      float fx = x + ((i + .5f) / n - .5f) * step, fy = y + ((j + .5f) / n - .5f) * step;
      if (n == 1) { fx = x; fy = y; }
      fx = clamp(fx, im.w - 1); fy = clamp(fy, im.h - 1);
      int x0 = (int) fx, y0 = (int) fy, x1 = Math.min(im.w - 1, x0 + 1), y1 = Math.min(im.h - 1, y0 + 1);
      float ax = fx - x0, ay = fy - y0, w00 = (1 - ax) * (1 - ay), w10 = ax * (1 - ay), w01 = (1 - ax) * ay, w11 = ax * ay;
      int p00 = im.px[y0 * im.w + x0], p10 = im.px[y0 * im.w + x1], p01 = im.px[y1 * im.w + x0], p11 = im.px[y1 * im.w + x1];
      b += (p00 & 255) * w00 + (p10 & 255) * w10 + (p01 & 255) * w01 + (p11 & 255) * w11;
      g += (p00 >> 8 & 255) * w00 + (p10 >> 8 & 255) * w10 + (p01 >> 8 & 255) * w01 + (p11 >> 8 & 255) * w11;
      r += (p00 >> 16 & 255) * w00 + (p10 >> 16 & 255) * w10 + (p01 >> 16 & 255) * w01 + (p11 >> 16 & 255) * w11;
    }
    float k = 1f / (n * n);
    out[0] = b * k; out[1] = g * k; out[2] = r * k;
  }

  // ─── Obrót zdjęcia ──────────────────────────────────────────────────────────

  /** O ile ćwierćobrotów w prawo ustawić zdjęcie, żeby tekst stał. Próba na kilku najdłuższych liniach. */
  private static int findTurn(Rec r, Img img, List<Box> boxes) throws OrtException {
    List<Box> s = new ArrayList<>(boxes);
    s.sort((a, b) -> Float.compare(Math.max(b.w(), b.h()), Math.max(a.w(), a.h())));
    s = s.subList(0, Math.min(12, s.size()));
    int tall = 0;
    for (Box b : s) if (b.h() > b.w() * 1.5f) tall++;
    boolean side = tall * 2 > s.size();
    s = s.subList(0, Math.min(6, s.size()));
    int a = side ? 1 : 0;
    float ca = turnScore(r, img, s, a);
    if (!side && ca > 0.8f) return 0; // zwykły przypadek: jedna próba
    return turnScore(r, img, s, a + 2) > ca + 0.05f ? a + 2 : a;
  }
  private static float turnScore(Rec r, Img img, List<Box> s, int turn) throws OrtException {
    float sum = 0;
    for (Box b : s) {
      Box t = new Box(); // ten sam kawałek zdjęcia czytany od innego rogu
      for (int i = 0; i < 4; i++) { t.x[i] = b.x[(i + 4 - turn) % 4]; t.y[i] = b.y[(i + 4 - turn) % 4]; }
      r.run(img, t);
      sum += t.conf;
    }
    return sum / s.size();
  }
  static Img rotate(Img im, int turn) {
    boolean swap = (turn & 1) == 1;
    int w = swap ? im.h : im.w, h = swap ? im.w : im.h;
    int[] o = new int[im.px.length];
    for (int y = 0; y < im.h; y++) for (int x = 0; x < im.w; x++) {
      int nx = turn == 1 ? im.h - 1 - y : turn == 2 ? im.w - 1 - x : y, ny = turn == 1 ? x : turn == 2 ? im.h - 1 - y : im.w - 1 - x;
      o[ny * w + nx] = im.px[y * im.w + x];
    }
    return new Img(w, h, o);
  }

  // ─── Kilka paragonów na zdjęciu ─────────────────────────────────────────────

  private static final Pattern MARK = Pattern.compile("SUMA|PARAGON|FISKALN|ZAP.ATY|RAZEM|PLN|NIP", Pattern.CASE_INSENSITIVE);
  private static final Pattern PRICE = Pattern.compile("\\d[.,]\\s?\\d{2}(?!\\d)");
  private static final Pattern WORD = Pattern.compile("\\p{L}{4,}");

  /** Pusty, prawie pionowy pas między tekstami. Kolumna cen też jest osobno, więc obie strony muszą wyglądać na paragon. */
  private static List<List<Box>> split(List<Box> b, int depth) {
    if (b.size() >= 16 && depth < 2) {
      float x0 = Float.MAX_VALUE, x1 = 0, yc = 0; List<Float> hs = new ArrayList<>();
      for (Box q : b) { x0 = Math.min(x0, q.minX()); x1 = Math.max(x1, q.maxX()); yc += q.cy() / b.size(); hs.add(q.h()); }
      float best = median(hs) * 0.5f, bx = -1, bs = 0;
      for (int i = 0; i <= 120; i++) for (int j = -8; j <= 8; j++) {
        float x = x0 + (x1 - x0) * (.15f + .7f * i / 120), s = j * .02f, d = Float.MAX_VALUE;
        for (Box q : b) {
          float at = x + s * (q.cy() - yc);
          float g = q.maxX() < at ? at - q.maxX() : q.minX() > at ? q.minX() - at : -1;
          d = Math.min(d, g);
          if (d <= best) break;
        }
        if (d > best) {
          List<Box> l = side(b, x, s, yc, false), r = side(b, x, s, yc, true);
          if (isReceipt(l) && isReceipt(r)) { best = d; bx = x; bs = s; }
        }
      }
      if (bx >= 0) {
        List<List<Box>> out = split(side(b, bx, bs, yc, false), depth + 1);
        out.addAll(split(side(b, bx, bs, yc, true), depth + 1));
        return out;
      }
    }
    List<List<Box>> one = new ArrayList<>();
    one.add(b);
    return one;
  }
  private static List<Box> side(List<Box> b, float x, float s, float yc, boolean right) {
    List<Box> o = new ArrayList<>();
    for (Box q : b) if (((q.minX() + q.maxX()) / 2 > x + s * (q.cy() - yc)) == right) o.add(q);
    return o;
  }
  private static boolean isReceipt(List<Box> b) {
    int mark = 0, price = 0, word = 0;
    for (Box q : b) { if (MARK.matcher(q.text).find()) mark++; if (PRICE.matcher(q.text).find()) price++; if (WORD.matcher(q.text).find()) word++; }
    return b.size() >= 8 && mark >= 2 && price >= 1 && word >= 5;
  }
  private static float median(List<Float> v) { Collections.sort(v); return v.isEmpty() ? 0 : v.get(v.size() / 2); }

  // ─── Wiersze ────────────────────────────────────────────────────────────────

  /** „NAZWA … CENA” z osobnych kawałków w jeden wiersz, też na pochyłym i pogiętym papierze. */
  static String rows(List<Box> in) {
    if (in.isEmpty()) return "";
    List<Float> sl = new ArrayList<>();
    for (Box b : in) if (b.rx() - b.lx() > 3 * b.h()) sl.add((b.ry() - b.ly()) / Math.max(1, b.rx() - b.lx()));
    final float slope = median(sl);
    List<Box> s = new ArrayList<>(in);
    s.sort((a, b) -> Float.compare(a.lx(), b.lx()));
    List<List<Box>> lines = new ArrayList<>();
    for (Box e : s) {
      List<Box> best = null; float bd = .55f;
      for (List<Box> ln : lines) {
        Box p = ln.get(ln.size() - 1);
        if (e.lx() < p.rx() - p.h()) continue;
        float s2 = p.rx() - p.lx() > 5 * p.h() ? (p.ry() - p.ly()) / Math.max(1, p.rx() - p.lx()) : slope;
        float y = p.ry() + (slope * .6f + s2 * .4f) * (e.lx() - p.rx()), d = Math.abs(y - e.ly()) / Math.max(1, Math.min(p.h(), e.h()));
        if (d < bd) { bd = d; best = ln; }
      }
      if (best != null) best.add(e); else { List<Box> n = new ArrayList<>(); n.add(e); lines.add(n); }
    }
    lines.sort((a, b) -> Float.compare(level(a, slope), level(b, slope)));
    StringBuilder o = new StringBuilder();
    for (List<Box> ln : lines) {
      if (o.length() > 0) o.append('\n');
      for (int i = 0; i < ln.size(); i++) { if (i > 0) o.append("  "); o.append(ln.get(i).text); }
    }
    return o.toString();
  }
  private static float level(List<Box> ln, float slope) {
    float s = 0;
    for (Box b : ln) s += b.ly() - slope * b.lx();
    return s / ln.size();
  }
}
