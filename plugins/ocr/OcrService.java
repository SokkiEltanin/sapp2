package com.sokki.sapp2;

import android.app.Application;
import android.app.Service;
import android.content.Intent;
import android.content.res.AssetFileDescriptor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.ExifInterface;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.os.Message;
import android.os.Messenger;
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
  private static final int MAX_SIDE = 3200;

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
      List<String> texts = read(m.getData().getString("path"));
      out.what = DONE;
      b.putStringArrayList("texts", new ArrayList<>(texts));
    } catch (Throwable e) { // też OutOfMemoryError i brak biblioteki
      Log.w("ReceiptOcr", "odczyt", e);
      b.putString("error", String.valueOf(e));
    }
    out.setData(b);
    try { m.replyTo.send(out); } catch (Exception ignored) {}
    return true;
  }

  private List<String> read(String path) throws Exception {
    ReceiptOcr ocr = new ReceiptOcr(model("ocr/det.onnx"), model("ocr/rec.onnx"), Math.max(2, Math.min(4, Runtime.getRuntime().availableProcessors() / 2)));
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
