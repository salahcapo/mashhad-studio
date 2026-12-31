package com.mashhad.studio;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.ViewGroup;
import android.view.Window;
import android.webkit.DownloadListener;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

public class MainActivity extends Activity {

    private static final int FILE_CHOOSER_REQ = 4201;
    private WebView webView;
    private ValueCallback<Uri[]> filePathCallback;

    // Intercepts <a download="..." href="blob:..." | "data:..."> inside WebView
    // and streams the file bytes to AndroidBridge.saveBase64(...) so exports save
    // straight to the user's Downloads/MashhadStudio folder.
    private static final String DOWNLOAD_INTERCEPT_JS =
            "(function(){"
            + "if(window.__mashhadBridgeInstalled) return;"
            + "window.__mashhadBridgeInstalled = true;"
            + "function sendBlob(url, filename, mime){"
            + "  fetch(url).then(function(r){return r.blob();}).then(function(b){"
            + "    var fr = new FileReader();"
            + "    fr.onloadend = function(){"
            + "      var res = String(fr.result || '');"
            + "      var idx = res.indexOf(',');"
            + "      var b64 = idx >= 0 ? res.slice(idx + 1) : res;"
            + "      var finalMime = mime || b.type || 'application/octet-stream';"
            + "      if(window.AndroidBridge && window.AndroidBridge.saveBase64){"
            + "        window.AndroidBridge.saveBase64(b64, filename || 'mashhad-export.bin', finalMime);"
            + "      }"
            + "    };"
            + "    fr.readAsDataURL(b);"
            + "  }).catch(function(e){"
            + "    if(window.AndroidBridge) window.AndroidBridge.showToast('تعذر حفظ الملف: ' + e);"
            + "  });"
            + "}"
            + "document.addEventListener('click', function(e){"
            + "  var a = e.target && e.target.closest ? e.target.closest('a[download]') : null;"
            + "  if(!a) return;"
            + "  var href = a.getAttribute('href') || a.href || '';"
            + "  if(href.indexOf('blob:') === 0 || href.indexOf('data:') === 0){"
            + "    e.preventDefault();"
            + "    var name = a.getAttribute('download') || ('mashhad-' + Date.now());"
            + "    sendBlob(href, name, '');"
            + "  }"
            + "}, true);"
            + "var origClick = HTMLAnchorElement.prototype.click;"
            + "HTMLAnchorElement.prototype.click = function(){"
            + "  var href = this.getAttribute('href') || this.href || '';"
            + "  var dl = this.getAttribute('download');"
            + "  if(dl && (href.indexOf('blob:') === 0 || href.indexOf('data:') === 0)){"
            + "    sendBlob(href, dl, '');"
            + "    return;"
            + "  }"
            + "  return origClick.apply(this, arguments);"
            + "};"
            + "})();";

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        Window window = getWindow();
        if (window != null) {
            window.setStatusBarColor(Color.parseColor("#11110f"));
            window.setNavigationBarColor(Color.parseColor("#11110f"));
        }

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#11110f"));
        root.setFitsSystemWindows(true);

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#11110f"));
        webView.setLayoutParams(new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT));

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setAllowFileAccessFromFileURLs(true);
        settings.setAllowUniversalAccessFromFileURLs(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);

        webView.addJavascriptInterface(new AndroidBridge(), "AndroidBridge");

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                view.evaluateJavascript(DOWNLOAD_INTERCEPT_JS, null);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                if (url == null) return false;
                if (url.startsWith("file://") || url.startsWith("data:") || url.startsWith("blob:")) {
                    return false;
                }
                if (url.startsWith("http://") || url.startsWith("https://")) {
                    // Open external docs/links in system browser
                    try {
                        Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                        startActivity(intent);
                        return true;
                    } catch (Exception ignored) {
                        return false;
                    }
                }
                return false;
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                runOnUiThread(() -> {
                    try {
                        request.grant(request.getResources());
                    } catch (Exception ignored) {}
                });
            }

            @Override
            public boolean onShowFileChooser(
                    WebView view,
                    ValueCallback<Uri[]> callback,
                    FileChooserParams params) {
                if (filePathCallback != null) {
                    filePathCallback.onReceiveValue(null);
                }
                filePathCallback = callback;
                try {
                    Intent intent = params.createIntent();
                    startActivityForResult(intent, FILE_CHOOSER_REQ);
                } catch (Exception e) {
                    filePathCallback = null;
                    Toast.makeText(MainActivity.this, "تعذر فتح منتقي الملفات", Toast.LENGTH_SHORT).show();
                    return false;
                }
                return true;
            }
        });

        webView.setDownloadListener(new DownloadListener() {
            @Override
            public void onDownloadStart(String url, String userAgent, String contentDisposition,
                                        String mimeType, long contentLength) {
                if (url != null && (url.startsWith("blob:") || url.startsWith("data:"))) {
                    String safeUrl = url.replace("'", "\\'");
                    webView.evaluateJavascript(
                            "(function(){var a=document.createElement('a');a.href='" + safeUrl
                                    + "';a.download='mashhad-export';document.body.appendChild(a);a.click();a.remove();})();",
                            null);
                } else if (url != null) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
                    } catch (Exception ignored) {}
                }
            }
        });

        root.addView(webView);
        setContentView(root);

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState);
        } else {
            webView.loadUrl("file:///android_asset/www/index.html");
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (webView != null) webView.saveState(outState);
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == FILE_CHOOSER_REQ) {
            if (filePathCallback == null) return;
            Uri[] results = null;
            if (resultCode == RESULT_OK && data != null) {
                if (data.getClipData() != null && data.getClipData().getItemCount() > 0) {
                    int count = data.getClipData().getItemCount();
                    results = new Uri[count];
                    for (int i = 0; i < count; i++) {
                        results[i] = data.getClipData().getItemAt(i).getUri();
                    }
                } else if (data.getData() != null) {
                    results = new Uri[]{data.getData()};
                }
            }
            filePathCallback.onReceiveValue(results);
            filePathCallback = null;
        }
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    public class AndroidBridge {
        @JavascriptInterface
        public void showToast(final String message) {
            runOnUiThread(() ->
                    Toast.makeText(MainActivity.this, message, Toast.LENGTH_LONG).show());
        }

        @JavascriptInterface
        public void saveBase64(final String base64Data, final String rawFilename, final String mimeType) {
            try {
                byte[] bytes = Base64.decode(base64Data, Base64.DEFAULT);
                String filename = (rawFilename == null || rawFilename.trim().isEmpty())
                        ? ("mashhad-" + System.currentTimeMillis() + ".webm")
                        : rawFilename.replaceAll("[\\\\/:*?\"<>|]", "-");
                String safeMime = (mimeType == null || mimeType.trim().isEmpty())
                        ? guessMime(filename)
                        : mimeType;

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.Downloads.DISPLAY_NAME, filename);
                    values.put(MediaStore.Downloads.MIME_TYPE, safeMime);
                    values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/MashhadStudio");
                    ContentResolver resolver = getContentResolver();
                    Uri uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                    if (uri == null) throw new IllegalStateException("MediaStore insert failed");
                    try (OutputStream out = resolver.openOutputStream(uri)) {
                        if (out == null) throw new IllegalStateException("Cannot open output stream");
                        out.write(bytes);
                        out.flush();
                    }
                } else {
                    File dir = new File(
                            Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS),
                            "MashhadStudio");
                    if (!dir.exists()) dir.mkdirs();
                    File outFile = new File(dir, filename);
                    try (FileOutputStream fos = new FileOutputStream(outFile)) {
                        fos.write(bytes);
                        fos.flush();
                    }
                }

                showToast("تم الحفظ في التنزيلات/MashhadStudio: " + filename);
            } catch (Exception e) {
                showToast("تعذر حفظ الملف: " + e.getMessage());
            }
        }

        private String guessMime(String name) {
            String lower = name.toLowerCase();
            if (lower.endsWith(".mp4")) return "video/mp4";
            if (lower.endsWith(".webm")) return "video/webm";
            if (lower.endsWith(".png")) return "image/png";
            if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
            if (lower.endsWith(".json")) return "application/json";
            return "application/octet-stream";
        }
    }
}
