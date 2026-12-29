package com.sokki.sapp2;

import android.app.Activity;
import android.content.ClipData;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.ServiceConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.Message;
import android.os.Messenger;
import android.os.Process;
import android.os.SystemClock;
import android.provider.MediaStore;
import androidx.core.content.FileProvider;
import com.facebook.react.bridge.ActivityEventListener;
import com.facebook.react.bridge.BaseActivityEventListener;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import org.json.JSONArray;

/**
 * Paragon ze zdjęcia (2026-12-28) albo z PDF (2026-12-29): pick("camera" | "gallery" | "pdf") → ścieżka albo null,
 * read(ścieżka) → JSON: lista tekstów, a dla PDF {"pages": [tekst strony, …]}.
 * Zdjęcia leżą w cache/ocr i znikają po odczycie. JS: src/services/receiptPhoto.ts.
 */
public final class ReceiptOcrModule extends ReactContextBaseJavaModule {
  private static final int CAMERA = 47131, GALLERY = 47132, PDF = 47133;
  private static final long LIMIT_MS = 90_000, PDF_LIMIT_MS = 240_000, KEEP_MS = 60 * 60_000;

  private final ReactApplicationContext ctx;
  private Promise picking;

  public ReceiptOcrModule(ReactApplicationContext ctx) {
    super(ctx);
    this.ctx = ctx;
    ActivityEventListener l = new BaseActivityEventListener() {
      @Override public void onActivityResult(Activity a, int code, int result, Intent data) {
        if (code == CAMERA || code == GALLERY || code == PDF) picked(code, result == Activity.RESULT_OK, data);
      }
    };
    ctx.addActivityEventListener(l);
  }

  @Override public String getName() { return "ReceiptOcr"; }

  /** Biblioteka jest tylko dla telefonów 64-bitowych (każdy z ostatnich lat). */
  @ReactMethod(isBlockingSynchronousMethod = true) public boolean available() {
    return Process.is64Bit() && "arm64-v8a".equals(Build.SUPPORTED_ABIS[0]);
  }

  /** Czy ten APK umie PDF (starsze miały tylko zdjęcia). */
  @ReactMethod(isBlockingSynchronousMethod = true) public boolean pdf() { return true; }

  static File dir(Context c) {
    File d = new File(c.getCacheDir(), "ocr");
    d.mkdirs();
    return d;
  }
  private File shot() { return new File(dir(ctx), "camera.jpg"); }

