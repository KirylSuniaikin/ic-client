package com.ic.crew;

import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(FileOpenerPlugin.class);
        registerPlugin(CrewPushPlugin.class);
        super.onCreate(savedInstanceState);
        keepContentAboveKeyboard();
        goBackInsideTheApp();
    }

    // Capacitor leaves the Back button to a plugin we do not ship, and the default closes the app
    // from any page. The web side (crewBackButton.ts) knows which page or popup is open.
    private void goBackInsideTheApp() {
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView webView = getBridge().getWebView();
                webView.evaluateJavascript("window.icCrewBack ? window.icCrewBack() : false", handled -> {
                    if ("true".equals(handled)) {
                        return;
                    }
                    if (webView.canGoBack()) {
                        webView.goBack();
                        return;
                    }
                    setEnabled(false);
                    getOnBackPressedDispatcher().onBackPressed();
                    setEnabled(true);
                });
            }
        });
    }

    // Android 15+ draws the app under the keyboard and Capacitor only makes room for the system
    // bars, so without this the keyboard covers the field being typed in.
    private void keepContentAboveKeyboard() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.VANILLA_ICE_CREAM) {
            return;
        }
        View container = (View) getBridge().getWebView().getParent();
        ViewCompat.setOnApplyWindowInsetsListener(container, (view, insets) -> {
            int keyboard = insets.getInsets(WindowInsetsCompat.Type.ime()).bottom;
            int bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()).bottom;
            view.setPadding(0, 0, 0, Math.max(0, keyboard - bars));
            return insets;
        });
    }
}
