import SwiftUI
import UIKit
import WebKit
import Capacitor
import AVFoundation
import Speech
import CryptoKit
#if canImport(SherpaOnnx)
import SherpaOnnx
#endif

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> LiravoBridgeViewController {
        LiravoBridgeViewController()
    }

    public func updateUIViewController(_ vc: LiravoBridgeViewController, context: Context) {}
}

// MARK: - Shared Audio Session Coordinator (Zero Conflict Between TTS Playback & Mic STT)
private final class LiravoAudioSessionCoordinator {
    static let shared = LiravoAudioSessionCoordinator()
    private let lock = NSLock()
    var onStopPlayback: (() -> Void)?
    var onStopRecording: (() -> Void)?

    func activatePlayback() {
        lock.lock()
        let stopRec = onStopRecording
        lock.unlock()
        stopRec?()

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

    func activateRecording() throws {
        lock.lock()
        let stopPlay = onStopPlayback
        lock.unlock()
        stopPlay?()

        let session = AVAudioSession.sharedInstance()
        try session.setCategory(
            .playAndRecord,
            mode: .voiceChat,
            options: [.defaultToSpeaker, .allowBluetooth, .allowBluetoothA2DP]
        )
        try session.setActive(true, options: .notifyOthersOnDeactivation)
    }

    func deactivateRecordingAndRestorePlayback() {
        let session = AVAudioSession.sharedInstance()
        do {
            try session.setCategory(
                .playback,
                mode: .spokenAudio,
                options: [.allowBluetoothA2DP, .duckOthers]
            )
            try session.setActive(true, options: .notifyOthersOnDeactivation)
        } catch {
            // Best-effort restore
        }
    }
}

// MARK: - Native Locked iOS App Shell ViewController (Safe-Area + Keyboard + Zero Scroll Drift)
public class LiravoBridgeViewController: CAPBridgeViewController {
    private static let lightBg = UIColor(red: 0.969, green: 0.961, blue: 0.941, alpha: 1.0) // #F7F5F0
    private static let darkBg  = UIColor(red: 0.031, green: 0.039, blue: 0.059, alpha: 1.0) // #080A0F

    private var lastPushedTop: Int = -1
    private var lastPushedBottom: Int = -1
    private var lastKeyboardHeight: Int = 0
    private var contentOffsetObservation: NSKeyValueObservation?
    private var observersInstalled = false

    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(LiravoAudioPlugin())
        bridge?.registerPluginInstance(LiravoHttpPlugin())
        bridge?.registerPluginInstance(LiravoSpeechPlugin())
    }

    override open func viewDidLoad() {
        super.viewDidLoad()
        let adaptiveBg = UIColor { trait in
            trait.userInterfaceStyle == .dark ? LiravoBridgeViewController.darkBg : LiravoBridgeViewController.lightBg
        }
        applyBackground(adaptiveBg)
        configureScrollViewLock()
        installSystemObservers()
    }

    deinit {
        contentOffsetObservation?.invalidate()
        NotificationCenter.default.removeObserver(self)
    }

    override open func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        configureScrollViewLock()
        pushSafeAreaInsets(force: true)
        for delay in [0.1, 0.35, 0.85] {
            DispatchQueue.main.asyncAfter(deadline: .now() + delay) { [weak self] in
                self?.configureScrollViewLock()
                self?.pushSafeAreaInsets(force: true)
            }
        }
    }

    override open func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        configureScrollViewLock()
        pushSafeAreaInsets(force: false)
    }

    override open func viewSafeAreaInsetsDidChange() {
        super.viewSafeAreaInsetsDidChange()
        configureScrollViewLock()
        pushSafeAreaInsets(force: true)
    }

    private func installSystemObservers() {
        guard !observersInstalled else { return }
        observersInstalled = true
        let nc = NotificationCenter.default
        nc.addObserver(self, selector: #selector(handleKeyboardWillChangeFrame(_:)), name: UIResponder.keyboardWillChangeFrameNotification, object: nil)
        nc.addObserver(self, selector: #selector(handleKeyboardWillHide(_:)), name: UIResponder.keyboardWillHideNotification, object: nil)
        nc.addObserver(self, selector: #selector(handleAppDidBecomeActive), name: UIApplication.didBecomeActiveNotification, object: nil)
    }

    @objc private func handleAppDidBecomeActive() {
        configureScrollViewLock()
        pushSafeAreaInsets(force: true)
    }

    @objc private func handleKeyboardWillChangeFrame(_ note: Notification) {
        guard let info = note.userInfo,
              let endFrame = info[UIResponder.keyboardFrameEndUserInfoKey] as? CGRect else { return }
        let screenHeight = view.window?.bounds.height ?? UIScreen.main.bounds.height
        let overlap = max(0, screenHeight - endFrame.origin.y)
        let kbPx = overlap > 20 ? Int(ceil(overlap)) : 0
        pushKeyboardHeight(kbPx)
        resetWebViewOffsetSoon()
    }

    @objc private func handleKeyboardWillHide(_ note: Notification) {
        pushKeyboardHeight(0)
        resetWebViewOffsetSoon()
    }

    private func resetWebViewOffsetSoon() {
        configureScrollViewLock()
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.06) { [weak self] in
            self?.configureScrollViewLock()
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) { [weak self] in
            self?.configureScrollViewLock()
        }
    }

    private func pushKeyboardHeight(_ kbPx: Int) {
        guard let webView = self.webView else { return }
        lastKeyboardHeight = kbPx
        let isOpen = kbPx > 40 ? "true" : "false"
        let js = """
        (function(){
          var r = document.documentElement;
          if (!r) return;
          r.style.setProperty('--keyboard-height', '\(kbPx)px');
          if (document.body) {
            document.body.classList.toggle('keyboard-open', \(isOpen));
          }
          window.scrollTo(0, 0);
        })();
        """
        webView.evaluateJavaScript(js, completionHandler: nil)
    }

    private func applyBackground(_ color: UIColor) {
        view.backgroundColor = color
        view.window?.backgroundColor = color
        if let webView = self.webView {
            webView.isOpaque = true
            webView.backgroundColor = color
            webView.scrollView.backgroundColor = color
        }
    }

    private func configureScrollViewLock() {
        guard let webView = self.webView else { return }
        webView.isOpaque = true
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.scrollView.bounces = false
        webView.scrollView.alwaysBounceVertical = false
        webView.scrollView.alwaysBounceHorizontal = false
        webView.scrollView.isScrollEnabled = false
        webView.scrollView.showsVerticalScrollIndicator = false
        webView.scrollView.showsHorizontalScrollIndicator = false
        if webView.scrollView.contentOffset != .zero {
            webView.scrollView.setContentOffset(.zero, animated: false)
        }
        if contentOffsetObservation == nil {
            contentOffsetObservation = webView.scrollView.observe(\.contentOffset, options: [.new]) { scrollView, change in
                guard let offset = change.newValue, offset != .zero else { return }
                DispatchQueue.main.async {
                    if scrollView.contentOffset != .zero {
                        scrollView.setContentOffset(.zero, animated: false)
                    }
                }
            }
        }
    }

    /// Reads the REAL physical window safe-area insets even when SwiftUI wraps this VC with `.ignoresSafeArea()`.
    private func resolvedSafeAreaInsets() -> UIEdgeInsets {
        let keyWindow = view.window ?? UIApplication.shared.connectedScenes
            .compactMap { $0 as? UIWindowScene }
            .flatMap { $0.windows }
            .first(where: { $0.isKeyWindow })
        let windowInsets = keyWindow?.safeAreaInsets ?? .zero
        let statusBarHeight = keyWindow?.windowScene?.statusBarManager?.statusBarFrame.height ?? 0
        let top = max(view.safeAreaInsets.top, windowInsets.top, statusBarHeight)
        let bottom = max(view.safeAreaInsets.bottom, windowInsets.bottom)
        return UIEdgeInsets(top: top, left: windowInsets.left, bottom: bottom, right: windowInsets.right)
    }

    private func pushSafeAreaInsets(force: Bool) {
        guard let webView = self.webView else { return }
        let insets = resolvedSafeAreaInsets()
        let topPx = Int(ceil(insets.top))
        let botPx = Int(ceil(insets.bottom))

        // NEVER overwrite CSS env(safe-area-inset-top) with 0px when window isn't attached yet!
        if topPx <= 0 && botPx <= 0 { return }
        if !force && !webView.isLoading && topPx == lastPushedTop && botPx == lastPushedBottom { return }
        if !webView.isLoading {
            lastPushedTop = topPx
            lastPushedBottom = botPx
        }

        let js = """
        (function(){
          var r = document.documentElement;
          if (!r) return;
          if (\(topPx) > 0) r.style.setProperty('--native-safe-top', '\(topPx)px');
          if (\(botPx) >= 0) r.style.setProperty('--native-safe-bottom', '\(botPx)px');
        })();
        """
        webView.evaluateJavaScript(js, completionHandler: nil)
    }
}

// MARK: - Native CORS-Free HTTPS Fetch Plugin (RSS, Translation & Optional AI JSON Calls)
@objc(LiravoHttpPlugin)
public class LiravoHttpPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "LiravoHttpPlugin"
    public let jsName = "LiravoHttp"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "fetchText", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "postJson", returnType: CAPPluginReturnPromise),
    ]

    @objc func fetchText(_ call: CAPPluginCall) {
        guard let urlStr = call.getString("url"), let url = URL(string: urlStr) else {
            call.reject("Invalid URL")
            return
        }
        var req = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 12.0)
        req.httpMethod = "GET"
        req.setValue("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15", forHTTPHeaderField: "User-Agent")
        req.setValue("tr-TR,tr;q=0.9,en;q=0.8", forHTTPHeaderField: "Accept-Language")
        req.setValue("*/*", forHTTPHeaderField: "Accept")

        URLSession.shared.dataTask(with: req) { data, response, error in
            if let error = error {
                call.reject(error.localizedDescription)
                return
            }
            let status = (response as? HTTPURLResponse)?.statusCode ?? 0
            let body = data.flatMap { String(data: $0, encoding: .utf8) } ?? ""
            call.resolve(["status": status, "text": body])
        }.resume()
    }

    @objc func postJson(_ call: CAPPluginCall) {
        guard let urlStr = call.getString("url"), let url = URL(string: urlStr) else {
            call.reject("Invalid URL")
            return
        }
        let bodyStr = call.getString("body") ?? "{}"
        let timeoutSec = call.getDouble("timeoutSec") ?? 8.0
        var req = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: timeoutSec)
        req.httpMethod = "POST"
        req.setValue("application/json; charset=utf-8", forHTTPHeaderField: "Content-Type")
        req.setValue("application/json", forHTTPHeaderField: "Accept")
        if let headers = call.getObject("headers") {
            for (k, v) in headers {
                if let sv = v as? String {
                    req.setValue(sv, forHTTPHeaderField: k)
                }
            }
        }
        req.httpBody = bodyStr.data(using: .utf8)

        URLSession.shared.dataTask(with: req) { data, response, error in
            if let error = error {
                call.reject(error.localizedDescription)
                return
            }
            let status = (response as? HTTPURLResponse)?.statusCode ?? 0
            let body = data.flatMap { String(data: $0, encoding: .utf8) } ?? ""
            call.resolve(["status": status, "text": body])
        }.resume()
    }
}

