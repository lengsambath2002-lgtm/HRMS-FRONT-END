import SwiftUI
import Capacitor
import WebKit
#if canImport(GoogleSignIn)
import GoogleSignIn
#endif

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        CoHRBridgeViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}

/// Capacitor's view controller plus native Google sign-in for the E-HRMS site.
class CoHRBridgeViewController: CAPBridgeViewController {
    private var googleSignIn: GoogleSignInBridge?

    // Runs in loadView, before viewDidLoad loads the site, so the page sees the bridge on first load.
    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        googleSignIn = GoogleSignInBridge.install(in: self)
    }
}

/// Native Google sign-in for the site shown in the WebView (Google blocks sign-in inside WebViews).
/// Contract with the site: lib/appBridge.ts and docs/mobile-google-signin.md.
///
/// - Defines window.CoHRApp.googleSignIn() at document start; the site shows its Google button when
///   it finds that function. Calling it posts the "cohrGoogleSignIn" message to this handler.
/// - Signs in with the GoogleSignIn SDK, asking for an ID token for the WEB client ID (the backend
///   checks tokens against that ID), and hands it back with window.cohrGoogleCredential(idToken).
///
/// Off (no button on the site) until the GoogleSignIn package is added to the App target and
/// Info.plist has GIDClientID, GIDServerClientID and the reversed client ID as a URL scheme.
final class GoogleSignInBridge: NSObject, WKScriptMessageHandler {
    private static let messageName = "cohrGoogleSignIn"
    private weak var viewController: CAPBridgeViewController?
    private var inProgress = false

    private init(viewController: CAPBridgeViewController) {
        self.viewController = viewController
    }

    static func install(in vc: CAPBridgeViewController) -> GoogleSignInBridge? {
        guard isConfigured, let webView = vc.bridgedWebView else { return nil }
        let bridge = GoogleSignInBridge(viewController: vc)
        let controller = webView.configuration.userContentController
        // Weak proxy: WKUserContentController retains its handlers.
        controller.add(WeakMessageHandler(bridge), name: messageName)
        let script = """
        window.CoHRApp = Object.assign(window.CoHRApp || {}, {
          googleSignIn: function () { window.webkit.messageHandlers.\(messageName).postMessage({}); }
        });
        """
        controller.addUserScript(
            WKUserScript(source: script, injectionTime: .atDocumentStart, forMainFrameOnly: true)
        )
        return bridge
    }

    /// SDK present and Info.plist complete. GoogleSignIn raises an exception (a crash) when the
    /// reversed client ID is not a registered URL scheme, so check that too.
    private static var isConfigured: Bool {
        #if canImport(GoogleSignIn)
        let info = Bundle.main.infoDictionary ?? [:]
        let clientId = (info["GIDClientID"] as? String ?? "").trimmingCharacters(in: .whitespaces)
        let serverId = (info["GIDServerClientID"] as? String ?? "").trimmingCharacters(in: .whitespaces)
        guard !clientId.isEmpty, !serverId.isEmpty else { return false }
        let reversed = clientId.split(separator: ".").reversed().joined(separator: ".")
        let schemes = (info["CFBundleURLTypes"] as? [[String: Any]] ?? [])
            .flatMap { $0["CFBundleURLSchemes"] as? [String] ?? [] }
        return schemes.contains { $0.caseInsensitiveCompare(reversed) == .orderedSame }
        #else
        return false
        #endif
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.name == Self.messageName, message.frameInfo.isMainFrame, !inProgress else { return }
        #if canImport(GoogleSignIn)
        guard let vc = viewController else { return }
        let info = Bundle.main.infoDictionary ?? [:]
        GIDSignIn.sharedInstance.configuration = GIDConfiguration(
            clientID: info["GIDClientID"] as? String ?? "",
            serverClientID: info["GIDServerClientID"] as? String
        )
        inProgress = true
        GIDSignIn.sharedInstance.signIn(withPresenting: vc) { [weak self] result, error in
            guard let self = self else { return }
            self.inProgress = false
            // Cancelled or failed: nothing to do, the page stays as it was.
            if let error = error {
                CAPLog.print("CoHRGoogleSignIn: \(error.localizedDescription)")
                return
            }
            guard let idToken = result?.user.idToken?.tokenString else { return }
            self.deliver(idToken)
        }
        #endif
    }

    /// Hands the token to the page, but only if the WebView still shows the E-HRMS site.
    private func deliver(_ idToken: String) {
        guard let vc = viewController, let webView = vc.bridgedWebView,
              let page = webView.url, let app = vc.bridge?.config.serverURL,
              page.scheme?.lowercased() == app.scheme?.lowercased(),
              page.host?.lowercased() == app.host?.lowercased(),
              page.port == app.port else {
            CAPLog.print("CoHRGoogleSignIn: not handing the Google token to a page outside the E-HRMS site")
            return
        }
        guard let data = try? JSONSerialization.data(withJSONObject: [idToken]),
              let array = String(data: data, encoding: .utf8) else { return }
        // array is ["<token>"], a safely quoted JavaScript literal
        webView.evaluateJavaScript(
            "window.cohrGoogleCredential && window.cohrGoogleCredential(\(array)[0])",
            completionHandler: nil
        )
    }
}

private final class WeakMessageHandler: NSObject, WKScriptMessageHandler {
    private weak var target: WKScriptMessageHandler?

    init(_ target: WKScriptMessageHandler) {
        self.target = target
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        target?.userContentController(controller, didReceive: message)
    }
}
