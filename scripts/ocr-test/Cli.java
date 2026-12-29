package com.sokki.sapp2;
import java.nio.*; import java.nio.channels.*; import java.nio.file.*; import java.util.*; import javax.imageio.*; import java.awt.image.*;
public class Cli {
  static ByteBuffer map(String p) throws Exception { try (FileChannel c = FileChannel.open(Paths.get(p))) { return c.map(FileChannel.MapMode.READ_ONLY, 0, c.size()); } }
  static String js(String s) { StringBuilder b = new StringBuilder("\""); for (char c : s.toCharArray()) { if (c=='"'||c=='\\') b.append('\\').append(c); else if (c=='\n') b.append("\\n"); else b.append(c); } return b.append('"').toString(); }
  public static void main(String[] a) throws Exception {
    ReceiptOcr o = new ReceiptOcr(map(a[0]), map(a[1]), Integer.getInteger("th", 4)); StringBuilder out = new StringBuilder("["); int turn = Integer.getInteger("turn", 0), max = Integer.getInteger("max", 4000); double tot = 0;
    for (int i = 3; i < a.length; i++) {
      BufferedImage im = ImageIO.read(new java.io.File(a[i])); int w = im.getWidth(), h = im.getHeight();
      if (Boolean.getBoolean("page")) { // strona PDF jako obraz (pdftoppm), tą samą drogą co OcrService.readPdf
        BufferedImage p = im; int pw = w; long t = System.nanoTime();
        String s = o.readPage((y, n) -> new ReceiptOcr.Img(pw, n, p.getRGB(0, y, pw, n, null, 0, pw)), h, max); double sec = (System.nanoTime() - t) / 1e9; tot += sec;
        out.append(i > 3 ? "," : "").append("{\"f\":").append(js(a[i])).append(",\"dt\":").append(sec).append(",\"texts\":[").append(js(s)).append("]}"); continue;
      }
      if (Math.max(w, h) > max) { double k = max / (double) Math.max(w, h); int nw = (int) (w * k), nh = (int) (h * k); BufferedImage n = new BufferedImage(nw, nh, BufferedImage.TYPE_INT_RGB); java.awt.Graphics2D g = n.createGraphics(); g.setRenderingHint(java.awt.RenderingHints.KEY_INTERPOLATION, java.awt.RenderingHints.VALUE_INTERPOLATION_BILINEAR); g.drawImage(im, 0, 0, nw, nh, null); im = n; w = nw; h = nh; }
      ReceiptOcr.Img g = new ReceiptOcr.Img(w, h, im.getRGB(0, 0, w, h, null, 0, w)); if (turn != 0) g = ReceiptOcr.rotate(g, turn);
      long t = System.nanoTime(); List<String> r = o.read(g); double sec = (System.nanoTime() - t) / 1e9; tot += sec;
      if (i > 3) out.append(","); out.append("{\"f\":").append(js(a[i])).append(",\"dt\":").append(sec).append(",\"texts\":["); for (int k = 0; k < r.size(); k++) out.append(k > 0 ? "," : "").append(js(r.get(k))); out.append("]}");
    }
    Files.write(Paths.get(a[2]), out.append("]").toString().getBytes("UTF-8")); 
    String hwm = ""; for (String l : Files.readAllLines(Paths.get("/proc/self/status"))) if (l.startsWith("VmHWM")) hwm = l; System.out.printf("%.2f s/zdj, %s%n", tot / (a.length - 3), hwm);
  }
}