// MARK: - Native Turkish Speech Text Normalizer (Numbers, Percentages, Abbreviations, Tech Brands)
private enum TurkishTextNormalizer {
    private static let brandRules: [(String, String)] = [
        ("\\bOpenAI\\b", "Opın Eyay"),
        ("\\bChatGPT\\b", "Çet Cipiti"),
        ("\\bApple\\b", "Epıl"),
        ("\\biPhone\\b", "Ayfon"),
        ("\\biPad\\b", "Ayped"),
        ("\\bMacBook\\b", "Mekbuk"),
        ("\\bGoogle\\b", "Gugıl"),
        ("\\bMicrosoft\\b", "Maykrosoft"),
        ("\\bNVIDIA\\b", "Envidya"),
        ("\\bSpaceX\\b", "Speys İks"),
        ("\\bYouTube\\b", "Yutub"),
        ("\\bWhatsApp\\b", "Vatsap"),
        ("\\bNetflix\\b", "Netfliks"),
        ("\\bSpotify\\b", "Spotifay"),
        ("\\bWi-?Fi\\b", "Vayfay"),
        ("\\bBluetooth\\b", "Blutut"),
        ("\\bBBC\\b", "Bibisi"),
        ("\\bGuardian\\b", "Gardiyın"),
        ("\\bPDF\\b", "Pidiyef"),
        ("\\biOS\\b", "Ayos"),
        ("\\bAI\\b", "Eyay"),
        ("\\bCEO\\b", "Siyo"),
        ("\\bUSB\\b", "Yuesbi"),
        ("\\bvb\\.", "ve benzeri"),
        ("\\bdk\\.", "dakika"),
        ("\\bsn\\.", "saniye"),
        ("\\bDr\\.", "Doktor"),
    ]

    private static func numberToTurkish(_ n: Int) -> String {
        if n == 0 { return "sıfır" }
        if n < 0 { return "eksi \(numberToTurkish(-n))" }

        let ones = ["", "bir", "iki", "üç", "dört", "beş", "altı", "yedi", "sekiz", "dokuz"]
        let tens = ["", "on", "yirmi", "otuz", "kırk", "elli", "altmış", "yetmiş", "seksen", "doksan"]

        func underThousand(_ v: Int) -> String {
            var parts: [String] = []
            let h = v / 100
            let t = (v % 100) / 10
            let o = v % 10
            if h == 1 { parts.append("yüz") }
            else if h > 1 { parts.append("\(ones[h]) yüz") }
            if t > 0 { parts.append(tens[t]) }
            if o > 0 { parts.append(ones[o]) }
            return parts.joined(separator: " ")
        }

        var parts: [String] = []
        let millions = n / 1_000_000
        let thousands = (n % 1_000_000) / 1_000
        let rest = n % 1_000

        if millions > 0 { parts.append("\(underThousand(millions)) milyon") }
        if thousands == 1 { parts.append("bin") }
        else if thousands > 1 { parts.append("\(underThousand(thousands)) bin") }
        if rest > 0 { parts.append(underThousand(rest)) }
        return parts.joined(separator: " ")
    }

