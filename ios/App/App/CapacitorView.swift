import SwiftUI
import UIKit
import WebKit
import Capacitor
import AVFoundation
import Speech
import CryptoKit
import Network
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

    /// Lightweight cleaner for native Istanbul broadcast neural voices (`tr-TR-AhmetNeural` / `tr-TR-EmelNeural`).
    /// Keeps Turkish numbers, dates and suffixes (`2026'da`, `%25`) intact so Microsoft's native Turkish grammar handles them naturally!
    static func normalizeForBroadcast(_ raw: String) -> String {
        var out = raw
            .replacingOccurrences(of: "\u{201C}", with: "\"")
            .replacingOccurrences(of: "\u{201D}", with: "\"")
            .replacingOccurrences(of: "\u{2018}", with: "'")
            .replacingOccurrences(of: "\u{2019}", with: "'")
            .replacingOccurrences(of: "—", with: ", ")
            .replacingOccurrences(of: "–", with: ", ")
            .replacingOccurrences(of: "·", with: ", ")

        let lightAcronyms: [(String, String)] = [
            ("\\bWi-?Fi\\b", "Vayfay"),
            ("\\bPDF\\b", "Pidiyef"),
            ("\\bAI\\b", "Eyay"),
            ("\\bOpenAI\\b", "Opın Eyay"),
            ("\\bChatGPT\\b", "Çet Cipiti"),
        ]
        for (pattern, repl) in lightAcronyms {
            if let regex = try? NSRegularExpression(pattern: pattern, options: [.caseInsensitive]) {
                let range = NSRange(out.startIndex..., in: out)
                out = regex.stringByReplacingMatches(in: out, options: [], range: range, withTemplate: repl)
            }
        }
        return out.replacingOccurrences(of: "\\s+", with: " ", options: .regularExpression)
            .trimmingCharacters(in: .whitespacesAndNewlines)
    }
}

// MARK: - High-Precision Turkish IPA Phonemizer for Canora Turkish (Kokoro-82M)
// Matches `empiriolabsai/canora-turkish` (`espeak-ng -v tr` + Kokoro affricate ligatures + primary Turkish stress `ˈ`).
private enum CanoraTurkishPhonemizer {
    private static let trLocale = Locale(identifier: "tr_TR")
    private static let vowels: Set<Character> = ["a", "e", "ı", "i", "o", "ö", "u", "ü", "â", "î", "û"]
    private static let frontVowels: Set<Character> = ["e", "i", "ö", "ü", "î", "û"]
    private static let eLoweringCodas: Set<Character> = ["r", "n", "m", "l"]

    // High-frequency Turkish words with non-final primary stress (syllable index from 0)
    private static let irregularStressSyllable: [String: Int] = [
        "şimdi": 0, "sonra": 0, "yalnız": 0, "sadece": 0, "nasıl": 0, "neden": 0,
        "nerede": 0, "nereye": 0, "nereden": 0, "niçin": 0, "ancak": 0, "çünkü": 0,
        "belki": 0, "burada": 0, "şurada": 0, "orada": 0, "elbette": 1, "yeniden": 0,
        "böyle": 0, "şöyle": 0, "öyle": 0, "haydi": 0, "artık": 0, "henüz": 0,
        "zaten": 0, "hemen": 0, "sanki": 0, "hatta": 0, "ayrıca": 0, "örneğin": 0,
        "türkiye": 0, "istanbul": 1, "ankara": 0, "izmir": 0, "avrupa": 1, "amerika": 1,
        "londra": 0, "paris": 0, "tokyo": 0, "beraber": 1, "merhaba": 0, "günaydın": 1,
    ]
    private static let unstressedWords: Set<String> = [
        "ve", "de", "da", "ki", "mi", "mı", "mu", "mü", "ile", "bir", "bu", "şu", "o", "ne", "ya", "en",
    ]
    private static let unstressedSuffixes: [String] = [
        "miyor", "mıyor", "muyor", "müyor", "madı", "medi", "maz", "mez",
        "dir", "dır", "dur", "dür", "tir", "tır", "tur", "tür", "ken",
    ]

    private static func isVowel(_ ch: Character?) -> Bool {
        guard let ch else { return false }
        return vowels.contains(ch)
    }

    private static func isConsonant(_ ch: Character?) -> Bool {
        guard let ch else { return false }
        return ch.isLetter && !vowels.contains(ch)
    }

    /// Computes syllable start character indices in a Turkish word.
    private static func syllableStarts(in chars: [Character]) -> [Int] {
        var vowelIdxs: [Int] = []
        for (idx, ch) in chars.enumerated() where vowels.contains(ch) {
            vowelIdxs.append(idx)
        }
        if vowelIdxs.count <= 1 { return vowelIdxs.isEmpty ? [] : [0] }
        var starts: [Int] = [0]
        for k in 1..<vowelIdxs.count {
            let prevV = vowelIdxs[k - 1]
            let currV = vowelIdxs[k]
            let gap = currV - prevV - 1
            if gap == 0 {
                starts.append(currV)
            } else {
                // Turkish maximal onset: single consonant before vowel starts the new syllable
                starts.append(currV - 1)
            }
        }
        return starts
    }

    private static func stressSyllableIndex(for lowerWord: String, syllableCount: Int) -> Int? {
        if syllableCount <= 1 || unstressedWords.contains(lowerWord) { return nil }
        if let fixed = irregularStressSyllable[lowerWord], fixed < syllableCount {
            return fixed
        }
        for sfx in unstressedSuffixes {
            if lowerWord.count > sfx.count + 2 && lowerWord.hasSuffix(sfx) {
                return max(0, syllableCount - 2)
            }
        }
        return syllableCount - 1
    }

