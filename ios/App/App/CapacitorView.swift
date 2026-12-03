import SwiftUI
import UIKit
import Capacitor
import AVFoundation

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> LiravoBridgeViewController {
        LiravoBridgeViewController()
    }

    public func updateUIViewController(_ vc: LiravoBridgeViewController, context: Context) {}
}

public class LiravoBridgeViewController: CAPBridgeViewController {
    private static let lightBg = UIColor(red: 0.969, green: 0.961, blue: 0.941, alpha: 1.0) // #F7F5F0
    private static let darkBg = UIColor(red: 0.031, green: 0.039, blue: 0.059, alpha: 1.0)  // #080A0F
    private var lastPushedInsets: UIEdgeInsets = .zero

    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(LiravoAudioPlugin())
    }

    override open func viewDidLoad() {
        super.viewDidLoad()
        let adaptiveBg = UIColor { trait in
            trait.userInterfaceStyle == .dark ? LiravoBridgeViewController.darkBg : LiravoBridgeViewController.lightBg
        }
        view.backgroundColor = adaptiveBg
        if let webView = self.webView {
            webView.backgroundColor = adaptiveBg
            webView.scrollView.backgroundColor = adaptiveBg
            webView.scrollView.contentInsetAdjustmentBehavior = .never
        }
    }

    override open func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        pushSafeAreaInsets(force: true)
    }

    override open func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        pushSafeAreaInsets(force: false)
    }

    override open func viewSafeAreaInsetsDidChange() {
        super.viewSafeAreaInsetsDidChange()
        pushSafeAreaInsets(force: true)
    }

    private func pushSafeAreaInsets(force: Bool) {
        guard let webView = self.webView else { return }
        let insets = view.safeAreaInsets
        if !force && !webView.isLoading && insets == lastPushedInsets { return }
        if !webView.isLoading { lastPushedInsets = insets }
        let js = """
        (function(){
          var r = document.documentElement;
          if (!r) return;
          r.style.setProperty('--native-safe-top', '\(Int(ceil(insets.top)))px');
          r.style.setProperty('--native-safe-bottom', '\(Int(ceil(insets.bottom)))px');
        })();
        """
        webView.evaluateJavaScript(js, completionHandler: nil)
    }
}