    static func normalize(_ raw: String) -> String {
        var out = raw
            .replacingOccurrences(of: "\u{201C}", with: "\"")
            .replacingOccurrences(of: "\u{201D}", with: "\"")
            .replacingOccurrences(of: "\u{2018}", with: "'")
            .replacingOccurrences(of: "\u{2019}", with: "'")
            .replacingOccurrences(of: "—", with: ", ")
            .replacingOccurrences(of: "–", with: ", ")
            .replacingOccurrences(of: "·", with: ", ")

        for (pattern, repl) in brandRules {
            if let regex = try? NSRegularExpression(pattern: pattern, options: [.caseInsensitive]) {
                let range = NSRange(out.startIndex..., in: out)
                out = regex.stringByReplacingMatches(in: out, options: [], range: range, withTemplate: repl)
            }
        }

        // Convert "%25" -> "yüzde yirmi beş"
        if let pctRegex = try? NSRegularExpression(pattern: "%(\\d{1,6})", options: []) {
            let matches = pctRegex.matches(in: out, options: [], range: NSRange(out.startIndex..., in: out)).reversed()
            for m in matches {
                if let numRange = Range(m.range(at: 1), in: out),
                   let fullRange = Range(m.range, in: out),
                   let val = Int(out[numRange]) {
                    out.replaceSubrange(fullRange, with: "yüzde \(numberToTurkish(val))")
                }
            }
        }

        // Convert decimals like "3,5" -> "üç virgül beş"
        if let decRegex = try? NSRegularExpression(pattern: "\\b(\\d{1,6}),(\\d{1,3})\\b", options: []) {
            let matches = decRegex.matches(in: out, options: [], range: NSRange(out.startIndex..., in: out)).reversed()
            for m in matches {
                if let intRange = Range(m.range(at: 1), in: out),
                   let fracRange = Range(m.range(at: 2), in: out),
                   let fullRange = Range(m.range, in: out),
                   let intVal = Int(out[intRange]),
                   let fracVal = Int(out[fracRange]) {
                    out.replaceSubrange(fullRange, with: "\(numberToTurkish(intVal)) virgül \(numberToTurkish(fracVal))")
                }
            }
        }

        // Convert standalone integers (0..999_999_999) into spoken Turkish words
        if let numRegex = try? NSRegularExpression(pattern: "\\b(\\d{1,9})\\b", options: []) {
            let matches = numRegex.matches(in: out, options: [], range: NSRange(out.startIndex..., in: out)).reversed()
            for m in matches {
                if let numRange = Range(m.range(at: 1), in: out),
                   let fullRange = Range(m.range, in: out),
                   let val = Int(out[numRange]) {
                    out.replaceSubrange(fullRange, with: numberToTurkish(val))
                }
            }
        }

        return out.replacingOccurrences(of: "\\s+", with: " ", options: .regularExpression)
            .trimmingCharacters(in: .whitespacesAndNewlines)
    }
}

// MARK: - On-Device 24 kHz Multilingual Neural TTS Engine (k2-fsa/sherpa-onnx + Supertonic-3 int8)
// 4 Distinct Natural Voices via verified `voice.bin` sorted order (F1..F5 = 0..4, M1..M5 = 5..9):
//   voice_1 -> sid 5 (M1: Warm Natural Male)
//   voice_2 -> sid 6 (M2: Deep Studio Male)
//   voice_3 -> sid 0 (F1: Clear Fluent Female)
//   voice_4 -> sid 1 (F2: Warm Conversational Female)
private final class SherpaSupertonicTtsEngine {
    private static let queue = DispatchQueue(label: "com.tahafirat.liravo.supertonic3", qos: .userInitiated)
    private static let cacheDir: URL = {
        let base = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first!
        let dir = base.appendingPathComponent("liravo_supertonic3_v1", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir
    }()
    private static let maxCacheBytes: Int64 = 150 * 1024 * 1024 // 150 MB LRU cap

    private static let stateLock = NSLock()
    private static var inFlightCallbacks: [String: [(URL?) -> Void]] = [:]

    #if canImport(SherpaOnnx)
    private static var ttsWrapper: SherpaOnnxOfflineTtsWrapper?
    private static var initAttempted = false

    private static func resolveSpeakerId(for voiceKey: String) -> Int {
        switch voiceKey.lowercased() {
        case "voice_2", "andrew": return 6 // M2 (Deep Studio Male)
        case "voice_3", "michael": return 0 // F1 (Clear Fluent Female)
        case "voice_4", "brian": return 1 // F2 (Warm Conversational Female)
        default: return 5 // M1 (Warm Natural Male)
        }
    }

    private static func resolveSupertonicLang(_ langCode: String) -> String {
        switch langCode.lowercased() {
        case "tr": return "tr"
        case "es": return "es"
        case "de": return "de"
        case "ja": return "ja"
        default: return "en"
        }
    }

    private static func ensureLoaded() -> SherpaOnnxOfflineTtsWrapper? {
        if let existing = ttsWrapper { return existing }
        if initAttempted { return nil }
        initAttempted = true

        let subdir = "public/tts-supertonic3"
        guard let dpUrl = Bundle.main.url(forResource: "duration_predictor.int8", withExtension: "onnx", subdirectory: subdir),
              let teUrl = Bundle.main.url(forResource: "text_encoder.int8", withExtension: "onnx", subdirectory: subdir),
              let veUrl = Bundle.main.url(forResource: "vector_estimator.int8", withExtension: "onnx", subdirectory: subdir),
              let vocUrl = Bundle.main.url(forResource: "vocoder.int8", withExtension: "onnx", subdirectory: subdir),
              let ttsJsonUrl = Bundle.main.url(forResource: "tts", withExtension: "json", subdirectory: subdir),
              let indexerUrl = Bundle.main.url(forResource: "unicode_indexer", withExtension: "bin", subdirectory: subdir),
              let voiceBinUrl = Bundle.main.url(forResource: "voice", withExtension: "bin", subdirectory: subdir) else {
            return nil
        }

        let supertonic = sherpaOnnxOfflineTtsSupertonicModelConfig(
            durationPredictor: dpUrl.path,
            textEncoder: teUrl.path,
            vectorEstimator: veUrl.path,
            vocoder: vocUrl.path,
            ttsJson: ttsJsonUrl.path,
            unicodeIndexer: indexerUrl.path,
            voiceStyle: voiceBinUrl.path
        )
        let modelConfig = sherpaOnnxOfflineTtsModelConfig(
            numThreads: 2,
            debug: 0,
            provider: "cpu",
            supertonic: supertonic
        )
        var ttsConfig = sherpaOnnxOfflineTtsConfig(
            model: modelConfig,
            maxNumSentences: 1,
            silenceScale: 0.25
        )
        let wrapper = SherpaOnnxOfflineTtsWrapper(config: &ttsConfig)
        ttsWrapper = wrapper
        return wrapper
    }

    private static func pruneCacheIfNeeded() {
        let fm = FileManager.default
        guard let urls = try? fm.contentsOfDirectory(
            at: cacheDir,
            includingPropertiesForKeys: [.fileSizeKey, .contentModificationDateKey],
            options: [.skipsHiddenFiles]
        ) else { return }

        var totalSize: Int64 = 0
        var entries: [(URL, Int64, Date)] = []
        for u in urls where u.pathExtension == "wav" {
            if let vals = try? u.resourceValues(forKeys: [.fileSizeKey, .contentModificationDateKey]) {
                let sz = Int64(vals.fileSize ?? 0)
                let dt = vals.contentModificationDate ?? Date.distantPast
                totalSize += sz
                entries.append((u, sz, dt))
            }
        }
        guard totalSize > maxCacheBytes else { return }
        entries.sort { $0.2 < $1.2 } // oldest first
        for (u, sz, _) in entries {
            try? fm.removeItem(at: u)
            totalSize -= sz
            if totalSize <= (maxCacheBytes * 3) / 4 { break }
        }
    }
    #endif

    private static func cacheUrl(lang: String, sid: Int, speedBucket: Int, normalized: String) -> (String, URL) {
        let payload = "st3_v1|\(lang)|\(sid)|\(speedBucket)|\(normalized)"
        let digest = SHA256.hash(data: Data(payload.utf8))
            .prefix(16)
            .map { String(format: "%02x", $0) }
            .joined()
        return (digest, cacheDir.appendingPathComponent("\(digest).wav"))
    }

    static func synthesizeWav(
        text: String,
        langCode: String,
        voiceKey: String,
        jsRate: Float,
        completion: @escaping (URL?) -> Void
    ) {
        #if canImport(SherpaOnnx)
        let clean = text.trimmingCharacters(in: .whitespacesAndNewlines)
        if clean.isEmpty {
            completion(nil)
            return
        }

        let superLang = resolveSupertonicLang(langCode)
        let sid = resolveSpeakerId(for: voiceKey)
        let prepared = superLang == "tr" ? TurkishTextNormalizer.normalize(clean) : clean
        // Supertonic-3 natural conversational speed calibration (1.02 baseline feels fluid in Turkish)
        let clampedRate = max(0.75, min(1.25, jsRate))
        let effectiveSpeed: Float = superLang == "tr"
            ? max(0.82, min(1.30, clampedRate * 1.04))
            : max(0.80, min(1.30, clampedRate))
        let speedBucket = Int(round(effectiveSpeed * 100.0))

        let (key, outUrl) = cacheUrl(lang: superLang, sid: sid, speedBucket: speedBucket, normalized: prepared)
        if FileManager.default.fileExists(atPath: outUrl.path),
           let attrs = try? FileManager.default.attributesOfItem(atPath: outUrl.path),
           let size = attrs[.size] as? Int, size > 1024 {
            try? FileManager.default.setAttributes([.modificationDate: Date()], ofItemAtPath: outUrl.path)
            completion(outUrl)
            return
        }

        stateLock.lock()
        if var existing = inFlightCallbacks[key] {
            existing.append(completion)
            inFlightCallbacks[key] = existing
            stateLock.unlock()
            return
        }
        inFlightCallbacks[key] = [completion]
        stateLock.unlock()

        queue.async {
            var resolvedUrl: URL? = nil
            if let tts = ensureLoaded() {
                let genConfig = SherpaOnnxGenerationConfigSwift(
                    silenceScale: 0.25,
                    speed: effectiveSpeed,
                    sid: sid,
                    numSteps: 5,
                    extra: ["lang": superLang]
                )
                let audio = tts.generateWithConfig(
                    text: prepared,
                    config: genConfig,
                    callback: nil,
                    arg: nil
                )
                if audio.n > 0 {
                    let tmpUrl = cacheDir.appendingPathComponent("\(key).tmp.wav")
                    try? FileManager.default.removeItem(at: tmpUrl)
                    if audio.save(filename: tmpUrl.path) == 1 {
                        try? FileManager.default.removeItem(at: outUrl)
                        if (try? FileManager.default.moveItem(at: tmpUrl, to: outUrl)) != nil {
                            resolvedUrl = outUrl
                            pruneCacheIfNeeded()
                        }
                    }
                }
            }

            stateLock.lock()
            let callbacks = inFlightCallbacks.removeValue(forKey: key) ?? []
            stateLock.unlock()
            for cb in callbacks {
                cb(resolvedUrl)
            }
        }
        #else
        completion(nil)
        #endif
    }
}

// MARK: - Microsoft Edge Neural TTS Client (4 Distinct Profiles: 2 Male + 2 Female + Disk Cache)
private final class EdgeNeuralTtsClient: NSObject {
    private static let trustedToken = "6A5AA1D4EAFF4E9FB37E23D68491D6F4"
    private static let edgeCopyright = "Copyright (C) Microsoft Corporation. All rights reserved."
    private static var clockOffsetSeconds: Double = 0