    private static func phonemizeWord(_ rawWord: String) -> String {
        let lower = rawWord.lowercased(with: trLocale)
            .replacingOccurrences(of: "'", with: "")
            .replacingOccurrences(of: "\u{2019}", with: "")
        let chars = Array(lower)
        if chars.isEmpty { return "" }

        let starts = syllableStarts(in: chars)
        let stressSyl = stressSyllableIndex(for: lower, syllableCount: starts.count)
        let stressCharIdx: Int? = stressSyl.flatMap { $0 < starts.count ? starts[$0] : nil }
        let lastVowelIdx = chars.lastIndex(where: { vowels.contains($0) })

        var out = ""
        for i in 0..<chars.count {
            if let sIdx = stressCharIdx, i == sIdx {
                out.append("\u{02C8}") // ˈ primary stress (Kokoro ID 156)
            }
            let ch = chars[i]
            let prev: Character? = i > 0 ? chars[i - 1] : nil
            let next: Character? = i + 1 < chars.count ? chars[i + 1] : nil
            let next2: Character? = i + 2 < chars.count ? chars[i + 2] : nil
            let isFinalOrClosed = (i == lastVowelIdx && next == nil) || (isConsonant(next) && isConsonant(next2))

            switch ch {
            case "a", "â":
                out.append("a")
            case "e":
                if let n = next, eLoweringCodas.contains(n), (next2 == nil || isConsonant(next2)) {
                    out.append("\u{00E6}") // æ (e.g. gel, ben, merhaba)
                } else {
                    out.append(isFinalOrClosed ? "\u{025B}" : "e") // ɛ vs e
                }
            case "ı":
                out.append("\u{026F}") // ɯ
            case "i", "î":
                out.append(isFinalOrClosed ? "\u{026A}" : "i") // ɪ vs i
            case "o", "ô":
                out.append(isFinalOrClosed ? "\u{0254}" : "o") // ɔ vs o
            case "ö":
                out.append("\u{0153}") // œ
            case "u", "û":
                out.append(isFinalOrClosed ? "\u{028A}" : "u") // ʊ vs u
            case "ü":
                out.append("y") // Kokoro vocab uses `y` (ID 67) for Turkish ü
            case "b": out.append("b")
            case "c": out.append("\u{02A4}") // ʤ Kokoro single-symbol ligature (ID 82)
            case "ç": out.append("\u{02A7}") // ʧ Kokoro single-symbol ligature (ID 133)
            case "d": out.append("d")
            case "f": out.append("f")
            case "g":
                let pal = (next.map { frontVowels.contains($0) } ?? false) || (prev.map { frontVowels.contains($0) } ?? false)
                out.append(pal ? "\u{025F}" : "\u{0261}") // ɟ vs ɡ
            case "ğ":
                if prev == "e" || prev == "i" { out.append("j") } else { out.append("\u{02D0}") } // j or ː
            case "h": out.append("h")
            case "j": out.append("\u{0292}") // ʒ
            case "k":
                let pal = (next.map { frontVowels.contains($0) } ?? false) || (prev.map { frontVowels.contains($0) } ?? false)
                out.append(pal ? "c" : "k")
            case "l": out.append("l") // Canora SYMBOL_MAP maps ɫ/ʎ -> l
            case "m": out.append("m")
            case "n": out.append("n")
            case "p": out.append("p")
            case "q": out.append("k")
            case "r":
                out.append((isVowel(prev) && isVowel(next)) ? "\u{027E}" : "r") // ɾ intervocalic flap
            case "s": out.append("s")
            case "ş": out.append("\u{0283}") // ʃ
            case "t": out.append("t")
            case "v", "w": out.append("v")
            case "x": out.append("ks")
            case "y": out.append("j")
            case "z": out.append("z")
            default:
                break
            }
        }
        return out
    }

    static func phonemizeToCodepoints(_ rawText: String, allowedCodepoints: Set<Int32>) -> [[Int32]] {
        let normalized = TurkishTextNormalizer.normalize(rawText)
        if normalized.isEmpty { return [] }
        var ipa = ""
        var word = ""
        func flush() {
            if !word.isEmpty {
                ipa.append(phonemizeWord(word))
                word = ""
            }
        }
        for ch in normalized {
            if ch.isLetter || ch == "'" || ch == "\u{2019}" {
                word.append(ch)
            } else {
                flush()
                if ch.isWhitespace {
                    if ipa.last != " " { ipa.append(" ") }
                } else if ",.!?;:\u{2014}\u{2026}".contains(ch) {
                    ipa.append(ch)
                } else if ch == "-" {
                    if ipa.last != " " { ipa.append(" ") }
                }
            }
        }
        flush()
        let cleaned = ipa.trimmingCharacters(in: .whitespacesAndNewlines)
        let cps = cleaned.unicodeScalars.compactMap { scalar -> Int32? in
            let code = Int32(scalar.value)
            return allowedCodepoints.isEmpty || allowedCodepoints.contains(code) ? code : nil
        }
        return cps.isEmpty ? [] : [cps]
    }
}

