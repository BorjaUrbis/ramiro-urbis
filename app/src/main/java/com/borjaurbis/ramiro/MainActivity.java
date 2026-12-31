package com.borjaurbis.ramiro;

import android.Manifest;
import android.app.Activity;
import android.content.*;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.*;
import android.webkit.*;
import android.widget.Toast;
import java.io.*;
import java.util.*;

public class MainActivity extends Activity {
  static final String HOST = "appassets.androidplatform.net";
  WebView web; PermissionRequest pending; ValueCallback<Uri[]> files; boolean stopped;

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    try { WindowManager.LayoutParams p = getWindow().getAttributes();
      p.getClass().getField("layoutInDisplayCutoutMode").setInt(p, 1); getWindow().setAttributes(p);
    } catch (Exception e) { }
    web = new WebView(this);
    web.setBackgroundColor(Color.BLACK);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setMediaPlaybackRequiresUserGesture(false);
    s.setAllowFileAccess(false); s.setTextZoom(100);
    web.addJavascriptInterface(new Bridge(), "Android");
    web.setWebViewClient(new WebViewClient() {
      @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
        Uri u = r.getUrl(); String sc = u.getScheme();
        if ("blob".equals(sc) || "data".equals(sc)) return null;
        if (HOST.equals(u.getHost())) try {
          String p = u.getPath().substring(1); if (p.isEmpty()) p = "index.html";
          Map<String, String> h = new HashMap<String, String>(); h.put("Cache-Control", "no-cache");
          return new WebResourceResponse(mime(p), p.endsWith("html") || p.endsWith("js") ? "utf-8" : null, 200, "OK", h, getAssets().open(p));
        } catch (IOException e) { }
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", new HashMap<String, String>(), new ByteArrayInputStream(new byte[0]));
      }
      @Override public boolean shouldOverrideUrlLoading(WebView v, String url) { return !HOST.equals(Uri.parse(url).getHost()); }
    });
    web.setWebChromeClient(new WebChromeClient() {
      @Override public void onPermissionRequest(final PermissionRequest r) {
        if (!HOST.equals(r.getOrigin().getHost())) { r.deny(); return; }
        boolean cam = Arrays.asList(r.getResources()).contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE);
        if (has(cam ? Manifest.permission.CAMERA : Manifest.permission.RECORD_AUDIO)) { r.grant(r.getResources()); return; }
        pending = r;
        requestPermissions(cam ? new String[]{Manifest.permission.CAMERA, Manifest.permission.RECORD_AUDIO} : new String[]{Manifest.permission.RECORD_AUDIO}, 1);
      }
      @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
        if (files != null) files.onReceiveValue(null);
        files = cb;
        Intent i = new Intent(Intent.ACTION_GET_CONTENT); i.addCategory(Intent.CATEGORY_OPENABLE); i.setType("image/*");
        try { startActivityForResult(i, 2); } catch (ActivityNotFoundException e) { files = null; return false; }
        return true;
      }
    });
    setContentView(web);
    web.loadUrl("https://" + HOST + "/index.html");
  }

  static String mime(String p) {
    if (p.endsWith(".html")) return "text/html";
    if (p.endsWith(".js")) return "text/javascript";
    if (p.endsWith(".wasm")) return "application/wasm";
    if (p.endsWith(".png")) return "image/png";
    return "application/octet-stream";
  }
  boolean has(String p) { return checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED; }

  @Override public void onRequestPermissionsResult(int c, String[] n, int[] g) {
    PermissionRequest r = pending; pending = null; if (r == null) return;
    boolean cam = Arrays.asList(r.getResources()).contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE);
    if (has(cam ? Manifest.permission.CAMERA : Manifest.permission.RECORD_AUDIO)) r.grant(r.getResources()); else r.deny();
  }
  @Override protected void onActivityResult(int c, int res, Intent d) {
    if (c == 2 && files != null) { files.onReceiveValue(res == RESULT_OK && d != null && d.getData() != null ? new Uri[]{d.getData()} : null); files = null; }
  }
  @Override protected void onStop() { super.onStop(); stopped = true; web.evaluateJavascript("pauseCam()", null); }
  @Override protected void onStart() { super.onStart(); if (stopped) { stopped = false; web.evaluateJavascript("resumeCam()", null); } }
  @Override protected void onDestroy() { web.destroy(); super.onDestroy(); }
  @Override public void onWindowFocusChanged(boolean f) {
    super.onWindowFocusChanged(f);
    if (f) getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
      | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
  }
  @Override public void onBackPressed() {
    web.evaluateJavascript("goBack()", new ValueCallback<String>() { public void onReceiveValue(String v) { if (!"true".equals(v)) finish(); } });
  }

  class Bridge { // guarda la foto o el vídeo en la galería y abre el menú de compartir
    Uri uri; OutputStream os; String type;
    void drop() { try { if (os != null) os.close(); } catch (IOException e) { } os = null; if (uri != null) getContentResolver().delete(uri, null, null); uri = null; }
    @JavascriptInterface public boolean begin(String name, String mime) {
      try {
        boolean v = mime.startsWith("video"); type = mime; ContentValues c = new ContentValues();
        c.put("_display_name", name); c.put("mime_type", mime); c.put("relative_path", (v ? "Movies" : "Pictures") + "/Ramiro"); c.put("is_pending", 1);
        uri = getContentResolver().insert(v ? MediaStore.Video.Media.EXTERNAL_CONTENT_URI : MediaStore.Images.Media.EXTERNAL_CONTENT_URI, c);
        os = getContentResolver().openOutputStream(uri); return os != null;
      } catch (Exception e) { drop(); return false; }
    }
    @JavascriptInterface public boolean chunk(String b64) {
      try { os.write(Base64.decode(b64, Base64.DEFAULT)); return true; } catch (Exception e) { drop(); return false; }
    }
    @JavascriptInterface public void end() {
      try {
        os.close(); os = null; ContentValues c = new ContentValues(); c.put("is_pending", 0); getContentResolver().update(uri, c, null, null);
        final Intent i = new Intent(Intent.ACTION_SEND); i.setType(type); i.putExtra(Intent.EXTRA_STREAM, uri);
        i.setClipData(ClipData.newRawUri("", uri)); i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION); uri = null;
        runOnUiThread(new Runnable() { public void run() {
          Toast.makeText(MainActivity.this, "Guardado en la galería", Toast.LENGTH_SHORT).show(); startActivity(Intent.createChooser(i, "Compartir")); } });
      } catch (Exception e) { drop(); }
    }
  }
}