    private static let cacheDir: URL = {
        let base = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first!
        let dir = base.appendingPathComponent("liravo_tts_v3", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir
    }()

    private static func swapHalves(_ v: UInt32) -> UInt32 { (v << 16) | (v >> 16) }

    private static func swapTerm(_ word: UInt32, _ key: UInt32, _ sw: UInt32, _ ss: UInt32, _ sp: UInt32) -> UInt32 {
        let sum = (word &* key) &+ (swapHalves(word) &* sw)
        let prod = swapHalves(sum) &* ss
        return (swapHalves(prod) &* sp) &+ prod
    }

    private static func swapAndMultiply(_ value: UInt32, _ mults: [UInt32]) -> UInt32 {
        var v = value
        for m in mults { v = swapHalves(v) &* m }
        return v
    }

    private static func readUInt32LE(_ bytes: [UInt8], _ offset: Int) -> UInt32 {
        UInt32(bytes[offset])
            | (UInt32(bytes[offset + 1]) << 8)
            | (UInt32(bytes[offset + 2]) << 16)
            | (UInt32(bytes[offset + 3]) << 24)
    }

    private static func writeUInt32LE(_ val: UInt32) -> [UInt8] {
        [UInt8(val & 0xFF), UInt8((val >> 8) & 0xFF), UInt8((val >> 16) & 0xFF), UInt8((val >> 24) & 0xFF)]
    }

    private static func makeSecMsGecV2() -> String {
        let nowSec = floor(Date().timeIntervalSince1970 + clockOffsetSeconds)
        let ticks = Int64(nowSec) + 11644473600
        let rounded = ticks - (ticks % 300)
        let winTicks = rounded * 10000000
        let fullMsg = "\(edgeCopyright)\(winTicks)\(trustedToken)"
        let msgBytes = Array(fullMsg.utf8)
        let digest = Array(SHA256.hash(data: Data(msgBytes)))

        let firstKey = readUInt32LE(digest, 0) | 1
        let secondKey = readUInt32LE(digest, 4) | 1

        let paddedLen = ((msgBytes.count + 7) / 8) * 8
        var padded = msgBytes
        if padded.count < paddedLen {
            padded.append(contentsOf: repeatElement(0, count: paddedLen - padded.count))
        }

        let mixFirst: [UInt32] = [0xCF98B111, 0x87085B9F, 0x12CEB96D, 0x257E1D83]
        let mixSecond: [UInt32] = [0xA27416F5, 0xD38396FF, 0x7C932B89, 0xBFA49F69]

        var swapSum: UInt32 = 0
        var lastSwap: UInt32 = 0
        var mix: UInt32 = 0
        var mixSum: UInt32 = 0

        var off = 0
        while off < padded.count {
            let w1 = readUInt32LE(padded, off)
            let w2 = readUInt32LE(padded, off + 4)
            let s1 = swapTerm(w1, firstKey, 0xEF0569FB, 0x76F50F34, 0xC3EFEA97)
            lastSwap = swapTerm(w2, secondKey, 0xC31713DB, 0x1881CE3C, 0x35BD1EC9)
            swapSum = swapSum &+ s1 &+ lastSwap

            mix = swapAndMultiply((mix &+ w1) &* firstKey, mixFirst)
            mixSum = mixSum &+ mix
            mix = swapAndMultiply((mix &+ w2) &* secondKey, mixSecond)
            mixSum = mixSum &+ mix
            off += 8
        }

        var csBytes: [UInt8] = []
        csBytes.append(contentsOf: writeUInt32LE(lastSwap ^ mix))
        csBytes.append(contentsOf: writeUInt32LE(swapSum ^ mixSum))

        let csHex = csBytes.map { String(format: "%02X", $0) }.joined()
        let shaHex = digest.map { String(format: "%02X", $0) }.joined()
        return "\(csHex)-\(shaHex)"
    }

    private static func xmlEscape(_ s: String) -> String {
        s.replacingOccurrences(of: "&", with: "&amp;")
            .replacingOccurrences(of: "<", with: "&lt;")
            .replacingOccurrences(of: ">", with: "&gt;")
            .replacingOccurrences(of: "\"", with: "&quot;")
            .replacingOccurrences(of: "'", with: "&apos;")
    }

    static func resolveNeuralVoice(langCode: String, voiceKey: String) -> (voice: String, locale: String, pitch: String) {
        let vk = voiceKey.lowercased()
        let isVoice2 = (vk == "voice_2" || vk == "andrew")
        let isVoice3 = (vk == "voice_3" || vk == "michael")
        let isVoice4 = (vk == "voice_4" || vk == "brian")

        switch langCode.lowercased() {
        case "tr":
            if isVoice3 { return ("tr-TR-EmelNeural", "tr-TR", "+0Hz") }
            if isVoice4 { return ("tr-TR-EmelNeural", "tr-TR", "-3Hz") }
            if isVoice2 { return ("tr-TR-AhmetNeural", "tr-TR", "-4Hz") }
            return ("tr-TR-AhmetNeural", "tr-TR", "+0Hz")
        case "es":
            if isVoice3 { return ("es-ES-ElviraNeural", "es-ES", "+0Hz") }
            if isVoice4 { return ("es-MX-DaliaNeural", "es-MX", "+0Hz") }
            if isVoice2 { return ("es-MX-JorgeNeural", "es-MX", "+0Hz") }
            return ("es-ES-AlvaroNeural", "es-ES", "+0Hz")
        case "de":
            if isVoice3 { return ("de-DE-KatjaNeural", "de-DE", "+0Hz") }
            if isVoice4 { return ("de-DE-AmalaNeural", "de-DE", "+0Hz") }
            if isVoice2 { return ("de-DE-KillianNeural", "de-DE", "+0Hz") }
            return ("de-DE-ConradNeural", "de-DE", "+0Hz")
        case "ja":
            if isVoice3 || isVoice4 { return ("ja-JP-NanamiNeural", "ja-JP", isVoice4 ? "-2Hz" : "+0Hz") }
            return ("ja-JP-KeitaNeural", "ja-JP", isVoice2 ? "-2Hz" : "+0Hz")
        default:
            if isVoice3 { return ("en-US-AriaNeural", "en-US", "+0Hz") }
            if isVoice4 { return ("en-GB-SoniaNeural", "en-GB", "+0Hz") }
            if isVoice2 { return ("en-US-AndrewNeural", "en-US", "+0Hz") }
            return ("en-GB-RyanNeural", "en-GB", "+0Hz")
        }
    }

    static func cacheFileUrl(text: String, voice: String, ratePct: Int, pitch: String) -> URL {
        let key = "\(voice)|\(ratePct)|\(pitch)|\(text)"
        let digest = SHA256.hash(data: Data(key.utf8)).map { String(format: "%02x", $0) }.joined()
        return cacheDir.appendingPathComponent("\(digest).mp3")
    }

    private final class SynthesisState: @unchecked Sendable {
        let lock = NSLock()
        var audioBuffer = Data()
        var finished = false
    }

    static func synthesizeMp3(text: String, langCode: String, voiceKey: String, jsRate: Float, completion: @escaping (URL?) -> Void) {
        let cleanText = langCode.lowercased() == "tr" ? TurkishTextNormalizer.normalize(text) : text
        let (voiceName, locale, pitch) = resolveNeuralVoice(langCode: langCode, voiceKey: voiceKey)
        let clamped = max(0.75, min(1.25, jsRate))
        let ratePct = Int(round((clamped - 1.0) * 100.0))
        let rateStr = ratePct >= 0 ? "+\(ratePct)%" : "\(ratePct)%"

        let cachedUrl = cacheFileUrl(text: cleanText, voice: voiceName, ratePct: ratePct, pitch: pitch)
        if FileManager.default.fileExists(atPath: cachedUrl.path),
           let attrs = try? FileManager.default.attributesOfItem(atPath: cachedUrl.path),
           let size = attrs[.size] as? Int, size > 512 {
            completion(cachedUrl)
            return
        }

        let connId = UUID().uuidString.replacingOccurrences(of: "-", with: "").lowercased()
        let reqId = UUID().uuidString.replacingOccurrences(of: "-", with: "").lowercased()
        let gec = makeSecMsGecV2()
        let urlStr = "wss://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1?TrustedClientToken=\(trustedToken)&Sec-MS-GEC=\(gec)&Sec-MS-GEC-Version=2-143.0.3650.96&ConnectionId=\(connId)"
        guard let url = URL(string: urlStr) else {
            completion(nil)
            return
        }

        var request = URLRequest(url: url, timeoutInterval: 6.5)
        request.setValue("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0", forHTTPHeaderField: "User-Agent")
        request.setValue("chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold", forHTTPHeaderField: "Origin")

        let session = URLSession(configuration: .ephemeral)
        let ws = session.webSocketTask(with: request)
        ws.resume()

        let configJson = "{\"context\":{\"synthesis\":{\"audio\":{\"metadataoptions\":{\"sentenceBoundaryEnabled\":\"false\",\"wordBoundaryEnabled\":\"false\"},\"outputFormat\":\"audio-24khz-48kbitrate-mono-mp3\"}}}}"
        let configFrame = "Content-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n\(configJson)"

        let ssml = "<speak version=\"1.0\" xmlns=\"http://www.w3.org/2001/10/synthesis\" xml:lang=\"\(locale)\"><voice name=\"\(voiceName)\"><prosody pitch=\"\(pitch)\" rate=\"\(rateStr)\" volume=\"+0%\">\(xmlEscape(cleanText))</prosody></voice></speak>"
        let ssmlFrame = "X-RequestId:\(reqId)\r\nContent-Type:application/ssml+xml\r\nPath:ssml\r\n\r\n\(ssml)"

        let audioDelim = Data("Path:audio\r\n".utf8)
        let state = SynthesisState()

        func finish(_ outUrl: URL?) {
            state.lock.lock()
            if state.finished {
                state.lock.unlock()
                return
            }
            state.finished = true
            state.lock.unlock()
            ws.cancel(with: .normalClosure, reason: nil)
            session.invalidateAndCancel()
            completion(outUrl)
        }

        DispatchQueue.global(qos: .userInitiated).asyncAfter(deadline: .now() + 6.5) {
            finish(nil)
        }

        func receiveLoop() {
            ws.receive { result in
                switch result {
                case .failure:
                    finish(nil)
                case .success(let message):
                    switch message {
                    case .string(let txt):
                        if txt.contains("Path:turn.end") {
                            state.lock.lock()
                            let buf = state.audioBuffer
                            state.lock.unlock()
                            if buf.count > 512 {
                                do {
                                    try buf.write(to: cachedUrl, options: .atomic)
                                    finish(cachedUrl)
                                } catch {
                                    finish(nil)
                                }
                            } else {
                                finish(nil)
                            }
                            return
                        }
                    case .data(let bin):
                        if bin.count >= 2 {
                            let headerLen = (Int(bin[0]) << 8) | Int(bin[1])
                            let payloadStart = 2 + headerLen
                            if headerLen > 0, payloadStart < bin.count {
                                let headerData = bin.subdata(in: 2..<payloadStart)
                                if let headerStr = String(data: headerData, encoding: .utf8),
                                   headerStr.contains("Path:audio") {
                                    let chunk = bin.subdata(in: payloadStart..<bin.endIndex)
                                    state.lock.lock()
                                    state.audioBuffer.append(chunk)
                                    state.lock.unlock()
                                    break
                                }
                            }
                        }
                        if let range = bin.range(of: audioDelim) {
                            let chunk = bin.subdata(in: range.upperBound..<bin.endIndex)
                            state.lock.lock()
                            state.audioBuffer.append(chunk)
                            state.lock.unlock()
                        }
                    @unknown default:
                        break
                    }
                    receiveLoop()
                }
            }
        }

        ws.send(.string(configFrame)) { err in
            if err != nil {
                finish(nil)
                return
            }
            ws.send(.string(ssmlFrame)) { err2 in
                if err2 != nil {
                    finish(nil)
                    return
                }
                receiveLoop()
            }
        }
    }
}

// MARK: - Liravo Native Audio Plugin (4 Distinct 24 kHz Voices + Background Audio + Zero Double-Speed)
@objc(LiravoAudioPlugin)
public class LiravoAudioPlugin: CAPPlugin, CAPBridgedPlugin, AVAudioPlayerDelegate, AVSpeechSynthesizerDelegate {
    public let identifier = "LiravoAudioPlugin"
    public let jsName = "LiravoAudio"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "speakSteps", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise),
    ]