// MARK: - On-Device Studio Turkish Engine (Canora Turkish Kokoro-82M int8 — 4 Distinct Voices, Zero Internet!)
private final class CanoraOfflineTurkishEngine {
    private static let queue = DispatchQueue(label: "com.tahafirat.liravo.canora-tr", qos: .userInitiated)
    private static let cacheDir: URL = {
        let base = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first!
        let dir = base.appendingPathComponent("liravo_canora_tr_v1", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir
    }()

    private static let stateLock = NSLock()
    private static var inFlightCallbacks: [String: [(URL?) -> Void]] = [:]

    #if canImport(SherpaOnnx)
    private static var wrapper: SherpaOnnxOfflineTtsWrapper?
    private static var allowedTokens: Set<Int32> = []
    private static var attemptedLoad = false

    private static func loadTokensSet(from tokensPath: String) -> Set<Int32> {
        guard let content = try? String(contentsOfFile: tokensPath, encoding: .utf8) else { return [] }
        var set = Set<Int32>()
        for line in content.split(separator: "\n", omittingEmptySubsequences: false) {
            let trimmed = line.trimmingCharacters(in: .whitespaces)
            if trimmed.isEmpty { continue }
            // Sherpa Kokoro space token line is "  16" (numeric-only after trimming whitespace)
            if Int(trimmed) != nil {
                set.insert(Int32(0x20))
                continue
            }
            guard let lastSpace = line.lastIndex(of: " ") else { continue }
            let symbolPart = String(line[..<lastSpace])
            if symbolPart.unicodeScalars.count == 1, let first = symbolPart.unicodeScalars.first {
                set.insert(Int32(first.value))
            }
        }
        return set
    }

    private static func ensureLoaded() -> (SherpaOnnxOfflineTtsWrapper, Set<Int32>)? {
        if let w = wrapper { return (w, allowedTokens) }
        if attemptedLoad { return nil }
        attemptedLoad = true

        let subdir = "public/tts-tr"
        guard let modelUrl = Bundle.main.url(forResource: "canora_tr", withExtension: "onnx", subdirectory: subdir),
              let voicesUrl = Bundle.main.url(forResource: "canora_voices", withExtension: "bin", subdirectory: subdir),
              let tokensUrl = Bundle.main.url(forResource: "canora_tokens", withExtension: "txt", subdirectory: subdir) else {
            return nil
        }

        let tokenSet = loadTokensSet(from: tokensUrl.path)
        let kokoro = sherpaOnnxOfflineTtsKokoroModelConfig(
            model: modelUrl.path,
            voices: voicesUrl.path,
            tokens: tokensUrl.path,
            lengthScale: 1.0,
            lang: "tr"
        )
        let modelConfig = sherpaOnnxOfflineTtsModelConfig(
            kokoro: kokoro,
            numThreads: 2,
            debug: 0,
            provider: "cpu"
        )
        var ttsConfig = sherpaOnnxOfflineTtsConfig(
            model: modelConfig,
            maxNumSentences: 1,
            silenceScale: 0.22
        )
        let w = SherpaOnnxOfflineTtsWrapper(config: &ttsConfig)
        wrapper = w
        allowedTokens = tokenSet
        return (w, tokenSet)
    }
    #endif

    static func clearCache() -> Int64 {
        let fm = FileManager.default
        guard let urls = try? fm.contentsOfDirectory(at: cacheDir, includingPropertiesForKeys: [.fileSizeKey]) else { return 0 }
        var freed: Int64 = 0
        for u in urls {
            if let sz = try? u.resourceValues(forKeys: [.fileSizeKey]).fileSize {
                freed += Int64(sz)
            }
            try? fm.removeItem(at: u)
        }
        return freed
    }

    /// Maps UI voice preset (`voice_1..voice_4`) to one of the 4 distinct packed Canora Kokoro speakers.
    private static func resolveSpeaker(_ voiceKey: String) -> (sid: Int, speedMul: Float) {
        switch voiceKey.lowercased() {
        case "voice_2", "andrew": return (1, 1.00) // elif (100% clear studio female)
        case "voice_3", "michael": return (2, 0.94) // emre_deep (85% emre + 15% elif, deeper steady pace)
        case "voice_4", "brian": return (3, 0.93) // elif_calm (85% elif + 15% emre, calm narrator pace)
        default: return (0, 1.00) // emre (100% warm studio male)
        }
    }

    static func synthesizeWav(text: String, voiceKey: String, jsRate: Float, completion: @escaping (URL?) -> Void) {
        #if canImport(SherpaOnnx)
        let clean = text.trimmingCharacters(in: .whitespacesAndNewlines)
        if clean.isEmpty { completion(nil); return }
        let (sid, speedMul) = resolveSpeaker(voiceKey)
        let effectiveSpeed = max(0.78, min(1.24, jsRate * speedMul))
        let speedBucket = Int(round(effectiveSpeed * 100.0))
        let norm = TurkishTextNormalizer.normalize(clean)
        let digest = SHA256.hash(data: Data("canora_tr_v1|\(sid)|\(speedBucket)|\(norm)".utf8))
            .prefix(16).map { String(format: "%02x", $0) }.joined()
        let outUrl = cacheDir.appendingPathComponent("\(digest).wav")

        if FileManager.default.fileExists(atPath: outUrl.path),
           let attrs = try? FileManager.default.attributesOfItem(atPath: outUrl.path),
           let size = attrs[.size] as? Int, size > 1024 {
            completion(outUrl)
            return
        }

        stateLock.lock()
        if var existing = inFlightCallbacks[digest] {
            existing.append(completion)
            inFlightCallbacks[digest] = existing
            stateLock.unlock()
            return
        }
        inFlightCallbacks[digest] = [completion]
        stateLock.unlock()

        queue.async {
            var resolvedUrl: URL? = nil
            if let (tts, allowed) = ensureLoaded() {
                let codepoints = CanoraTurkishPhonemizer.phonemizeToCodepoints(clean, allowedCodepoints: allowed)
                if !codepoints.isEmpty {
                    let genConfig = SherpaOnnxGenerationConfigSwift(
                        silenceScale: 0.22,
                        speed: effectiveSpeed,
                        sid: sid,
                        phonemeCodepoints: codepoints
                    )
                    let audio = tts.generateWithConfig(text: "", config: genConfig, callback: nil, arg: nil)
                    if audio.n > 0 {
                        let tmpUrl = cacheDir.appendingPathComponent("\(digest).tmp.wav")
                        try? FileManager.default.removeItem(at: tmpUrl)
                        if audio.save(filename: tmpUrl.path) == 1 {
                            try? FileManager.default.removeItem(at: outUrl)
                            if (try? FileManager.default.moveItem(at: tmpUrl, to: outUrl)) != nil {
                                resolvedUrl = outUrl
                            }
                        }
                    }
                }
            }
            stateLock.lock()
            let callbacks = inFlightCallbacks.removeValue(forKey: digest) ?? []
            stateLock.unlock()
            for cb in callbacks { cb(resolvedUrl) }
        }
        #else
        completion(nil)
        #endif
    }
}

// MARK: - Microsoft Edge Neural TTS Client (NWConnection Primary + URLSession Delegate Backup + Clock Sync + Disk Cache)
private final class EdgeNeuralTtsClient: NSObject {
    private static let trustedToken = "6A5AA1D4EAFF4E9FB37E23D68491D6F4"
    private static let edgeCopyright = "Copyright (C) Microsoft Corporation. All rights reserved."
    private static let gecVersion = "2-143.0.3650.75"
    private static let userAgent = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0"
    private static let originHeader = "chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold"
    private static let clockLock = NSLock()
    private static var clockOffsetSeconds: Double = 0
    private static let nwQueue = DispatchQueue(label: "com.tahafirat.liravo.edge-nw", qos: .userInitiated)

