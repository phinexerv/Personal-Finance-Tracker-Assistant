package id.financefleur.app;

import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import androidx.browser.customtabs.CustomTabColorSchemeParams;
import androidx.browser.customtabs.CustomTabsIntent;
import com.getcapacitor.BridgeActivity;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
    private static final String DEFAULT_WEB_ORIGIN =
        "https://personal-finance-tracker-assistant.vercel.app";

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        if (this.bridge != null && this.bridge.getWebView() != null) {
            WebView webView = this.bridge.getWebView();
            CookieManager cookieManager = CookieManager.getInstance();
            cookieManager.setAcceptCookie(true);
            cookieManager.setAcceptThirdPartyCookies(webView, true);
            webView.addJavascriptInterface(new NativeAuthBridge(), "FinanceFleurNative");
        }

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (bridge != null && bridge.getWebView() != null) {
                    WebView webView = bridge.getWebView();
                    String url = webView.getUrl();
                    boolean isRootScreen = url != null && (
                        url.endsWith("/dashboard") ||
                        url.endsWith("/login") ||
                        url.endsWith("/offline.html")
                    );
                    if (!isRootScreen && webView.canGoBack()) {
                        webView.goBack();
                        return;
                    }
                }
                setEnabled(false);
                getOnBackPressedDispatcher().onBackPressed();
                setEnabled(true);
            }
        });

        handleAuthCallbackIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleAuthCallbackIntent(intent);
    }

    private void handleAuthCallbackIntent(Intent intent) {
        if (intent == null || intent.getData() == null) return;
        Uri data = intent.getData();
        if (!"id.financefleur.app".equals(data.getScheme()) || !"auth-callback".equals(data.getHost())) {
            return;
        }

        String accessToken = data.getQueryParameter("access_token");
        String refreshToken = data.getQueryParameter("refresh_token");

        // Fallback: baca dari fragment (#access_token=...&refresh_token=...)
        if ((accessToken == null || refreshToken == null) && data.getEncodedFragment() != null) {
            Uri pseudo = Uri.parse("https://local.invalid/?" + data.getEncodedFragment());
            if (accessToken == null) accessToken = pseudo.getQueryParameter("access_token");
            if (refreshToken == null) refreshToken = pseudo.getQueryParameter("refresh_token");
        }

        if (accessToken == null || accessToken.isEmpty() || refreshToken == null || refreshToken.isEmpty()) {
            return;
        }

        String origin = DEFAULT_WEB_ORIGIN;
        if (this.bridge != null && this.bridge.getServerUrl() != null && this.bridge.getServerUrl().startsWith("http")) {
            origin = this.bridge.getServerUrl().replaceAll("/+$", "");
        }

        final String finalOrigin = origin;
        final String finalAccess = accessToken;
        final String finalRefresh = refreshToken;

        runOnUiThread(() -> {
            if (bridge == null || bridge.getWebView() == null) return;
            WebView webView = bridge.getWebView();
            String currentUrl = webView.getUrl();

            if (currentUrl != null && currentUrl.startsWith(finalOrigin)) {
                try {
                    JSONObject tokenObj = new JSONObject();
                    tokenObj.put("accessToken", finalAccess);
                    tokenObj.put("refreshToken", finalRefresh);
                    String escapedJson = JSONObject.quote(tokenObj.toString());
                    String js =
                        "(function(){" +
                        "try{" +
                        "var s=" + escapedJson + ";" +
                        "window.localStorage.setItem('fintrack_tokens_v1',s);" +
                        "document.cookie='fintrack_session_v1='+encodeURIComponent(s)+'; Path=/; Max-Age=7776000; SameSite=Lax; Secure';" +
                        "window.sessionStorage.removeItem('fintrack_dashboard_swr_v1');" +
                        "window.sessionStorage.removeItem('fintrack_profile_swr_v1');" +
                        "window.sessionStorage.setItem('fintrack_auto_email_sync','1');" +
                        "}catch(e){}" +
                        "window.location.replace('/dashboard');" +
                        "})();";
                    webView.evaluateJavascript(js, null);
                    CookieManager.getInstance().flush();
                    return;
                } catch (Exception ignored) {
                    // fallback to query param loadUrl below
                }
            }

            String targetUrl = finalOrigin + "/login?native_callback=1&access_token=" +
                Uri.encode(finalAccess) + "&refresh_token=" + Uri.encode(finalRefresh);
            webView.loadUrl(targetUrl);
        });
    }

    @Override
    public void onPause() {
        super.onPause();
        CookieManager.getInstance().flush();
    }

    private class NativeAuthBridge {
        @JavascriptInterface
        public void openExternalAuth(final String url) {
            if (url == null || (!url.startsWith("https://") && !url.startsWith("http://"))) {
                return;
            }
            runOnUiThread(() -> {
                try {
                    CustomTabColorSchemeParams colorParams = new CustomTabColorSchemeParams.Builder()
                        .setToolbarColor(Color.parseColor("#070912"))
                        .build();
                    CustomTabsIntent customTabsIntent = new CustomTabsIntent.Builder()
                        .setDefaultColorSchemeParams(colorParams)
                        .setShowTitle(true)
                        .build();
                    customTabsIntent.launchUrl(MainActivity.this, Uri.parse(url));
                } catch (Exception e) {
                    Intent fallback = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                    startActivity(fallback);
                }
            });
        }
    }
}