    private var audioPlayer: AVAudioPlayer?
    private let fallbackSynth = AVSpeechSynthesizer()
    private var activeCall: CAPPluginCall?
    private var activeSteps: [[String: Any]] = []
    private var currentStepIndex = 0
    private var activeVoiceKey = "voice_1"
    private var activeJsRate: Float = 0.98
    private var currentPauseMs: Double = 0
    private var sessionToken: Int = 0

    override public func load() {
        fallbackSynth.delegate = self
        LiravoAudioSessionCoordinator.shared.onStopPlayback = { [weak self] in
            DispatchQueue.main.async {
                self?.forceStopFromCoordinator()
            }
        }
    }

    private func forceStopFromCoordinator() {
        sessionToken += 1
        stopInternalPlayers()
        if let prev = activeCall {
            activeCall = nil
            prev.resolve(["completed": false])
        }
    }

    private func pickOfflineFallbackVoice(langCode: String, voiceKey: String) -> (AVSpeechSynthesisVoice?, Float) {
        let vk = voiceKey.lowercased()
        let wantsFemale = (vk == "voice_3" || vk == "voice_4" || vk == "michael" || vk == "brian")
        let prefix: String
        switch langCode.lowercased() {
        case "tr": prefix = "tr-TR"
        case "es": prefix = "es-ES"
        case "de": prefix = "de-DE"
        case "ja": prefix = "ja-JP"
        default: prefix = (vk == "voice_1" || vk == "voice_4" || vk == "george" || vk == "brian") ? "en-GB" : "en-US"
        }

        let matching = AVSpeechSynthesisVoice.speechVoices().filter {
            $0.language.lowercased().hasPrefix(prefix.lowercased()) ||
            $0.language.lowercased().hasPrefix(langCode.lowercased())
        }

        let preferred: [String]
        if langCode.lowercased() == "tr" {
            preferred = wantsFemale ? ["Yelda"] : ["Cem"]
        } else {
            preferred = wantsFemale
                ? ["Samantha", "Martha", "Serena", "Ava", "Zoe", "Allison"]
                : ["Daniel", "Arthur", "Oliver", "Evan", "Aaron", "Nathan"]
        }

        let sorted = matching.sorted { a, b in
            if a.quality.rawValue != b.quality.rawValue {
                return a.quality.rawValue > b.quality.rawValue
            }
            let aPref = preferred.contains(where: { a.name.localizedCaseInsensitiveContains($0) }) ? 0 : 1
            let bPref = preferred.contains(where: { b.name.localizedCaseInsensitiveContains($0) }) ? 0 : 1
            return aPref < bPref
        }

        return (sorted.first ?? AVSpeechSynthesisVoice(language: prefix), 1.0)
    }