    private static let cacheDir: URL = {
        let base = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first!
        let dir = base.appendingPathComponent("liravo_tts_v6", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir
    }()

    private static let dedupLock = NSLock()
    private static var inFlight: [String: [(URL?) -> Void]] = [:]

    static func clearCache() -> Int64 {
        let fm = FileManager.default
        guard let urls = try? fm.contentsOfDirectory(at: cacheDir, includingPropertiesForKeys: [.fileSizeKey]) else { return 0 }
        var freed: Int64 = 0
        for u in urls {
            if let sz = try? u.resourceValues(forKeys: [.fileSizeKey]).fileSize {
                freed += Int64(sz)
            }
            try? fm.removeItem(at: u)
        }
        return freed
    }

    private static func getClockOffset() -> Double {
        clockLock.lock()
        defer { clockLock.unlock() }
        return clockOffsetSeconds
    }

    private static func setClockOffset(_ offset: Double) {
        clockLock.lock()
        clockOffsetSeconds = offset
        clockLock.unlock()
    }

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
        let nowSec = floor(Date().timeIntervalSince1970 + getClockOffset())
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

    private static func makeMuid() -> String {
        UUID().uuidString.replacingOccurrences(of: "-", with: "").uppercased()
    }

    private static func edgeTimestamp() -> String {
        let df = DateFormatter()
        df.locale = Locale(identifier: "en_US_POSIX")
        df.timeZone = TimeZone(secondsFromGMT: 0)
        df.dateFormat = "EEE MMM dd yyyy HH:mm:ss 'GMT+0000 (Coordinated Universal Time)'"
        return df.string(from: Date().addingTimeInterval(getClockOffset()))
    }

    private static func syncServerClock(completion: @escaping () -> Void) {
        guard let url = URL(string: "https://speech.platform.bing.com/consumer/speech/synthesize/readaloud/voices/list?trustedclienttoken=\(trustedToken)") else {
            completion()
            return
        }
        var req = URLRequest(url: url, timeoutInterval: 2.5)
        req.httpMethod = "HEAD"
        req.setValue(userAgent, forHTTPHeaderField: "User-Agent")
        URLSession.shared.dataTask(with: req) { _, resp, _ in
            if let http = resp as? HTTPURLResponse,
               let dateStr = http.value(forHTTPHeaderField: "Date") {
                let rfc = DateFormatter()
                rfc.locale = Locale(identifier: "en_US_POSIX")
                rfc.timeZone = TimeZone(secondsFromGMT: 0)
                rfc.dateFormat = "EEE, dd MMM yyyy HH:mm:ss zzz"
                if let serverDate = rfc.date(from: dateStr) {
                    setClockOffset(serverDate.timeIntervalSinceNow)
                }
            }
            completion()
        }.resume()
    }

    private static func xmlEscape(_ s: String) -> String {
        s.replacingOccurrences(of: "&", with: "&amp;")
            .replacingOccurrences(of: "<", with: "&lt;")
            .replacingOccurrences(of: ">", with: "&gt;")
            .replacingOccurrences(of: "\"", with: "&quot;")
            .replacingOccurrences(of: "'", with: "&apos;")
    }

    private static let turkishDiacritics = CharacterSet(charactersIn: "çğıİöşüÇĞÖŞÜâîûÂÎÛ")

    /// Detects whether a Turkish string has clear Turkish signal (>=3 words or Turkish letters)
    /// so Microsoft Multilingual V2 voices auto-detect Turkish 100% accurately without English bleed.
    private static func isSafeForMultilingualTurkish(_ text: String) -> Bool {
        if text.rangeOfCharacter(from: turkishDiacritics) != nil { return true }
        let words = text.split { $0.isWhitespace || $0.isPunctuation }
        return words.count >= 3
    }

    /// 4 distinct, ear-verified Microsoft Multilingual Neural V2 studio voice actors (`+0Hz`, ZERO metallic pitch distortion!):
    /// The EXACT same natural studio voice reads both English and Turkish seamlessly in bilingual stories:
    ///   voice_1 (Klasik): en-US-BrianMultilingualNeural   (Warm, approachable, sincere studio male)
    ///   voice_2 (Berrak): en-US-EmmaMultilingualNeural    (Cheerful, crystal-clear conversational female)
    ///   voice_3 (Derin):  en-AU-WilliamMultilingualNeural (Rich, deep, smooth audiobook baritone male)
    ///   voice_4 (Sakin):  en-US-AvaMultilingualNeural     (Expressive, caring, soothing storyteller female)
    static func resolveNeuralVoice(langCode: String, voiceKey: String, text: String = "") -> (voice: String, locale: String, pitch: String, rateOffset: Int) {
        let vk = voiceKey.lowercased()
        let isVoice2 = (vk == "voice_2" || vk == "andrew")
        let isVoice3 = (vk == "voice_3" || vk == "michael")
        let isVoice4 = (vk == "voice_4" || vk == "brian")

        switch langCode.lowercased() {
        case "tr":
            // Ultra-short 1-2 word ASCII-only Turkish strings (e.g. "plan", "normal") use native tr-TR at 0Hz
            // so Multilingual auto-detection never switches to English mid-flashcard!
            if !text.isEmpty && !isSafeForMultilingualTurkish(text) {
                let nativeTr = (isVoice2 || isVoice4) ? "tr-TR-EmelNeural" : "tr-TR-AhmetNeural"
                return (nativeTr, "tr-TR", "+0Hz", 0)
            }
            if isVoice2 { return ("en-US-EmmaMultilingualNeural", "tr-TR", "+0Hz", 0) }
            if isVoice3 { return ("en-AU-WilliamMultilingualNeural", "tr-TR", "+0Hz", 0) }
            if isVoice4 { return ("en-US-AvaMultilingualNeural", "tr-TR", "+0Hz", 0) }
            return ("en-US-BrianMultilingualNeural", "tr-TR", "+0Hz", 0)
        case "es":
            if isVoice2 { return ("en-US-EmmaMultilingualNeural", "es-ES", "+0Hz", 0) }
            if isVoice3 { return ("en-AU-WilliamMultilingualNeural", "es-ES", "+0Hz", 0) }
            if isVoice4 { return ("en-US-AvaMultilingualNeural", "es-ES", "+0Hz", 0) }
            return ("en-US-BrianMultilingualNeural", "es-ES", "+0Hz", 0)
        case "de":
            if isVoice2 { return ("en-US-EmmaMultilingualNeural", "de-DE", "+0Hz", 0) }
            if isVoice3 { return ("en-AU-WilliamMultilingualNeural", "de-DE", "+0Hz", 0) }
            if isVoice4 { return ("en-US-AvaMultilingualNeural", "de-DE", "+0Hz", 0) }
            return ("en-US-BrianMultilingualNeural", "de-DE", "+0Hz", 0)
        case "ja":
            if isVoice2 { return ("ja-JP-NanamiNeural", "ja-JP", "+0Hz", 0) }
            if isVoice3 { return ("ja-JP-KeitaNeural", "ja-JP", "+0Hz", -2) }
            if isVoice4 { return ("ja-JP-NanamiNeural", "ja-JP", "+0Hz", -3) }
            return ("ja-JP-KeitaNeural", "ja-JP", "+0Hz", 0)
        default:
            if isVoice2 { return ("en-US-EmmaMultilingualNeural", "en-US", "+0Hz", 0) }
            if isVoice3 { return ("en-AU-WilliamMultilingualNeural", "en-AU", "+0Hz", 0) }
            if isVoice4 { return ("en-US-AvaMultilingualNeural", "en-US", "+0Hz", 0) }
            return ("en-US-BrianMultilingualNeural", "en-US", "+0Hz", 0)
        }
    }

    static func cacheFileUrl(text: String, voice: String, ratePct: Int, pitch: String) -> (String, URL) {
        let key = "v6|\(voice)|\(ratePct)|\(pitch)|\(text)"
        let digest = SHA256.hash(data: Data(key.utf8)).map { String(format: "%02x", $0) }.joined()
        return (digest, cacheDir.appendingPathComponent("\(digest).mp3"))
    }

    private final class SynthesisState: @unchecked Sendable {
        let lock = NSLock()
        var audioBuffer = Data()
        var finished = false
        var wsTask: URLSessionWebSocketTask?
        var urlSession: URLSession?
    }

    private static func buildFrames(cleanText: String, voiceName: String, locale: String, pitch: String, rateStr: String) -> (configFrame: String, ssmlFrame: String) {
        let reqId = UUID().uuidString.replacingOccurrences(of: "-", with: "").lowercased()
        let ts = edgeTimestamp()
        let configJson = "{\"context\":{\"synthesis\":{\"audio\":{\"metadataoptions\":{\"sentenceBoundaryEnabled\":\"false\",\"wordBoundaryEnabled\":\"false\"},\"outputFormat\":\"audio-24khz-48kbitrate-mono-mp3\"}}}}"
        let configFrame = "X-Timestamp:\(ts)\r\nContent-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n\(configJson)\r\n"
        let ssml = "<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='\(locale)'><voice name='\(voiceName)'><prosody pitch='\(pitch)' rate='\(rateStr)' volume='+0%'>\(xmlEscape(cleanText))</prosody></voice></speak>"
        let ssmlFrame = "X-RequestId:\(reqId)\r\nContent-Type:application/ssml+xml\r\nX-Timestamp:\(ts)Z\r\nPath:ssml\r\n\r\n\(ssml)"
        return (configFrame, ssmlFrame)
    }

    private static func buildWssUrl() -> URL? {
        let connId = UUID().uuidString.replacingOccurrences(of: "-", with: "").lowercased()
        let gec = makeSecMsGecV2()
        let urlStr = "wss://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1?TrustedClientToken=\(trustedToken)&ConnectionId=\(connId)&Sec-MS-GEC=\(gec)&Sec-MS-GEC-Version=\(gecVersion)"
        return URL(string: urlStr)
    }

    private static func extractAudioPayload(from bin: Data, delim: Data) -> Data? {
        if bin.count >= 2 {
            let headerLen = (Int(bin[0]) << 8) | Int(bin[1])
            let payloadStart = 2 + headerLen
            if headerLen > 0, payloadStart < bin.count,
               let headerStr = String(data: bin.subdata(in: 2..<payloadStart), encoding: .utf8),
               headerStr.contains("Path:audio") {
                return bin.subdata(in: payloadStart..<bin.endIndex)
            }
        }
        if let range = bin.range(of: delim) {
            return bin.subdata(in: range.upperBound..<bin.endIndex)
        }
        return nil
    }

    static func synthesizeMp3(text: String, langCode: String, voiceKey: String, jsRate: Float, completion: @escaping (URL?) -> Void) {
        let cleanText = langCode.lowercased() == "tr"
            ? TurkishTextNormalizer.normalizeForBroadcast(text)
            : text.trimmingCharacters(in: .whitespacesAndNewlines)
        if cleanText.isEmpty { completion(nil); return }

        let (voiceName, locale, pitch, rateOffset) = resolveNeuralVoice(langCode: langCode, voiceKey: voiceKey, text: cleanText)
        let clamped = max(0.75, min(1.25, jsRate))
        let ratePct = max(-25, min(25, Int(round((clamped - 1.0) * 100.0)) + rateOffset))
        let rateStr = ratePct >= 0 ? "+\(ratePct)%" : "\(ratePct)%"

        let (cacheKey, cachedUrl) = cacheFileUrl(text: cleanText, voice: voiceName, ratePct: ratePct, pitch: pitch)
        if FileManager.default.fileExists(atPath: cachedUrl.path),
           let attrs = try? FileManager.default.attributesOfItem(atPath: cachedUrl.path),
           let size = attrs[.size] as? Int, size > 512 {
            completion(cachedUrl)
            return
        }

        dedupLock.lock()
        if var list = inFlight[cacheKey] {
            list.append(completion)
            inFlight[cacheKey] = list
            dedupLock.unlock()
            return
        }
        inFlight[cacheKey] = [completion]
        dedupLock.unlock()

        func resolveAll(_ url: URL?) {
            dedupLock.lock()
            let callbacks = inFlight.removeValue(forKey: cacheKey) ?? []
            dedupLock.unlock()
            for cb in callbacks { cb(url) }
        }

        // Transport 1: Raw Apple Network.framework NWConnection + NWProtocolWebSocket (exact raw headers, zero CFNetwork stripping)
        attemptNWConnection(
            cleanText: cleanText,
            voiceName: voiceName,
            locale: locale,
            pitch: pitch,
            rateStr: rateStr,
            cachedUrl: cachedUrl
        ) { nwUrl in
            if let nwUrl = nwUrl {
                resolveAll(nwUrl)
                return
            }
            // Sync server clock from HTTP Date header, then try URLSessionWebSocketTask (handles proxies + clock-skewed devices)
            syncServerClock {
                attemptURLSessionWebSocket(
                    cleanText: cleanText,
                    voiceName: voiceName,
                    locale: locale,
                    pitch: pitch,
                    rateStr: rateStr,
                    cachedUrl: cachedUrl
                ) { urlSessionUrl in
                    resolveAll(urlSessionUrl)
                }
            }
        }
    }

    private static func attemptNWConnection(
        cleanText: String,
        voiceName: String,
        locale: String,
        pitch: String,
        rateStr: String,
        cachedUrl: URL,
        completion: @escaping (URL?) -> Void
    ) {
        guard let url = buildWssUrl() else {
            completion(nil)
            return
        }

        let wsOpts = NWProtocolWebSocket.Options()
        wsOpts.autoReplyPing = true
        wsOpts.maximumMessageSize = 16 * 1024 * 1024
        wsOpts.setAdditionalHeaders([
            ("Pragma", "no-cache"),
            ("Cache-Control", "no-cache"),
            ("Origin", originHeader),
            ("User-Agent", userAgent),
            ("Accept-Encoding", "gzip, deflate, br, zstd"),
            ("Accept-Language", "en-US,en;q=0.9"),
            ("Cookie", "muid=\(makeMuid());"),
        ])

        let params = NWParameters.tls
        params.defaultProtocolStack.applicationProtocols.insert(wsOpts, at: 0)

        let conn = NWConnection(to: .url(url), using: params)
        let (configFrame, ssmlFrame) = buildFrames(
            cleanText: cleanText,
            voiceName: voiceName,
            locale: locale,
            pitch: pitch,
            rateStr: rateStr
        )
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
            conn.stateUpdateHandler = nil
            conn.cancel()
            completion(outUrl)
        }

        nwQueue.asyncAfter(deadline: .now() + 9.5) {
            finish(nil)
        }

        func sendText(_ frame: String, next: @escaping () -> Void) {
            let meta = NWProtocolWebSocket.Metadata(opcode: .text)
            let ctx = NWConnection.ContentContext(identifier: "edge-text", metadata: [meta])
            conn.send(content: Data(frame.utf8), contentContext: ctx, isComplete: true, completion: .contentProcessed { err in
                if err != nil {
                    finish(nil)
                } else {
                    next()
                }
            })
        }

        func receiveNext() {
            conn.receiveMessage { data, ctx, _, err in
                if err != nil {
                    finish(nil)
                    return
                }
                if let wsMeta = ctx?.protocolMetadata(definition: NWProtocolWebSocket.definition) as? NWProtocolWebSocket.Metadata {
                    switch wsMeta.opcode {
                    case .close:
                        finish(nil)
                        return
                    case .text:
                        if let data = data, let txt = String(data: data, encoding: .utf8), txt.contains("Path:turn.end") {
                            state.lock.lock()
                            let buf = state.audioBuffer
                            state.lock.unlock()
                            if buf.count > 512, (try? buf.write(to: cachedUrl, options: .atomic)) != nil {
                                finish(cachedUrl)
                            } else {
                                finish(nil)
                            }
                            return
                        }
                    case .binary:
                        if let bin = data, let chunk = extractAudioPayload(from: bin, delim: audioDelim) {
                            state.lock.lock()
                            state.audioBuffer.append(chunk)
                            state.lock.unlock()
                        }
                    default:
                        break
                    }
                }
                receiveNext()
            }
        }

        conn.stateUpdateHandler = { connState in
            switch connState {
            case .ready:
                receiveNext()
                sendText(configFrame) {
                    sendText(ssmlFrame) {}
                }
            case .failed, .cancelled:
                // Note: NEVER abort on `.waiting`! iOS cellular/Wi-Fi briefly enters `.waiting`
                // while waking the radio or resolving DNS before transitioning to `.ready`.
                finish(nil)
            default:
                break
            }
        }

        conn.start(queue: nwQueue)
    }

