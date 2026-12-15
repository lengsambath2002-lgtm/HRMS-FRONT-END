# Google sign-in in the E-HRMS mobile app (WebView)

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

The E-HRMS Capacitor app in `android/` and `ios/` already does this; see
[Setting it up in the E-HRMS app](#setting-it-up-in-the-e-hrms-app) below. The steps here are the
general contract for any app.

1. In Google Cloud, create an **Android** OAuth client (package `com.cohr.app` and the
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

## Setting it up in the E-HRMS app

The code is in place; each platform stays off (no Google button in the app) until it is configured.
Both hand the token only to a page on the configured site (`server.url` in `capacitor.config.ts`).

### Google Cloud (once)

In the project that owns the web client ID, **APIs & Services > Credentials > Create OAuth client ID**:

- **Android**: package `com.cohr.app`, SHA-1 of each signing key. Get them with
  `cd android && ./gradlew signingReport` (debug key) and from Play Console > App integrity (release
  key, when Google Play signs the app). One Android client per SHA-1.
- **iOS**: bundle ID `com.cohr.app`. Note its client ID and its "iOS URL scheme".

### Android

`android/app/src/main/java/com/cohr/app/GoogleSignInBridge.java` (Credential Manager), registered in
`MainActivity`. It needs only the **web** client ID, taken at build time from the first of:
env `COHR_GOOGLE_WEB_CLIENT_ID`, gradle property `cohrGoogleWebClientId`, or `GOOGLE_CLIENT_ID` in
the site's `.env`. The Android OAuth client is not referenced in code: Google matches it by package
and signing key, so sign-in fails with "no credentials" until that client exists.

### iOS

`ios/App/App/CapacitorView.swift` (GoogleSignIn SDK). In Xcode:

1. **File > Add Package Dependencies**: `https://github.com/google/GoogleSignIn-iOS`, product
   `GoogleSignIn`, target **App**.
2. App target > **Build Settings > + > Add User-Defined Setting**:

   - `GOOGLE_IOS_CLIENT_ID` = the iOS client ID
   - `GOOGLE_WEB_CLIENT_ID` = the web client ID (same as `GOOGLE_CLIENT_ID` in `.env`)
   - `GOOGLE_IOS_URL_SCHEME` = the iOS URL scheme (`com.googleusercontent.apps.…`)

   `Info.plist` reads them as `GIDClientID`, `GIDServerClientID` and the URL scheme.

### Testing against a local site

`CAP_SERVER_URL=http://10.0.2.2:3000 npx cap sync android` (emulator) or your PC's LAN address for a
phone, with `server.cleartext: true` for plain http. The Google button then appears on the app's
sign-in page.