    @objc func speakSteps(_ call: CAPPluginCall) {
        let steps = (call.getArray("steps") as? [[String: Any]]) ?? []
        let voiceKey = call.getString("voice") ?? "voice_1"
        let jsRate = call.getFloat("rate") ?? 0.98

        DispatchQueue.main.async {
            self.sessionToken += 1
            let token = self.sessionToken

            self.stopInternalPlayers()
            if let prev = self.activeCall {
                self.activeCall = nil
                prev.resolve(["completed": false])
            }

            if steps.isEmpty {
                call.resolve(["completed": false])
                return
            }

            LiravoAudioSessionCoordinator.shared.activatePlayback()
            self.activeCall = call
            self.activeSteps = steps
            self.currentStepIndex = 0
            self.activeVoiceKey = voiceKey
            self.activeJsRate = jsRate

            self.speakNextStep(expectedToken: token)
        }
    }

    private func stopInternalPlayers() {
        audioPlayer?.stop()
        audioPlayer?.delegate = nil
        audioPlayer = nil
        if fallbackSynth.isSpeaking || fallbackSynth.isPaused {
            fallbackSynth.stopSpeaking(at: .immediate)
        }
    }

    private func speakNextStep(expectedToken: Int) {
        guard expectedToken == self.sessionToken else { return }

        while self.currentStepIndex < self.activeSteps.count {
            let step = self.activeSteps[self.currentStepIndex]
            let text = (step["text"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            if !text.isEmpty {
                let lang = (step["lang"] as? String) ?? "en"
                self.currentPauseMs = (step["pauseAfterMs"] as? NSNumber)?.doubleValue ?? 0

                // Pre-fetch next step in parallel while current step synthesizes/plays
                if self.currentStepIndex + 1 < self.activeSteps.count {
                    let nextStep = self.activeSteps[self.currentStepIndex + 1]
                    let nextText = (nextStep["text"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
                    let nextLang = (nextStep["lang"] as? String) ?? "en"
                    if !nextText.isEmpty {
                        if nextLang.lowercased() == "tr" {
                            SherpaSupertonicTtsEngine.synthesizeWav(
                                text: nextText,
                                langCode: nextLang,
                                voiceKey: self.activeVoiceKey,
                                jsRate: self.activeJsRate
                            ) { _ in }
                        } else {
                            EdgeNeuralTtsClient.synthesizeMp3(
                                text: nextText,
                                langCode: nextLang,
                                voiceKey: self.activeVoiceKey,
                                jsRate: self.activeJsRate
                            ) { _ in }
                        }
                    }
                }

                let playOrFallback: (URL?) -> Void = { [weak self] audioUrl in
                    DispatchQueue.main.async {
                        guard let self = self, expectedToken == self.sessionToken else { return }
                        if let audioUrl = audioUrl, let player = try? AVAudioPlayer(contentsOf: audioUrl) {
                            self.audioPlayer = player
                            player.delegate = self
                            // Speed is ALREADY applied natively by Supertonic-3 / Edge SSML (no double-scaling!)
                            player.enableRate = false
                            player.prepareToPlay()
                            if player.play() {
                                return
                            }
                        }
                        // Last-resort offline fallback: AVSpeechSynthesizer (natural pitch 1.0)
                        let (voice, pitch) = self.pickOfflineFallbackVoice(langCode: lang, voiceKey: self.activeVoiceKey)
                        let speechText = lang.lowercased() == "tr" ? TurkishTextNormalizer.normalize(text) : text
                        let utterance = AVSpeechUtterance(string: speechText)
                        utterance.voice = voice
                        let clamped = max(0.75, min(1.25, self.activeJsRate))
                        utterance.rate = max(0.38, min(0.58, AVSpeechUtteranceDefaultSpeechRate * (0.88 + (clamped - 0.75) * 0.42)))
                        utterance.pitchMultiplier = pitch
                        utterance.postUtteranceDelay = min(0.6, max(0.0, self.currentPauseMs / 1000.0))
                        self.fallbackSynth.speak(utterance)
                    }
                }

                if lang.lowercased() == "tr" {
                    // Primary Turkish: 100% On-Device 24 kHz Supertonic-3 (4 distinct natural male & female voices)
                    SherpaSupertonicTtsEngine.synthesizeWav(
                        text: text,
                        langCode: "tr",
                        voiceKey: self.activeVoiceKey,
                        jsRate: self.activeJsRate
                    ) { wavUrl in
                        if let wavUrl = wavUrl {
                            playOrFallback(wavUrl)
                        } else {
                            EdgeNeuralTtsClient.synthesizeMp3(
                                text: text,
                                langCode: "tr",
                                voiceKey: self.activeVoiceKey,
                                jsRate: self.activeJsRate
                            ) { mp3Url in
                                playOrFallback(mp3Url)
                            }
                        }
                    }
                } else {
                    // Foreign Languages: Edge Neural online (4 voices) -> On-Device Supertonic-3 24 kHz offline -> AVSpeech
                    EdgeNeuralTtsClient.synthesizeMp3(
                        text: text,
                        langCode: lang,
                        voiceKey: self.activeVoiceKey,
                        jsRate: self.activeJsRate
                    ) { mp3Url in
                        if let mp3Url = mp3Url {
                            playOrFallback(mp3Url)
                        } else {
                            SherpaSupertonicTtsEngine.synthesizeWav(
                                text: text,
                                langCode: lang,
                                voiceKey: self.activeVoiceKey,
                                jsRate: self.activeJsRate
                            ) { wavUrl in
                                playOrFallback(wavUrl)
                            }
                        }
                    }
                }
                return
            }
            self.currentStepIndex += 1
        }

        if let call = self.activeCall {
            self.activeCall = nil
            call.resolve(["completed": true])
        }
    }

    private func advanceAfterStep(expectedToken: Int) {
        guard expectedToken == self.sessionToken, self.activeCall != nil else { return }
        let delaySec = min(0.65, max(0.0, self.currentPauseMs / 1000.0))
        self.currentStepIndex += 1
        if delaySec > 0.02 {
            DispatchQueue.main.asyncAfter(deadline: .now() + delaySec) { [weak self] in
                self?.speakNextStep(expectedToken: expectedToken)
            }
        } else {
            self.speakNextStep(expectedToken: expectedToken)
        }
    }

    public func audioPlayerDidFinishPlaying(_ player: AVAudioPlayer, successfully flag: Bool) {
        DispatchQueue.main.async {
            let token = self.sessionToken
            self.audioPlayer = nil
            self.advanceAfterStep(expectedToken: token)
        }
    }

    public func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
        DispatchQueue.main.async {
            let token = self.sessionToken
            self.currentPauseMs = 0
            self.advanceAfterStep(expectedToken: token)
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

    @objc func stop(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.forceStopFromCoordinator()
            call.resolve()
        }
    }
}

// MARK: - Native iOS Live Speech Recognition Plugin (SFSpeechRecognizer + AVAudioEngine + RMS + Confidence)
@objc(LiravoSpeechPlugin)
public class LiravoSpeechPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "LiravoSpeechPlugin"
    public let jsName = "LiravoSpeech"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "isAvailable", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "startListening", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stopListening", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "cancelListening", returnType: CAPPluginReturnPromise),
    ]

    private var audioEngine: AVAudioEngine?
    private var recognitionRequest: SFSpeechAudioBufferRecognitionRequest?
    private var recognitionTask: SFSpeechRecognitionTask?
    private var speechRecognizer: SFSpeechRecognizer?

    private var silenceTimer: DispatchWorkItem?
    private var finalizeFallbackTimer: DispatchWorkItem?
    private var listeningActive = false
    private var hasDeliveredFinal = false
    private var latestTranscript = ""
    private var latestSegments: [[String: Any]] = []
    private var sessionStartedAt: Date = Date()
    private var lastLevelEmitAt: TimeInterval = 0
    private var autoStopSilenceSec: Double = 1.9

    override public func load() {
        LiravoAudioSessionCoordinator.shared.onStopRecording = { [weak self] in
            DispatchQueue.main.async {
                self?.teardown(emitFinal: false)
            }
        }
    }

    private func mapLocale(_ langCode: String) -> String {
        switch langCode.lowercased() {
        case "tr", "tr-tr": return "tr-TR"
        case "es", "es-es": return "es-ES"
        case "de", "de-de": return "de-DE"
        case "ja", "ja-jp": return "ja-JP"
        default: return "en-US"
        }
    }

    @objc func isAvailable(_ call: CAPPluginCall) {
        let recognizer = SFSpeechRecognizer(locale: Locale(identifier: "en-US"))
        let speechStatus = SFSpeechRecognizer.authorizationStatus()
        let micPermission = AVAudioSession.sharedInstance().recordPermission
        call.resolve([
            "available": recognizer?.isAvailable ?? false,
            "authorized": speechStatus == .authorized && micPermission == .granted,
        ])
    }

    @objc func startListening(_ call: CAPPluginCall) {
        let lang = call.getString("lang") ?? "en-US"
        let contextualStrings = (call.getArray("contextualStrings") as? [String]) ?? []
        let silenceMs = call.getInt("autoStopSilenceMs") ?? 1900
        self.autoStopSilenceSec = max(0.9, min(4.5, Double(silenceMs) / 1000.0))

        requestPermissions { [weak self] granted, reason in
            DispatchQueue.main.async {
                guard let self = self else { return }
                if !granted {
                    call.resolve(["started": false, "error": reason ?? "Mikrofon veya konuşma izni verilmedi."])
                    return
                }
                let errMsg = self.beginRecognition(localeId: self.mapLocale(lang), contextualStrings: contextualStrings)
                if let errMsg = errMsg {
                    call.resolve(["started": false, "error": errMsg])
                } else {
                    call.resolve(["started": true])
                }
            }
        }
    }

    @objc func stopListening(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.finishGracefully()
            call.resolve()
        }
    }

    @objc func cancelListening(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.teardown(emitFinal: false)
            call.resolve()
        }
    }

