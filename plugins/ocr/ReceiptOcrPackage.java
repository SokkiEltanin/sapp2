package com.sokki.sapp2;

import com.facebook.react.ReactPackage;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.uimanager.ViewManager;
import java.util.Collections;
import java.util.List;

public final class ReceiptOcrPackage implements ReactPackage {
  @Override public List<NativeModule> createNativeModules(ReactApplicationContext c) { return Collections.singletonList(new ReceiptOcrModule(c)); }
  @Override public List<ViewManager> createViewManagers(ReactApplicationContext c) { return Collections.emptyList(); }
}