@objc(LiravoAudioPlugin)
public class LiravoAudioPlugin: CAPPlugin, CAPBridgedPlugin, AVSpeechSynthesizerDelegate {
    public let identifier = "LiravoAudioPlugin"
    public let jsName = "LiravoAudio"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "speakSteps", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise),
    ]

    private let synthesizer = AVSpeechSynthesizer()
    private var activeCall: CAPPluginCall?
    private var activeSteps: [[String: Any]] = []
    private var currentStepIndex = 0
    private var activeVoiceKey = "george"
    private var activeRate: Float = 0.5
    private var sessionToken: Int = 0

    override public func load() {
        synthesizer.delegate = self
    }

    private func configureAudioSession() {
        let session = AVAudioSession.sharedInstance()
        do {
            try session.setCategory(
                .playback,
                mode: .spokenAudio,
                options: [.allowBluetoothA2DP, .duckOthers]
            )
            try session.setActive(true, options: .notifyOthersOnDeactivation)
        } catch {
            // Best-effort session setup
        }
    }

    private func pickVoice(langCode: String, voiceKey: String) -> AVSpeechSynthesisVoice? {
        let targetPrefix: String
        switch langCode.lowercased() {
        case "tr": targetPrefix = "tr-TR"
        case "es": targetPrefix = "es-ES"
        case "de": targetPrefix = "de-DE"
        case "ja": targetPrefix = "ja-JP"
        default:
            targetPrefix = (voiceKey == "george" || voiceKey == "andrew") ? "en-GB" : "en-US"
        }

        let all = AVSpeechSynthesisVoice.speechVoices().filter {
            $0.language.lowercased().hasPrefix(targetPrefix.lowercased()) ||
            $0.language.lowercased().hasPrefix(langCode.lowercased())
        }

        let preferredNames: [String]
        if langCode.lowercased() == "tr" {
            preferredNames = ["Cem", "Yelda"]
        } else if langCode.lowercased() == "en" {
            switch voiceKey {
            case "george": preferredNames = ["Daniel", "Arthur", "Oliver", "Aaron"]
            case "andrew": preferredNames = ["Arthur", "Oliver", "Daniel", "Evan"]
            case "michael": preferredNames = ["Evan", "Aaron", "Nathan", "Daniel"]
            default: preferredNames = ["Aaron", "Gordon", "Evan", "Daniel"]
            }
        } else {
            preferredNames = []
        }

        // Prefer highest-quality (Premium/Enhanced) matching preferred male voice
        let sorted = all.sorted { a, b in
            let aPref = preferredNames.firstIndex(where: { a.name.localizedCaseInsensitiveContains($0) }) ?? 99
            let bPref = preferredNames.firstIndex(where: { b.name.localizedCaseInsensitiveContains($0) }) ?? 99
            if a.quality.rawValue != b.quality.rawValue {
                return a.quality.rawValue > b.quality.rawValue
            }
            return aPref < bPref
        }

        return sorted.first ?? AVSpeechSynthesisVoice(language: targetPrefix)
    }

    @objc func speakSteps(_ call: CAPPluginCall) {
        let steps = (call.getArray("steps") as? [[String: Any]]) ?? []
        let voiceKey = call.getString("voice") ?? "george"
        let jsRate = call.getFloat("rate") ?? 0.98

        DispatchQueue.main.async {
            self.sessionToken += 1
            let token = self.sessionToken

            if let prev = self.activeCall {
                self.activeCall = nil
                prev.resolve(["completed": false])
            }
            if self.synthesizer.isSpeaking {
                self.synthesizer.stopSpeaking(at: .immediate)
            }

            if steps.isEmpty {
                call.resolve(["completed": false])
                return
            }

            self.configureAudioSession()
            self.activeCall = call
            self.activeSteps = steps
            self.currentStepIndex = 0
            self.activeVoiceKey = voiceKey
            // Map JS rate (0.75..1.25) smoothly to Apple AVSpeechUtterance rate (~0.42..0.56)
            let clamped = max(0.75, min(1.25, jsRate))
            self.activeRate = max(0.38, min(0.58, AVSpeechUtteranceDefaultSpeechRate * (0.88 + (clamped - 0.75) * 0.42)))

            self.speakNextStep(expectedToken: token)
        }
    }

    private func speakNextStep(expectedToken: Int) {
        guard expectedToken == self.sessionToken else { return }
        while self.currentStepIndex < self.activeSteps.count {
            let step = self.activeSteps[self.currentStepIndex]
            let text = (step["text"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            if !text.isEmpty {
                let lang = (step["lang"] as? String) ?? "en"
                let pauseMs = (step["pauseAfterMs"] as? NSNumber)?.doubleValue ?? 0
                let utterance = AVSpeechUtterance(string: text)
                utterance.voice = self.pickVoice(langCode: lang, voiceKey: self.activeVoiceKey)
                utterance.rate = self.activeRate
                utterance.pitchMultiplier = 0.97
                utterance.postUtteranceDelay = min(0.7, max(0.0, pauseMs / 1000.0))
                self.synthesizer.speak(utterance)
                return
            }
            self.currentStepIndex += 1
        }

        if let call = self.activeCall {
            self.activeCall = nil
            call.resolve(["completed": true])
        }
    }

    @objc func stop(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.sessionToken += 1
            if self.synthesizer.isSpeaking || self.synthesizer.isPaused {
                self.synthesizer.stopSpeaking(at: .immediate)
            }
            if let prev = self.activeCall {
                self.activeCall = nil
                prev.resolve(["completed": false])
            }
            call.resolve()
        }
    }

    public func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
        DispatchQueue.main.async {
            guard self.activeCall != nil else { return }
            self.currentStepIndex += 1
            self.speakNextStep(expectedToken: self.sessionToken)
        }
    }

    public func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didCancel utterance: AVSpeechUtterance) {
        DispatchQueue.main.async {
            if let prev = self.activeCall {
                self.activeCall = nil
                prev.resolve(["completed": false])
            }
        }
    }
}