    private func requestPermissions(completion: @escaping (Bool, String?) -> Void) {
        let checkMic: () -> Void = {
            switch AVAudioSession.sharedInstance().recordPermission {
            case .granted:
                completion(true, nil)
            case .denied:
                completion(false, "Mikrofon izni kapalı. iOS Ayarlar > Liravo üzerinden açabilirsin.")
            case .undetermined:
                AVAudioSession.sharedInstance().requestRecordPermission { micOk in
                    completion(micOk, micOk ? nil : "Mikrofon izni reddedildi.")
                }
            @unknown default:
                completion(false, "Mikrofon izni alınamadı.")
            }
        }

        switch SFSpeechRecognizer.authorizationStatus() {
        case .authorized:
            checkMic()
        case .denied, .restricted:
            completion(false, "Konuşma tanıma izni kapalı. iOS Ayarlar > Liravo üzerinden açabilirsin.")
        case .notDetermined:
            SFSpeechRecognizer.requestAuthorization { status in
                if status == .authorized {
                    checkMic()
                } else {
                    completion(false, "Konuşma tanıma izni reddedildi.")
                }
            }
        @unknown default:
            completion(false, "Konuşma tanıma izni alınamadı.")
        }
    }

    private func beginRecognition(localeId: String, contextualStrings: [String]) -> String? {
        teardown(emitFinal: false)

        guard let recognizer = SFSpeechRecognizer(locale: Locale(identifier: localeId)), recognizer.isAvailable else {
            return "Bu dil için konuşma tanıma şu an kullanılamıyor."
        }
        self.speechRecognizer = recognizer

        do {
            try LiravoAudioSessionCoordinator.shared.activateRecording()
        } catch {
            return "Ses oturumu başlatılamadı."
        }

        let engine = AVAudioEngine()
        let request = SFSpeechAudioBufferRecognitionRequest()
        request.shouldReportPartialResults = true
        request.taskHint = .dictation
        if #available(iOS 16.0, *) {
            request.addsPunctuation = true
        }
        if !contextualStrings.isEmpty {
            request.contextualStrings = Array(contextualStrings.prefix(40))
        }

