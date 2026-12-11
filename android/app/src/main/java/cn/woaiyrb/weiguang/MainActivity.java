package cn.woaiyrb.weiguang;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.JsResult;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import org.json.JSONObject;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public final class MainActivity extends Activity {
    private static final String ORIGIN = "https://appassets.androidplatform.net";
    private static final String START = ORIGIN + "/assets/examples/index.html#shooting";
    private static final int SAVE_TEXT = 41;
    private WebView web;
    private String pendingExport;
    private boolean printing = false;
    private final ExecutorService writer = Executors.newSingleThreadExecutor();

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(247, 244, 236));
        web.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
        web.setFitsSystemWindows(true);
        web.setOnApplyWindowInsetsListener((view, insets) -> {
            view.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(), insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            return insets.consumeSystemWindowInsets();
        });
        setContentView(web);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setBlockNetworkLoads(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        settings.setBuiltInZoomControls(true);
        settings.setDisplayZoomControls(false);
        WebView.setWebContentsDebuggingEnabled(false);
        web.addJavascriptInterface(new OfflineBridge(), "AndroidOffline");
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (!isLocal(uri) || !"GET".equals(request.getMethod())) return denied();
                String asset = uri.getPath().substring("/assets/".length());
                if (asset.contains("..") || asset.contains("\\")) return denied();
                try {
                    String type = asset.endsWith(".js") ? "text/javascript" : asset.endsWith(".css") ? "text/css" : asset.endsWith(".webp") ? "image/webp" : "text/html";
                    WebResourceResponse response = new WebResourceResponse(type, "UTF-8", getAssets().open("web/" + asset));
                    response.setResponseHeaders(Map.of("Cache-Control", "no-cache", "Content-Security-Policy", "default-src 'self'; img-src 'self' data:; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'none'; object-src 'none'; base-uri 'none'; frame-src 'none'"));
                    return response;
                } catch (IOException ignored) { return denied(); }
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (isLocal(request.getUrl())) return false;
                Toast.makeText(MainActivity.this, "离线版仅打开应用内内容", Toast.LENGTH_SHORT).show();
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onJsConfirm(WebView view, String url, String message, JsResult result) {
                new AlertDialog.Builder(MainActivity.this).setMessage(message)
                    .setPositiveButton("继续", (dialog, which) -> result.confirm())
                    .setNegativeButton("取消", (dialog, which) -> result.cancel())
                    .setOnCancelListener(dialog -> result.cancel()).show();
                return true;
            }
            @Override public boolean onJsAlert(WebView view, String url, String message, JsResult result) {
                new AlertDialog.Builder(MainActivity.this).setMessage(message)
                    .setPositiveButton("知道了", (dialog, which) -> result.confirm()).setCancelable(false).show();
                return true;
            }
        });
        web.loadUrl(START);
    }

    private boolean isLocal(Uri uri) {
        return "https".equals(uri.getScheme()) && "appassets.androidplatform.net".equals(uri.getHost()) && uri.getPort() == -1 && uri.getPath() != null && uri.getPath().startsWith("/assets/");
    }
    private WebResourceResponse denied() {
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", Map.of(), new ByteArrayInputStream(new byte[0]));
    }
    private boolean trustedPage() { return web != null && web.getUrl() != null && isLocal(Uri.parse(web.getUrl())); }
    private void notifyExport(String message) {
        if (!isFinishing() && web != null) web.evaluateJavascript("window.dispatchEvent(new CustomEvent('weiguang:export',{detail:" + JSONObject.quote(message) + "}));", null);
    }
    private void resetPrint() {
        printing = false;
        if (web != null) web.evaluateJavascript("window.dispatchEvent(new Event('afterprint'));", null);
    }
    private final class OfflineBridge {
        @JavascriptInterface public boolean isOffline() { return true; }
        @JavascriptInterface public void exportText(String name, String content) {
            if (content == null || content.length() > 300000) return;
            runOnUiThread(() -> {
                if (!trustedPage()) return;
                if (pendingExport != null) { notifyExport("已有文件等待保存，请先完成或取消。"); return; }
                pendingExport = content;
                String safeName = name == null ? "微光-现场清单.txt" : name.replaceAll("[\\\\/:*?\"<>|]", "_");
                Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("text/plain");
                intent.putExtra(Intent.EXTRA_TITLE, safeName);
                try { startActivityForResult(intent, SAVE_TEXT); }
                catch (RuntimeException failure) { pendingExport = null; notifyExport("无法打开文件保存器，请检查系统文件应用。"); }
            });
        }
        @JavascriptInterface public void printGuide() {
            runOnUiThread(() -> {
                if (!trustedPage() || printing) return;
                printing = true;
                PrintManager manager = (PrintManager) getSystemService(PRINT_SERVICE);
                try {
                    PrintDocumentAdapter delegate = web.createPrintDocumentAdapter("微光现场拍摄清单");
                    manager.print("微光现场拍摄清单", new PrintDocumentAdapter() {
                        @Override public void onStart() { delegate.onStart(); }
                        @Override public void onLayout(PrintAttributes oldAttr, PrintAttributes newAttr, android.os.CancellationSignal signal, LayoutResultCallback callback, Bundle extras) { delegate.onLayout(oldAttr, newAttr, signal, callback, extras); }
                        @Override public void onWrite(android.print.PageRange[] pages, android.os.ParcelFileDescriptor destination, android.os.CancellationSignal signal, WriteResultCallback callback) { delegate.onWrite(pages, destination, signal, callback); }
                        @Override public void onFinish() { delegate.onFinish(); resetPrint(); }
                    }, new PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).build());
                } catch (RuntimeException failure) { resetPrint(); notifyExport("打印不可用，请改为导出文本清单。"); }
            });
        }
    }
    @Override protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != SAVE_TEXT) return;
        String content = pendingExport;
        pendingExport = null;
        if (resultCode != RESULT_OK || data == null || data.getData() == null || content == null) { notifyExport("已取消导出，清单仍保留在应用中。"); return; }
        Uri uri = data.getData();
        writer.execute(() -> {
            try (OutputStream output = getContentResolver().openOutputStream(uri, "wt")) {
                if (output == null) throw new IOException("No output");
                output.write(content.getBytes(StandardCharsets.UTF_8));
                runOnUiThread(() -> notifyExport("清单已保存到你选择的位置。"));
            } catch (IOException | SecurityException failure) { runOnUiThread(() -> notifyExport("文件保存失败，清单仍保留，请换个位置重试。")); }
        });
    }
    @Override protected void onPause() {
        if (web != null) web.evaluateJavascript("window.dispatchEvent(new Event('weiguang:save'));", null);
        super.onPause();
    }
    @Override public void onBackPressed() {
        if (web.canGoBack()) { web.goBack(); return; }
        new AlertDialog.Builder(this).setMessage("退出微光拍摄助手？当前输入会保存到本机。")
            .setPositiveButton("保存并退出", (dialog, which) -> web.evaluateJavascript("window.dispatchEvent(new Event('weiguang:save'));", value -> finish()))
            .setNegativeButton("继续使用", null).show();
    }
    @Override protected void onDestroy() {
        writer.shutdown();
        if (web != null) { web.removeJavascriptInterface("AndroidOffline"); web.destroy(); web = null; }
        super.onDestroy();
    }
}
