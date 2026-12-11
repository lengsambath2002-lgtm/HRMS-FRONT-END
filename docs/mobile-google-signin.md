# Google sign-in in the CO-HR mobile app (WebView)

The mobile app shows this website in a WebView. Google does not allow sign-in inside embedded
WebViews (it answers "Error 403: disallowed_useragent"), and the WebView usually cannot open
Google's pop-up either. The sign-in page therefore detects the app and picks one of three ways
(`lib/appBridge.ts`):

| Inside the app                                       | Sign-in page shows                                   |
| ---------------------------------------------------- | ---------------------------------------------------- |
| App offers native Google sign-in (B)                 | "Sign in with Google" that asks the app to do it     |
| Else, `NEXT_PUBLIC_APP_GOOGLE_RETURN_URL` is set (C) | "Sign in with Google in your browser"                |
| Else (A)                                             | No Google button: password and email code still work |

The page treats itself as inside the app when the user agent has `; wv)` (Android WebView), is an
iOS WKWebView (no `Safari/`), or contains `CoHRApp`.

None of this needs the Google **client secret**. The backend checks the Google ID token against the
**web** client ID (`app.auth.google.client-id`), so every ID token must be issued for that client.

## B. Native sign-in (recommended)

1. In Google Cloud, create an **Android** OAuth client (package `com.kosign.wehrmanagement` and the
   SHA-1 of the release and debug signing keys) and/or an **iOS** client. No secret is used.
2. In the app, sign in with Google (Android Credential Manager / Google Sign-In, iOS GoogleSignIn)
   and request an ID token with **`serverClientId` = the web client ID** (the same value as
   `GOOGLE_CLIENT_ID` in `.env`). Without this the backend rejects the token.
3. Tell the page that native sign-in is available, in one of two ways:
   - Android: `webView.addJavascriptInterface(bridge, "CoHRApp")` where `bridge` has
     `@JavascriptInterface fun googleSignIn()`, or
   - any platform: append ` CoHRGoogle` to the WebView user agent, and handle the request:
     - iOS WKWebView: `userContentController.add(handler, name: "cohrGoogleSignIn")`
     - Flutter flutter_inappwebview: `addJavaScriptHandler(handlerName: "cohrGoogleSignIn", ...)`
     - React Native WebView: `onMessage` receives `{"type":"cohr:googleSignIn"}`
4. When Google returns the ID token, hand it to the page:

   ```js
   window.cohrGoogleCredential('<ID token>');
   ```

   (Android: `webView.evaluateJavascript("window.cohrGoogleCredential('" + idToken + "')", null)`.)
   The page then signs in exactly as on the web, including the "choose your company" step when the
   email belongs to accounts in several companies.

## C. Sign-in in the phone's browser

1. Set `NEXT_PUBLIC_APP_GOOGLE_RETURN_URL` (frontend `.env`, then rebuild) to a link that opens the
   app, preferably a **verified Android App Link / iOS Universal Link** such as
   `https://<your-domain>/app/google-return`. A custom scheme (`cohr://...`) also works but any other
   app can register the same scheme and catch the token.
2. The button opens `/signin/google-app` with `target="_blank"`. The app must open that URL in the
   phone's browser (Android Custom Tab / `ACTION_VIEW`, iOS `SFSafariViewController` or Safari), not in
   the WebView.
3. After the person picks their Google account, that page goes to
   `<return URL>#id_token=<ID token>`. The app catches the link, reads `id_token` from the fragment and
   calls `window.cohrGoogleCredential(idToken)` in the WebView, as in B.4.

Google ID tokens are valid for about one hour and only for this client ID; the fragment (`#...`) is
never sent to any server.
