package com.cohr.app;

import android.net.Uri;
import android.util.Log;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import androidx.annotation.NonNull;
import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.CustomCredential;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.GetCredentialCancellationException;
import androidx.credentials.exceptions.GetCredentialException;
import com.getcapacitor.Plugin;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;
import org.json.JSONObject;

/**
 * Native Google sign-in for the E-HRMS site shown in this app's WebView (Google blocks sign-in
 * inside WebViews). Contract with the site: lib/appBridge.ts and docs/mobile-google-signin.md.
 *
 * - Exposes window.CoHRApp.googleSignIn() to the page. The site shows its Google button when it
 *   finds that function.
 * - Signs in with Credential Manager, asking for an ID token for the WEB client ID (the backend
 *   checks tokens against that ID), and hands it back with window.cohrGoogleCredential(idToken).
 *
 * It is a Capacitor plugin only so that load() runs while the bridge is built, before the WebView
 * loads its first page: a JavaScript interface added later is only visible after a reload.
 * Without a web client ID (see app/build.gradle) nothing is exposed and the site hides the button.
 */
@CapacitorPlugin(name = "CoHRGoogleSignIn")
public class GoogleSignInBridge extends Plugin {

    private static final String TAG = "CoHRGoogleSignIn";

    @Override
    public void load() {
        String clientId = getContext().getString(R.string.google_web_client_id).trim();
        if (clientId.isEmpty()) {
            Log.i(TAG, "No Google web client ID configured; native Google sign-in is off");
            return;
        }
        getBridge().getWebView().addJavascriptInterface(new JsInterface(clientId), "CoHRApp");
    }

    /** Methods the page can call. They run on a WebView background thread. */
    private class JsInterface {

        private final String clientId;
        private boolean inProgress = false;

        JsInterface(String clientId) {
            this.clientId = clientId;
        }

        @JavascriptInterface
        public void googleSignIn() {
            getActivity().runOnUiThread(() -> {
                if (inProgress) return;
                inProgress = true;
                start();
            });
        }

        private void start() {
            GetSignInWithGoogleOption option = new GetSignInWithGoogleOption.Builder(clientId).build();
            GetCredentialRequest request = new GetCredentialRequest.Builder().addCredentialOption(option).build();
            CredentialManager.create(getContext()).getCredentialAsync(
                getActivity(),
                request,
                null,
                getContext().getMainExecutor(),
                new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                    @Override
                    public void onResult(GetCredentialResponse response) {
                        inProgress = false;
                        Credential credential = response.getCredential();
                        if (
                            credential instanceof CustomCredential &&
                            GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(credential.getType())
                        ) {
                            String idToken = GoogleIdTokenCredential.createFrom(credential.getData()).getIdToken();
                            deliver(idToken);
                        } else {
                            Log.w(TAG, "Unexpected credential type: " + credential.getType());
                        }
                    }

                    @Override
                    public void onError(@NonNull GetCredentialException e) {
                        inProgress = false;
                        // Cancelled by the person: nothing to do, the page stays as it was.
                        if (!(e instanceof GetCredentialCancellationException)) {
                            Log.w(TAG, "Google sign-in failed", e);
                        }
                    }
                }
            );
        }
    }

    /** Hands the token to the page, but only if the WebView still shows the E-HRMS site. */
    private void deliver(String idToken) {
        WebView webView = getBridge().getWebView();
        if (!isAppOrigin(webView.getUrl())) {
            Log.w(TAG, "Not handing the Google token to a page outside the E-HRMS site");
            return;
        }
        String js =
            "window.cohrGoogleCredential && window.cohrGoogleCredential(" + JSONObject.quote(idToken) + ")";
        webView.evaluateJavascript(js, null);
    }

    private boolean isAppOrigin(String url) {
        if (url == null) return false;
        Uri page = Uri.parse(url);
        Uri app = Uri.parse(getBridge().getServerUrl() != null ? getBridge().getServerUrl() : getBridge().getAppUrl());
        return (
            page.getHost() != null &&
            page.getHost().equalsIgnoreCase(app.getHost()) &&
            String.valueOf(page.getScheme()).equalsIgnoreCase(String.valueOf(app.getScheme())) &&
            page.getPort() == app.getPort()
        );
    }
}