        self.audioEngine = engine
        self.recognitionRequest = request
        self.listeningActive = true
        self.hasDeliveredFinal = false
        self.latestTranscript = ""
        self.latestSegments = []
        self.sessionStartedAt = Date()
        self.lastLevelEmitAt = 0

        let inputNode = engine.inputNode
        let format = inputNode.outputFormat(forBus: 0)
        inputNode.removeTap(onBus: 0)
        inputNode.installTap(onBus: 0, bufferSize: 1024, format: format) { [weak self] buffer, _ in
            guard let self = self else { return }
            self.recognitionRequest?.append(buffer)
            self.emitAudioLevelIfNeeded(buffer: buffer)
        }

        engine.prepare()
        do {
            try engine.start()
        } catch {
            teardown(emitFinal: false)
            return "Mikrofon başlatılamadı."
        }

        self.recognitionTask = recognizer.recognitionTask(with: request) { [weak self] result, error in
            DispatchQueue.main.async {
                guard let self = self else { return }
                if let result = result {
                    let text = result.bestTranscription.formattedString.trimmingCharacters(in: .whitespacesAndNewlines)
                    let segs = self.extractSegments(result.bestTranscription.segments)
                    if !text.isEmpty {
                        self.latestTranscript = text
                        self.latestSegments = segs
                        self.notifyListeners("speechPartial", data: [
                            "transcript": text,
                            "segments": segs,
                        ])
                        self.armSilenceTimer()
                    }
                    if result.isFinal {
                        self.teardown(emitFinal: true)
                        return
                    }
                }
                if let error = error {
                    if !self.latestTranscript.isEmpty {
                        self.teardown(emitFinal: true)
                    } else {
                        self.notifyListeners("speechError", data: ["message": error.localizedDescription])
                        self.teardown(emitFinal: false)
                    }
                }
            }
        }

        return nil
    }

    private func extractSegments(_ segments: [SFTranscriptionSegment]) -> [[String: Any]] {
        segments.map { seg in
            [
                "text": seg.substring,
                "confidence": Double(seg.confidence),
                "timestampSec": seg.timestamp,
                "durationSec": seg.duration,
            ]
        }
    }

    private func emitAudioLevelIfNeeded(buffer: AVAudioPCMBuffer) {
        let now = CACurrentMediaTime()
        if now - lastLevelEmitAt < 0.05 { return } // ~20 Hz smooth UI wave
        lastLevelEmitAt = now

        guard let channelData = buffer.floatChannelData?[0] else { return }
        let frameCount = Int(buffer.frameLength)
        if frameCount == 0 { return }

        var sumSquares: Float = 0
        for i in 0..<frameCount {
            let s = channelData[i]
            sumSquares += s * s
        }
        let rms = sqrt(sumSquares / Float(frameCount))
        let db = 20.0 * log10(max(rms, 1e-6))
        // Map -52 dB .. -8 dB -> 0.0 .. 1.0
        let normalized = max(0.0, min(1.0, (db + 52.0) / 44.0))
        DispatchQueue.main.async { [weak self] in
            guard let self = self, self.listeningActive else { return }
            self.notifyListeners("speechLevel", data: ["level": Double(normalized)])
        }
    }

    private func armSilenceTimer() {
        silenceTimer?.cancel()
        let item = DispatchWorkItem { [weak self] in
            self?.finishGracefully()
        }
        silenceTimer = item
        DispatchQueue.main.asyncAfter(deadline: .now() + autoStopSilenceSec, execute: item)
    }

    private func finishGracefully() {
        guard listeningActive else { return }
        silenceTimer?.cancel()
        silenceTimer = nil

        if let engine = audioEngine {
            engine.inputNode.removeTap(onBus: 0)
            if engine.isRunning { engine.stop() }
        }
        recognitionRequest?.endAudio()

        // Allow Apple's recognizer up to 450ms to flush the final confidence-scored transcription
        finalizeFallbackTimer?.cancel()
        let fallback = DispatchWorkItem { [weak self] in
            self?.teardown(emitFinal: true)
        }
        finalizeFallbackTimer = fallback
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.45, execute: fallback)
    }

    private func computeFinalPayload() -> [String: Any] {
        let text = latestTranscript.trimmingCharacters(in: .whitespacesAndNewlines)
        let wallDuration = max(0.5, Date().timeIntervalSince(sessionStartedAt))

        var confValues: [Double] = []
        var pauseCount = 0
        var prevEnd: Double? = nil
        var firstTs: Double? = nil
        var lastEnd: Double? = nil

        for seg in latestSegments {
            let conf = (seg["confidence"] as? Double) ?? 0
            if conf > 0.01 { confValues.append(conf) }
            let ts = (seg["timestampSec"] as? Double) ?? 0
            let dur = (seg["durationSec"] as? Double) ?? 0
            if firstTs == nil { firstTs = ts }
            let end = ts + dur
            if let pe = prevEnd, ts - pe >= 0.6 {
                pauseCount += 1
            }
            prevEnd = end
            lastEnd = end
        }

        let spokenDuration: Double
        if let f = firstTs, let l = lastEnd, l > f + 0.2 {
            spokenDuration = max(0.45, l - f)
        } else {
            spokenDuration = wallDuration
        }

        let words = text.split { $0.isWhitespace }.count
        let wpm = words > 0 ? min(240, max(20, Int(round((Double(words) / spokenDuration) * 60.0)))) : 0
        let avgConfPct: Int
        if !confValues.isEmpty {
            let mean = confValues.reduce(0, +) / Double(confValues.count)
            avgConfPct = min(99, max(45, Int(round(mean * 100.0))))
        } else {
            avgConfPct = text.isEmpty ? 0 : 88
        }

        return [
            "transcript": text,
            "segments": latestSegments,
            "durationSec": spokenDuration,
            "avgConfidence": avgConfPct,
            "wpm": wpm,
            "pauseCount": pauseCount,
            "source": "native-ios",
        ]
    }

    private func teardown(emitFinal: Bool) {
        silenceTimer?.cancel()
        silenceTimer = nil
        finalizeFallbackTimer?.cancel()
        finalizeFallbackTimer = nil

        let shouldEmit = emitFinal && !hasDeliveredFinal && !latestTranscript.isEmpty
        if shouldEmit {
            hasDeliveredFinal = true
            let payload = computeFinalPayload()
            notifyListeners("speechFinal", data: payload)
        }

        listeningActive = false
        if let engine = audioEngine {
            engine.inputNode.removeTap(onBus: 0)
            if engine.isRunning { engine.stop() }
        }
        audioEngine = nil
        recognitionRequest?.endAudio()
        recognitionRequest = nil
        recognitionTask?.cancel()
        recognitionTask = nil
        speechRecognizer = nil

        LiravoAudioSessionCoordinator.shared.deactivateRecordingAndRestorePlayback()
    }
}
