package in.photokhata.app;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import org.json.JSONObject;

/** ऐप का Android खोल: स्क्रीनें assets/ में हैं; यहाँ सेव, UPI, कॉल, शेयर और बैकअप है। */
public class MainActivity extends Activity {
    private static final int REQ_UPI = 1, REQ_EXPORT = 2, REQ_IMPORT = 3;
    /** Google का इसी काम के लिए सुरक्षित रखा पता: फ़ाइलें APK से आती हैं, इंटरनेट से नहीं। */
    private static final String HOST = "https://appassets.androidplatform.net/";
    private WebView web;
    private SharedPreferences prefs;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        prefs = getSharedPreferences("khata", Context.MODE_PRIVATE);
        web = new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setTextZoom(100);
        web.addJavascriptInterface(new Bridge(), "Android");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, String url) {
                return true; // ऐप के पन्ने के अलावा कुछ नहीं खुलेगा
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, String url) {
                if (!url.startsWith(HOST)) return null;
                String f = Uri.parse(url).getPath().substring(1);
                String type = f.endsWith(".html") ? "text/html" : f.endsWith(".js") ? "text/javascript"
                        : f.endsWith(".css") ? "text/css" : f.endsWith(".woff2") ? "font/woff2" : "text/plain";
                try {
                    return new WebResourceResponse(type, "UTF-8", getAssets().open(f));
                } catch (java.io.IOException e) {
                    return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", null, new ByteArrayInputStream(new byte[0]));
                }
            }
        });
        setContentView(web);
        web.loadUrl(HOST + "index.html");
    }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("window.appBack && window.appBack()", new android.webkit.ValueCallback<String>() {
            @Override
            public void onReceiveValue(String handled) {
                if (!"true".equals(handled)) moveTaskToBack(true);
            }
        });
    }

    private void js(String call) {
        web.evaluateJavascript(call, null);
    }

    private boolean open(Intent i, int req) {
        try {
            if (req > 0) startActivityForResult(i, req); else startActivity(i);
            return true;
        } catch (ActivityNotFoundException e) {
            return false;
        }
    }

    @Override
    protected void onActivityResult(int req, int result, Intent data) {
        super.onActivityResult(req, result, data);
        if (req == REQ_UPI) {
            String r = data == null ? null : data.getStringExtra("response");
            // पहले सेव, फिर सूचना: ऐप बीच में बंद हुआ हो तो भी जवाब नहीं खोएगा
            prefs.edit().putString("upi", r == null ? "" : r).commit();
            js("window.onUpiReturn && window.onUpiReturn()");
            return;
        }
        if (result != RESULT_OK || data == null || data.getData() == null) return;
        Uri uri = data.getData();
        try {
            if (req == REQ_EXPORT) {
                OutputStream o = getContentResolver().openOutputStream(uri, "wt");
                try { o.write(prefs.getString("export", "{}").getBytes("UTF-8")); } finally { o.close(); }
                js("window.onExported && window.onExported(true)");
            } else if (req == REQ_IMPORT) {
                InputStream in = getContentResolver().openInputStream(uri);
                ByteArrayOutputStream b = new ByteArrayOutputStream();
                try {
                    byte[] buf = new byte[8192];
                    int n;
                    while ((n = in.read(buf)) > 0) {
                        b.write(buf, 0, n);
                        if (b.size() > 20000000) throw new java.io.IOException("too big");
                    }
                } finally { in.close(); }
                js("window.onImported && window.onImported(" + JSONObject.quote(b.toString("UTF-8")) + ")");
            }
        } catch (Exception e) {
            js("window.onExported && window.onExported(false)");
        }
    }

    private class Bridge {
        @JavascriptInterface
        public String load() { return prefs.getString("data", ""); }

        @JavascriptInterface
        public boolean save(String json) { return prefs.edit().putString("data", json).commit(); }

        /** UPI ऐप का जवाब; null = अभी कोई जवाब नहीं आया। */
        @JavascriptInterface
        public String upiResult() { return prefs.getString("upi", null); }

        @JavascriptInterface
        public void clearUpi() { prefs.edit().remove("upi").commit(); }

        @JavascriptInterface
        public boolean pay(String url) {
            if (!url.startsWith("upi://pay?")) return false;
            clearUpi();
            return open(new Intent(Intent.ACTION_VIEW, Uri.parse(url)), REQ_UPI);
        }

        @JavascriptInterface
        public boolean dial(String phone) {
            return open(new Intent(Intent.ACTION_DIAL, Uri.fromParts("tel", phone, null)), 0);
        }

        @JavascriptInterface
        public boolean whatsapp(String phone, String text) {
            return open(new Intent(Intent.ACTION_VIEW, Uri.parse("https://wa.me/" + Uri.encode(phone)
                    + "?text=" + Uri.encode(text))), 0);
        }

        @JavascriptInterface
        public boolean export(String name, String text) {
            prefs.edit().putString("export", text).commit();
            Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("application/json").putExtra(Intent.EXTRA_TITLE, name);
            return open(i, REQ_EXPORT);
        }

        @JavascriptInterface
        public boolean importFile() {
            return open(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("*/*"), REQ_IMPORT);
        }
    }
}
