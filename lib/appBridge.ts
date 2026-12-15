/**
 * The E-HRMS mobile app shows this website in a WebView. Google refuses to sign people in inside
 * embedded WebViews ("403 disallowed_useragent"), so Google sign-in there goes through the app:
 *
 *  B. Native: the app signs in with Google itself (web client ID as serverClientId) and hands the
 *     ID token to the page by calling  window.cohrGoogleCredential(idToken).
 *     The page asks for it through one of the bridges in requestNativeGoogleSignIn().
 *  C. Browser: the app opens /signin/google-app in the phone's browser; after sign-in that page
 *     sends the ID token to NEXT_PUBLIC_APP_GOOGLE_RETURN_URL#id_token=..., which the app catches
 *     and passes to window.cohrGoogleCredential(idToken) in the WebView.
 *  A. Neither: the Google button is hidden in the app; password and email code still work.
 *
 * Full contract for the mobile developer: docs/mobile-google-signin.md
 */

declare global {
  interface Window {
    /** Android: webView.addJavascriptInterface(obj, "CoHRApp") with @JavascriptInterface googleSignIn() */
    CoHRApp?: { googleSignIn?: () => void };
    /** iOS WKWebView: userContentController.add(handler, name: "cohrGoogleSignIn") */
    webkit?: {
      messageHandlers?: Record<string, { postMessage: (m: unknown) => void }>;
    };
    /** Flutter flutter_inappwebview: addJavaScriptHandler(handlerName: 'cohrGoogleSignIn') */
    flutter_inappwebview?: {
      callHandler: (name: string, ...args: unknown[]) => unknown;
    };
    /** React Native WebView: onMessage receives {"type":"cohr:googleSignIn"} */
    ReactNativeWebView?: { postMessage: (m: string) => void };
    /** Set by the page; the app calls it with the Google ID token. */
    cohrGoogleCredential?: (idToken: string) => void;
  }
}

export const GOOGLE_CREDENTIAL_EVENT = 'cohr:google-credential';

/** Return link of browser sign-in (C); empty = C is off. */
export const APP_GOOGLE_RETURN_URL =
  process.env.NEXT_PUBLIC_APP_GOOGLE_RETURN_URL || '';

/** True inside an embedded WebView (Android "; wv)", iOS WKWebView without "Safari", or the app's own marker). */
export function isEmbeddedWebView(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  if (/CoHRApp/i.test(ua)) return true;
  if (/Android/.test(ua) && /; wv\)/.test(ua)) return true;
  // iOS: Safari and in-app SFSafariViewController say "Safari"; a bare WKWebView does not.
  // Chrome/Firefox/Edge on iOS (CriOS/FxiOS/EdgiOS) are real browsers.
  if (
    /iPhone|iPad|iPod/.test(ua) &&
    /AppleWebKit/.test(ua) &&
    !/Safari\//.test(ua) &&
    !/CriOS|FxiOS|EdgiOS/.test(ua)
  )
    return true;
  return false;
}

/**
 * True when the app offers native Google sign-in (B). The app must opt in: Flutter and React Native
 * WebViews always expose their message bridges, so a bridge alone does not mean the app handles it.
 * Opt in with the Android interface CoHRApp.googleSignIn, or by adding "CoHRGoogle" to the user agent.
 */
export function hasNativeGoogleSignIn(): boolean {
  if (typeof window === 'undefined') return false;
  if (typeof window.CoHRApp?.googleSignIn === 'function') return true;
  return /CoHRGoogle/.test(navigator.userAgent || '');
}

/** Ask the app to sign in with Google; it answers through window.cohrGoogleCredential(idToken). */
export function requestNativeGoogleSignIn(): boolean {
  if (typeof window === 'undefined') return false;
  if (typeof window.CoHRApp?.googleSignIn === 'function') {
    window.CoHRApp.googleSignIn();
    return true;
  }
  const ios = window.webkit?.messageHandlers?.cohrGoogleSignIn;
  if (ios) {
    ios.postMessage({});
    return true;
  }
  if (window.flutter_inappwebview?.callHandler) {
    window.flutter_inappwebview.callHandler('cohrGoogleSignIn');
    return true;
  }
  if (window.ReactNativeWebView?.postMessage) {
    window.ReactNativeWebView.postMessage(
      JSON.stringify({ type: 'cohr:googleSignIn' })
    );
    return true;
  }
  return false;
}

/**
 * Lets the app hand over a Google ID token: window.cohrGoogleCredential(idToken).
 * Returns a function that removes the listener.
 */
export function listenForAppGoogleCredential(
  onToken: (idToken: string) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (e: Event) => {
    const token = (e as CustomEvent<string>).detail;
    if (typeof token === 'string' && token.split('.').length === 3)
      onToken(token);
  };
  window.cohrGoogleCredential = (idToken: string) =>
    window.dispatchEvent(
      new CustomEvent(GOOGLE_CREDENTIAL_EVENT, { detail: idToken })
    );
  window.addEventListener(GOOGLE_CREDENTIAL_EVENT, handler);
  return () => window.removeEventListener(GOOGLE_CREDENTIAL_EVENT, handler);
}
