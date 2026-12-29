package com.sokki.sapp2;

import android.app.Application;
import android.app.Service;
import android.content.Intent;
import android.content.res.AssetFileDescriptor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.graphics.Matrix;
import android.graphics.pdf.PdfRenderer;
import android.media.ExifInterface;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.os.Message;
import android.os.Messenger;
import android.os.ParcelFileDescriptor;
import android.os.Process;
import android.util.Log;
import java.io.BufferedReader;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileReader;
import java.nio.ByteBuffer;
import java.nio.channels.FileChannel;
import java.util.ArrayList;
import java.util.List;

/**
 * Czytanie zdjęcia paragonu w osobnym procesie (:ocr). Model bierze na chwilę kilkaset MB: gdy zabraknie pamięci, Android
 * ubija ten proces, a appka dostaje tylko „nie udało się”. Po odczycie proces kończy się i oddaje całą pamięć.
 */
public final class OcrService extends Service {
  static final int READ = 1, DONE = 2, FAIL = 3;
  private static final int MAX_SIDE = 3200, MAX_PAGES = 12;

  private HandlerThread thread;
  private Messenger messenger;

  /** MainApplication: w procesie :ocr nie uruchamiaj React Native. */
  public static boolean inOcrProcess() {
    String name = null;
    if (Build.VERSION.SDK_INT >= 28) name = Application.getProcessName();
    else try (BufferedReader r = new BufferedReader(new FileReader("/proc/self/cmdline"))) { name = r.readLine(); } catch (Exception ignored) {}
    return name != null && name.trim().endsWith(":ocr");
  }

  @Override public void onCreate() {
    super.onCreate();
    thread = new HandlerThread("ocr");
    thread.start();
    messenger = new Messenger(new Handler(thread.getLooper(), this::handle));
  }

  @Override public IBinder onBind(Intent intent) { return messenger.getBinder(); }

  @Override public void onDestroy() {
    super.onDestroy();
    Process.killProcess(Process.myPid());
  }

  private boolean handle(Message m) {
    if (m.what != READ || m.replyTo == null) return false;
    Message out = Message.obtain(null, FAIL);
    Bundle b = new Bundle();
    try {
      String path = m.getData().getString("path");
      boolean pdf = isPdf(new File(path));
      List<String> texts = pdf ? readPdf(path) : read(path);
      out.what = DONE;
      b.putBoolean("pdf", pdf);
      b.putStringArrayList("texts", new ArrayList<>(texts));
    } catch (Throwable e) { // też OutOfMemoryError i brak biblioteki
      Log.w("ReceiptOcr", "odczyt", e);
      b.putString("error", String.valueOf(e));
    }
    out.setData(b);
    try { m.replyTo.send(out); } catch (Exception ignored) {}
    return true;
  }

  /** Po zawartości, nie po nazwie: „Udostępnij” bywa z typem pliku, który się nie zgadza. */
  static boolean isPdf(File f) {
    try (FileInputStream in = new FileInputStream(f)) {
      byte[] b = new byte[1024];
      int n = in.read(b);
      return n > 4 && new String(b, 0, n, "ISO-8859-1").contains("%PDF-");
    } catch (Exception e) { return false; }
  }

  private ReceiptOcr ocr() throws Exception {
    return new ReceiptOcr(model("ocr/det.onnx"), model("ocr/rec.onnx"), Math.max(2, Math.min(4, Runtime.getRuntime().availableProcessors() / 2)));
  }

  /** E-paragon w PDF: tekst każdej strony osobno. Wiele e-paragonów to same obrazy, dlatego strony czyta model, a nie tekst z pliku. */
  private List<String> readPdf(String path) throws Exception {
    ReceiptOcr ocr = ocr();
    List<String> out = new ArrayList<>();
    try (ParcelFileDescriptor fd = ParcelFileDescriptor.open(new File(path), ParcelFileDescriptor.MODE_READ_ONLY); PdfRenderer pdf = new PdfRenderer(fd)) {
      for (int i = 0; i < Math.min(MAX_PAGES, pdf.getPageCount()); i++) {
        try (PdfRenderer.Page page = pdf.openPage(i)) {
          int w = page.getWidth() <= 420 ? 1080 : 1600; // wąski e-paragon albo kartka A4
          float k = w / (float) page.getWidth();
          out.add(ocr.readPage((y, h) -> {
            Bitmap b = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
            b.eraseColor(Color.WHITE); // tło strony jest przezroczyste
            Matrix m = new Matrix();
            m.setScale(k, k);
            m.postTranslate(0, -y);
            page.render(b, null, m, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY);
            int[] px = new int[w * h];
            b.getPixels(px, 0, w, 0, 0, w, h);
            b.recycle();
            return new ReceiptOcr.Img(w, h, px);
          }, Math.max(1, Math.round(page.getHeight() * k)), MAX_SIDE));
        }
      }
    }
    return out;
  }

  private List<String> read(String path) throws Exception {
    ReceiptOcr ocr = ocr();
    try { return ocr.read(load(path, MAX_SIDE)); }
    catch (OutOfMemoryError e) { return ocr.read(load(path, MAX_SIDE / 2)); }
  }

  /** Model prosto z APK (noCompress), bez kopii na dysku. */
  private ByteBuffer model(String asset) throws Exception {
    try (AssetFileDescriptor f = getAssets().openFd(asset); FileInputStream in = new FileInputStream(f.getFileDescriptor())) {
      return in.getChannel().map(FileChannel.MapMode.READ_ONLY, f.getStartOffset(), f.getLength());
    }
  }

  private static ReceiptOcr.Img load(String path, int max) throws Exception {
    BitmapFactory.Options o = new BitmapFactory.Options();
    o.inJustDecodeBounds = true;
    BitmapFactory.decodeFile(path, o);
    int side = Math.max(o.outWidth, o.outHeight);
    if (side <= 0) throw new IllegalArgumentException("to nie jest zdjęcie");
    o.inJustDecodeBounds = false;
    o.inPreferredConfig = Bitmap.Config.ARGB_8888;
    o.inSampleSize = 1;
    while (side / (o.inSampleSize * 2) >= max) o.inSampleSize *= 2;
    Bitmap b = BitmapFactory.decodeFile(path, o);
    if (b == null) throw new IllegalArgumentException("nie da się otworzyć zdjęcia");
    side = Math.max(b.getWidth(), b.getHeight());
    if (side > max) {
      Bitmap s = Bitmap.createScaledBitmap(b, Math.max(1, Math.round(b.getWidth() * (float) max / side)), Math.max(1, Math.round(b.getHeight() * (float) max / side)), true);
      if (s != b) b.recycle();
      b = s;
    }
    int w = b.getWidth(), h = b.getHeight();
    int[] px = new int[w * h];
    b.getPixels(px, 0, w, 0, 0, w, h);
    b.recycle();
    ReceiptOcr.Img img = new ReceiptOcr.Img(w, h, px);
    int turn = turn(path);
    return turn == 0 ? img : ReceiptOcr.rotate(img, turn);
  }

  /** Telefon zapisuje zdjęcie „na boku” i obrót w EXIF. */
  private static int turn(String path) {
    try {
      switch (new ExifInterface(new File(path).getPath()).getAttributeInt(ExifInterface.TAG_ORIENTATION, 1)) {
        case ExifInterface.ORIENTATION_ROTATE_90: return 1;
        case ExifInterface.ORIENTATION_ROTATE_180: return 2;
        case ExifInterface.ORIENTATION_ROTATE_270: return 3;
        default: return 0;
      }
    } catch (Exception e) { return 0; }
  }
}