    private final class WebSocketOpenDelegate: NSObject, URLSessionWebSocketDelegate {
        let onOpen: () -> Void
        let onFail: () -> Void
        init(onOpen: @escaping () -> Void, onFail: @escaping () -> Void) {
            self.onOpen = onOpen
            self.onFail = onFail
        }
        func urlSession(_ session: URLSession, webSocketTask: URLSessionWebSocketTask, didOpenWithProtocol protocol: String?) {
            onOpen()
        }
        func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
            if error != nil { onFail() }
        }
    }

    private static func attemptURLSessionWebSocket(
        cleanText: String,
        voiceName: String,
        locale: String,
        pitch: String,
        rateStr: String,
        cachedUrl: URL,
        completion: @escaping (URL?) -> Void
    ) {
        guard let url = buildWssUrl() else {
            completion(nil)
            return
        }

        let muidCookie = "muid=\(makeMuid());"
        let cfg = URLSessionConfiguration.ephemeral
        cfg.timeoutIntervalForRequest = 9.5
        cfg.httpAdditionalHeaders = [
            "Pragma": "no-cache",
            "Cache-Control": "no-cache",
            "Origin": originHeader,
            "User-Agent": userAgent,
            "Accept-Encoding": "gzip, deflate, br, zstd",
            "Accept-Language": "en-US,en;q=0.9",
            "Cookie": muidCookie,
        ]

        var request = URLRequest(url: url, timeoutInterval: 9.5)
        request.setValue(userAgent, forHTTPHeaderField: "User-Agent")
        request.setValue(originHeader, forHTTPHeaderField: "Origin")
        request.setValue(muidCookie, forHTTPHeaderField: "Cookie")

        let (configFrame, ssmlFrame) = buildFrames(
            cleanText: cleanText,
            voiceName: voiceName,
            locale: locale,
            pitch: pitch,
            rateStr: rateStr
        )
        let audioDelim = Data("Path:audio\r\n".utf8)
        let state = SynthesisState()

        func finish(_ outUrl: URL?) {
            state.lock.lock()
            if state.finished {
                state.lock.unlock()
                return
            }
            state.finished = true
            let task = state.wsTask
            let sess = state.urlSession
            state.wsTask = nil
            state.urlSession = nil
            state.lock.unlock()
            task?.cancel(with: .normalClosure, reason: nil)
            sess?.invalidateAndCancel()
            completion(outUrl)
        }

        func receiveLoop() {
            state.lock.lock()
            let task = state.wsTask
            state.lock.unlock()
            task?.receive { result in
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
                            if buf.count > 512, (try? buf.write(to: cachedUrl, options: .atomic)) != nil {
                                finish(cachedUrl)
                            } else {
                                finish(nil)
                            }
                            return
                        }
                    case .data(let bin):
                        if let chunk = extractAudioPayload(from: bin, delim: audioDelim) {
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

        let delegate = WebSocketOpenDelegate(
            onOpen: {
                receiveLoop()
                state.lock.lock()
                let task = state.wsTask
                state.lock.unlock()
                task?.send(.string(configFrame)) { err in
                    if err != nil { finish(nil); return }
                    task?.send(.string(ssmlFrame)) { err2 in
                        if err2 != nil { finish(nil) }
                    }
                }
            },
            onFail: {
                finish(nil)
            }
        )

        let session = URLSession(configuration: cfg, delegate: delegate, delegateQueue: nil)
        let ws = session.webSocketTask(with: request)
        state.lock.lock()
        state.urlSession = session
        state.wsTask = ws
        state.lock.unlock()
        ws.resume()

        DispatchQueue.global(qos: .userInitiated).asyncAfter(deadline: .now() + 9.5) {
            finish(nil)
        }
    }
}

// MARK: - Liravo Native Audio Plugin (Broadcast Neural Primary + Offline Turkish Piper + Step Events)
@objc(LiravoAudioPlugin)
public class LiravoAudioPlugin: CAPPlugin, CAPBridgedPlugin, AVAudioPlayerDelegate, AVSpeechSynthesizerDelegate {
    public let identifier = "LiravoAudioPlugin"
    public let jsName = "LiravoAudio"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "speakSteps", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clearCache", returnType: CAPPluginReturnPromise),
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

    @objc func clearCache(_ call: CAPPluginCall) {
        DispatchQueue.global(qos: .utility).async {
            let b1 = EdgeNeuralTtsClient.clearCache()
            let b2 = CanoraOfflineTurkishEngine.clearCache()
            let mb = Double(b1 + b2) / (1024.0 * 1024.0)
            DispatchQueue.main.async {
                call.resolve(["clearedMb": (mb * 10.0).rounded() / 10.0])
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
        let wantsAlt = (vk == "voice_2" || vk == "voice_4" || vk == "andrew" || vk == "brian")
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
            preferred = wantsAlt ? ["Yelda"] : ["Cem"]
        } else {
            preferred = wantsAlt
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
                let stepIdx = self.currentStepIndex
                let totalSteps = self.activeSteps.count
                self.currentPauseMs = (step["pauseAfterMs"] as? NSNumber)?.doubleValue ?? 0

                // Pre-fetch next step in parallel while current step synthesizes/plays
                if self.currentStepIndex + 1 < self.activeSteps.count {
                    let nextStep = self.activeSteps[self.currentStepIndex + 1]
                    let nextText = (nextStep["text"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
                    let nextLang = (nextStep["lang"] as? String) ?? "en"
                    if !nextText.isEmpty {
                        EdgeNeuralTtsClient.synthesizeMp3(
                            text: nextText,
                            langCode: nextLang,
                            voiceKey: self.activeVoiceKey,
                            jsRate: self.activeJsRate
                        ) { _ in }
                    }
                }

                let playOrFallback: (URL?, String) -> Void = { [weak self] audioUrl, engineName in
                    DispatchQueue.main.async {
                        guard let self = self, expectedToken == self.sessionToken else { return }
                        if let audioUrl = audioUrl, let player = try? AVAudioPlayer(contentsOf: audioUrl) {
                            self.audioPlayer = player
                            player.delegate = self
                            player.enableRate = false
                            player.prepareToPlay()
                            if player.play() {
                                self.notifyListeners("audioStepStart", data: [
                                    "stepIndex": stepIdx,
                                    "totalSteps": totalSteps,
                                    "lang": lang,
                                    "durationSec": max(0.4, player.duration),
                                    "engine": engineName,
                                ])
                                return
                            }
                        }
                        // Last-resort offline fallback: AVSpeechSynthesizer (natural pitch 1.0)
                        let (voice, pitch) = self.pickOfflineFallbackVoice(langCode: lang, voiceKey: self.activeVoiceKey)
                        let speechText = lang.lowercased() == "tr" ? TurkishTextNormalizer.normalizeForBroadcast(text) : text
                        let utterance = AVSpeechUtterance(string: speechText)
                        utterance.voice = voice
                        let clamped = max(0.75, min(1.25, self.activeJsRate))
                        utterance.rate = max(0.38, min(0.58, AVSpeechUtteranceDefaultSpeechRate * (0.88 + (clamped - 0.75) * 0.42)))
                        utterance.pitchMultiplier = pitch
                        utterance.postUtteranceDelay = min(0.6, max(0.0, self.currentPauseMs / 1000.0))
                        let estSec = max(1.2, Double(speechText.count) / 14.0)
                        self.notifyListeners("audioStepStart", data: [
                            "stepIndex": stepIdx,
                            "totalSteps": totalSteps,
                            "lang": lang,
                            "durationSec": estSec,
                            "engine": "system-fallback",
                        ])
                        self.fallbackSynth.speak(utterance)
                    }
                }

                // Primary for ALL languages: Studio Broadcast Neural TTS (tr-TR-AhmetNeural / tr-TR-EmelNeural via NWConnection + URLSession)
                // Offline studio backup for Turkish: Canora Turkish Kokoro-82M int8 (4 distinct studio speakers, zero internet!)
                EdgeNeuralTtsClient.synthesizeMp3(
                    text: text,
                    langCode: lang,
                    voiceKey: self.activeVoiceKey,
                    jsRate: self.activeJsRate
                ) { mp3Url in
                    if let mp3Url = mp3Url {
                        playOrFallback(mp3Url, "studio-cloud")
                    } else if lang.lowercased() == "tr" {
                        CanoraOfflineTurkishEngine.synthesizeWav(
                            text: text,
                            voiceKey: self.activeVoiceKey,
                            jsRate: self.activeJsRate
                        ) { wavUrl in
                            playOrFallback(wavUrl, "studio-device")
                        }
                    } else {
                        playOrFallback(nil, "system-fallback")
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