  @ReactMethod public void pick(String from, Promise p) {
    Activity a = ctx.getCurrentActivity();
    if (a == null) { p.reject("no_activity", "Brak okna"); return; }
    if (picking != null) picking.resolve(null);
    picking = p;
    try {
      if ("camera".equals(from)) {
        File f = shot();
        f.delete();
        Uri uri = FileProvider.getUriForFile(ctx, ctx.getPackageName() + ".FileSystemFileProvider", f);
        Intent i = new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, uri);
        i.setClipData(ClipData.newRawUri("", uri)); // uprawnienie do pliku także dla aparatów, które nie czytają EXTRA_OUTPUT
        i.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
        a.startActivityForResult(i, CAMERA);
      } else if ("pdf".equals(from)) {
        a.startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/pdf"), PDF);
      } else {
        Intent i = Build.VERSION.SDK_INT >= 33 ? new Intent(MediaStore.ACTION_PICK_IMAGES)
            : new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE);
        a.startActivityForResult(i.setType("image/*"), GALLERY);
      }
    } catch (Exception e) {
      picking = null;
      p.reject("no_app", "Brak aplikacji aparatu albo galerii", e);
    }
  }

  private void picked(int code, boolean ok, Intent data) {
    Promise p = picking;
    picking = null;
    if (p == null) return; // appka wstała od nowa po aparacie: zdjęcie odda pending()
    if (code == CAMERA) {
      File f = shot(), out = new File(dir(ctx), "photo_" + System.currentTimeMillis() + ".jpg");
      if (ok && f.length() > 0 && f.renameTo(out)) p.resolve(out.getPath()); else { f.delete(); p.resolve(null); }
      return;
    }
    Uri uri = ok && data != null ? data.getData() : null;
    if (uri == null) { p.resolve(null); return; }
    new Thread(() -> {
      try { p.resolve(copy(ctx, uri).getPath()); } catch (Exception e) { p.reject("no_photo", "Nie da się otworzyć zdjęcia", e); }
    }).start();
  }

  /** Kopia pliku z galerii, z Plików albo z „Udostępnij”: dostęp do oryginału znika razem z oknem. */
  static File copy(Context c, Uri uri) throws Exception {
    File out = new File(dir(c), "photo_" + System.currentTimeMillis() + ("application/pdf".equals(c.getContentResolver().getType(uri)) ? ".pdf" : ".jpg"));
    try (InputStream in = c.getContentResolver().openInputStream(uri); OutputStream o = new FileOutputStream(out)) {
      byte[] b = new byte[64 * 1024];
      for (int n; (n = in.read(b)) > 0; ) o.write(b, 0, n);
    }
    if (out.length() == 0) throw new IllegalStateException("puste zdjęcie");
    return out;
  }

  /** Zdjęcie zrobione, gdy Android zamknął appkę pod aparatem. Sprząta też zdjęcia, których nikt nie odczytał. */
  @ReactMethod public void pending(Promise p) {
    long now = System.currentTimeMillis();
    File[] all = dir(ctx).listFiles();
    if (all != null) for (File f : all) if (now - f.lastModified() > KEEP_MS) f.delete();
    File f = shot();
    if (picking != null || f.length() == 0) { p.resolve(null); return; }
    File out = new File(dir(ctx), "photo_" + now + ".jpg");
    p.resolve(f.renameTo(out) ? out.getPath() : null);
  }

  @ReactMethod public void read(String path, Promise p) {
    File f = new File(path);
    if (!dir(ctx).equals(f.getParentFile()) || !f.exists()) { p.reject("no_photo", "Brak zdjęcia"); return; }
    new Reader(f, p).start();
  }

  private final class Reader implements ServiceConnection {
    private final File file; private final Promise promise; private final Handler main = new Handler(Looper.getMainLooper());
    private final long began = SystemClock.elapsedRealtime();
    private boolean done;

    Reader(File file, Promise promise) { this.file = file; this.promise = promise; }

    void start() {
      main.post(() -> {
        main.postDelayed(() -> finish(null, "timeout"), OcrService.isPdf(file) ? PDF_LIMIT_MS : LIMIT_MS);
        if (!ctx.bindService(new Intent(ctx, OcrService.class), this, Context.BIND_AUTO_CREATE)) finish(null, "bind");
      });
    }

    @Override public void onServiceConnected(ComponentName n, IBinder b) {
      Message m = Message.obtain(null, OcrService.READ);
      Bundle d = new Bundle();
      d.putString("path", file.getPath());
      m.setData(d);
      m.replyTo = new Messenger(new Handler(Looper.getMainLooper(), r -> {
        ArrayList<String> t = r.getData().getStringArrayList("texts");
        String json = r.what != OcrService.DONE || t == null ? null : r.getData().getBoolean("pdf") ? "{\"pages\":" + new JSONArray(t) + "}" : new JSONArray(t).toString();
        finish(json, r.getData().getString("error"));
        return true;
      }));
      try { new Messenger(b).send(m); } catch (Exception e) { finish(null, "send"); }
    }

    /** Android ubił proces :ocr. Zaraz po starcie to zwykle poprzedni proces, który właśnie się kończył: system sam podepnie nowy. */
    @Override public void onServiceDisconnected(ComponentName n) { if (SystemClock.elapsedRealtime() - began > 2000) finish(null, "memory"); }

    private void finish(String json, String error) {
      if (done) return;
      done = true;
      main.removeCallbacksAndMessages(null);
      try { ctx.unbindService(this); } catch (Exception ignored) {}
      file.delete();
      if (json != null) promise.resolve(json); else promise.reject("ocr", error == null ? "?" : error);
    }
  }
}
