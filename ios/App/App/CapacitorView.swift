import SwiftUI
import UIKit
import Capacitor
import AVFoundation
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

// MARK: - Native Locked iOS App Shell ViewController
public class LiravoBridgeViewController: CAPBridgeViewController {
    private static let lightBg = UIColor(red: 0.969, green: 0.961, blue: 0.941, alpha: 1.0) // #F7F5F0
    private static let darkBg  = UIColor(red: 0.031, green: 0.039, blue: 0.059, alpha: 1.0) // #080A0F
    private var lastPushedInsets: UIEdgeInsets = .zero

    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(LiravoAudioPlugin())
        bridge?.registerPluginInstance(LiravoHttpPlugin())
    }

    override open func viewDidLoad() {
        super.viewDidLoad()
        let adaptiveBg = UIColor { trait in
            trait.userInterfaceStyle == .dark ? LiravoBridgeViewController.darkBg : LiravoBridgeViewController.lightBg
        }
        applyBackground(adaptiveBg)
        configureScrollViewLock()
    }

    override open func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        configureScrollViewLock()
        pushSafeAreaInsets(force: true)
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) { [weak self] in
            self?.configureScrollViewLock()
            self?.pushSafeAreaInsets(force: true)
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
    }

    private func pushSafeAreaInsets(force: Bool) {
        guard let webView = self.webView else { return }
        let insets = view.safeAreaInsets
        if !force && !webView.isLoading && insets == lastPushedInsets { return }
        if !webView.isLoading { lastPushedInsets = insets }
        let topPx = Int(ceil(insets.top))
        let botPx = Int(ceil(insets.bottom))
        let js = """
        (function(){
          var r = document.documentElement;
          if (!r) return;
          r.style.setProperty('--native-safe-top', '\(topPx)px');
          r.style.setProperty('--native-safe-bottom', '\(botPx)px');
        })();
        """
        webView.evaluateJavaScript(js, completionHandler: nil)
    }
}

// MARK: - Native CORS-Free HTTPS Fetch Plugin (for Live BBC/Guardian RSS & Translation on iOS)
@objc(LiravoHttpPlugin)
public class LiravoHttpPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "LiravoHttpPlugin"
    public let jsName = "LiravoHttp"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "fetchText", returnType: CAPPluginReturnPromise),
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
}

// MARK: - On-Device Turkish IPA Phonemizer (Pure Swift, espeak-ng tr_rules compatible, zero GPL)
private enum TurkishIpaPhonemizer {
    private static let trLocale = Locale(identifier: "tr_TR")
    private static let vowels: Set<Character> = ["a", "e", "ı", "i", "o", "ö", "u", "ü", "â", "î", "û"]
    private static let frontVowels: Set<Character> = ["e", "i", "ö", "ü", "î", "û"]
    private static let backVowels: Set<Character> = ["a", "ı", "o", "u", "â"]
    private static let elLoweringTriggers: Set<Character> = ["r", "l", "m", "n"]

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
    ]

    private static let unstressedSuffixes = [
        "acakmış", "ecekmiş",
        "ıyorum", "iyorum", "uyorum", "üyorum",
        "ıyorsun", "iyorsun", "uyorsun", "üyorsun",
        "ıyor", "iyor", "uyor", "üyor",
        "sınız", "siniz", "sunuz", "sünüz",
        "dınız", "diniz", "dunuz", "dünüz",
        "tınız", "tiniz", "tunuz", "tünüz",
        "mış", "miş", "muş", "müş",
        "dır", "dir", "dur", "dür",
        "tır", "tir", "tur", "tür",
        "sın", "sin", "sun", "sün",
        "lar", "ler",
        "ken",
        "mı", "mi", "mu", "mü",
        "la", "le",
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

        if millions > 0 {
            parts.append("\(underThousand(millions)) milyon")
        }
        if thousands == 1 {
            parts.append("bin")
        } else if thousands > 1 {
            parts.append("\(underThousand(thousands)) bin")
        }
        if rest > 0 {
            parts.append(underThousand(rest))
        }
        return parts.joined(separator: " ")
    }

    static func normalizeText(_ raw: String) -> String {
        var out = raw
            .replacingOccurrences(of: "\u{201C}", with: "\"")
            .replacingOccurrences(of: "\u{201D}", with: "\"")
            .replacingOccurrences(of: "\u{2018}", with: "'")
            .replacingOccurrences(of: "\u{2019}", with: "'")
            .replacingOccurrences(of: "—", with: ", ")
            .replacingOccurrences(of: "–", with: ", ")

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

    private static func isVowel(_ ch: Character?) -> Bool {
        guard let ch else { return false }
        return vowels.contains(ch)
    }

    private static func isConsonant(_ ch: Character?) -> Bool {
        guard let ch else { return false }
        return ch.isLetter && !vowels.contains(ch)
    }

    private static func splitSentences(_ text: String) -> [String] {
        var sentences: [String] = []
        var current = ""
        for ch in text {
            current.append(ch)
            if ch == "." || ch == "!" || ch == "?" || ch == "…" {
                let trimmed = current.trimmingCharacters(in: .whitespacesAndNewlines)
                if !trimmed.isEmpty {
                    sentences.append(trimmed.replacingOccurrences(of: "…", with: "."))
                }
                current = ""
            }
        }
        let tail = current.trimmingCharacters(in: .whitespacesAndNewlines)
        if !tail.isEmpty {
            sentences.append(tail)
        }
        return sentences
    }

    private static func phonemizeWord(_ rawWord: String) -> String {
        let lower = rawWord.lowercased(with: trLocale)
        let chars = Array(lower)
        if chars.isEmpty { return "" }

        var vowelIndices: [Int] = []
        for (idx, ch) in chars.enumerated() where vowels.contains(ch) {
            vowelIndices.append(idx)
        }

        // Determine stressed vowel index (default: last vowel; step back before unstressed suffixes)
        var stressedCharIdx: Int = vowelIndices.last ?? -1
        if vowelIndices.count >= 2 {
            let cleanAlpha = String(chars.filter { $0.isLetter })
            for suf in unstressedSuffixes where cleanAlpha.hasSuffix(suf) && cleanAlpha.count > suf.count + 1 {
                stressedCharIdx = vowelIndices[vowelIndices.count - 2]
                break
            }
        }

        var out = ""
        var i = 0
        while i < chars.count {
            let ch = chars[i]
            let prev: Character? = i > 0 ? chars[i - 1] : nil
            let next: Character? = i + 1 < chars.count ? chars[i + 1] : nil
            let next2: Character? = i + 2 < chars.count ? chars[i + 2] : nil

            if ch == "'" || ch == "\u{2019}" {
                i += 1
                continue
            }

            if i == stressedCharIdx && vowelIndices.count > 1 {
                out.append("\u{02C8}") // ˈ primary stress
            }

            switch ch {
            case "a", "â":
                out.append("a")
            case "e":
                if let n = next, elLoweringTriggers.contains(n), (next2 == nil || isConsonant(next2)) {
                    out.append("\u{00E6}") // æ
                } else if next == nil || (isConsonant(next) && isConsonant(next2)) {
                    out.append("\u{025B}") // ɛ
                } else {
                    out.append("e")
                }
            case "ı":
                out.append("\u{026F}") // ɯ
            case "i", "î":
                if next == nil || (isConsonant(next) && isConsonant(next2)) {
                    out.append("\u{026A}") // ɪ
                } else {
                    out.append("i")
                }
            case "o", "ô":
                if next == nil || (isConsonant(next) && isConsonant(next2)) {
                    out.append("\u{0254}") // ɔ
                } else {
                    out.append("o")
                }
            case "ö":
                out.append("\u{0153}") // œ
            case "u", "û":
                if next == nil || (isConsonant(next) && isConsonant(next2)) {
                    out.append("\u{028A}") // ʊ
                } else {
                    out.append("u")
                }
            case "ü":
                if next == nil || (isConsonant(next) && isConsonant(next2)) {
                    out.append("\u{028F}") // ʏ
                } else {
                    out.append("y")
                }
            case "b":
                out.append("b")
            case "c":
                out.append("d\u{0292}") // dʒ
            case "ç":
                out.append("t\u{0283}") // tʃ
            case "d":
                out.append("d")
            case "f":
                out.append("f")
            case "g":
                let isPalatal = (next.map { frontVowels.contains($0) } ?? false) || (prev.map { frontVowels.contains($0) } ?? false)
                out.append(isPalatal ? "\u{025F}" : "\u{0261}") // ɟ vs ɡ
            case "ğ":
                if prev == "e" || prev == "i" || prev == "î" {
                    out.append("j")
                } else {
                    out.append("\u{02D0}") // ː vowel lengthening
                    if let p = prev, let n = next, p == n {
                        i += 1
                    }
                }
            case "h":
                out.append("h")
            case "j":
                out.append("\u{0292}") // ʒ
            case "k":
                let isPalatal = (next.map { frontVowels.contains($0) } ?? false) || (prev.map { frontVowels.contains($0) } ?? false)
                out.append(isPalatal ? "c" : "k")
            case "l":
                let isVelar = (next.map { backVowels.contains($0) } ?? false) || (prev.map { backVowels.contains($0) } ?? false)
                out.append(isVelar ? "\u{026B}" : "l") // ɫ vs l
            case "m":
                out.append("m")
            case "n":
                out.append("n")
            case "p":
                out.append("p")
            case "q":
                out.append("k")
            case "r":
                if isVowel(prev) && isVowel(next) {
                    out.append("\u{027E}") // ɾ
                } else {
                    out.append("r")
                }
            case "s":
                out.append("s")
            case "ş":
                out.append("\u{0283}") // ʃ
            case "t":
                out.append("t")
            case "v":
                out.append("v")
            case "w":
                out.append("v")
            case "x":
                out.append("ks")
            case "y":
                out.append("j")
            case "z":
                out.append("z")
            default:
                break
            }
            i += 1
        }
        return out
    }

    static func phonemizeToCodepoints(
        _ rawText: String,
        allowedCodepoints: Set<Int32>
    ) -> [[Int32]] {
        let normalized = normalizeText(rawText)
        if normalized.isEmpty { return [] }

        let sentences = splitSentences(normalized)
        var result: [[Int32]] = []

        for sentence in sentences {
            var ipa = ""
            var currentWord = ""

            func flushWord() {
                if !currentWord.isEmpty {
                    ipa.append(phonemizeWord(currentWord))
                    currentWord = ""
                }
            }

            for ch in sentence {
                if ch.isLetter || ch == "'" || ch == "\u{2019}" {
                    currentWord.append(ch)
                } else {
                    flushWord()
                    if ch.isWhitespace {
                        if ipa.last != " " { ipa.append(" ") }
                    } else if ch == "," || ch == "." || ch == "!" || ch == "?" || ch == ":" || ch == ";" || ch == "-" || ch == "(" || ch == ")" {
                        ipa.append(ch)
                    }
                }
            }
            flushWord()

            let trimmedIpa = ipa.trimmingCharacters(in: .whitespacesAndNewlines)
            if trimmedIpa.isEmpty { continue }

            let cps = trimmedIpa.unicodeScalars.compactMap { scalar -> Int32? in
                let code = Int32(scalar.value)
                return allowedCodepoints.isEmpty || allowedCodepoints.contains(code) ? code : nil
            }
            if !cps.isEmpty {
                result.append(cps)
            }
        }
        return result
    }
}

// MARK: - On-Device Neural Turkish TTS Engine (GitHub k2-fsa/sherpa-onnx + vits-piper-tr_TR-fahrettin-medium)
private final class SherpaTurkishTtsEngine {
    private static let queue = DispatchQueue(label: "com.tahafirat.liravo.sherpa-tr", qos: .userInitiated)
    private static let cacheDir: URL = {
        let base = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first!
        let dir = base.appendingPathComponent("liravo_sherpa_tr_v1", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir
    }()

    private static let stateLock = NSLock()
    private static var inFlightCallbacks: [String: [(URL?) -> Void]] = [:]

    #if canImport(SherpaOnnx)
    private static var ttsWrapper: SherpaOnnxOfflineTtsWrapper?
    private static var initAttempted = false
    private static var allowedCodepoints: Set<Int32> = []

    private static func loadTokensSet(from tokensPath: String) -> Set<Int32> {
        guard let content = try? String(contentsOfFile: tokensPath, encoding: .utf8) else {
            return []
        }
        var set = Set<Int32>()
        for line in content.split(separator: "\n", omittingEmptySubsequences: false) {
            // Format: "<symbol> <id>" — symbol may itself be a space "  3"
            guard let lastSpace = line.lastIndex(of: " ") else { continue }
            let symbolPart = String(line[..<lastSpace])
            if symbolPart.unicodeScalars.count == 1, let first = symbolPart.unicodeScalars.first {
                set.insert(Int32(first.value))
            }
        }
        return set
    }

    private static func ensureLoaded() -> SherpaOnnxOfflineTtsWrapper? {
        if let existing = ttsWrapper { return existing }
        if initAttempted { return nil }
        initAttempted = true

        guard let modelUrl = Bundle.main.url(
                forResource: "tr_TR-fahrettin-medium",
                withExtension: "onnx",
                subdirectory: "public/tts-tr"
              ),
              let tokensUrl = Bundle.main.url(
                forResource: "tokens",
                withExtension: "txt",
                subdirectory: "public/tts-tr"
              ) else {
            return nil
        }

        allowedCodepoints = loadTokensSet(from: tokensUrl.path)

        let vits = sherpaOnnxOfflineTtsVitsModelConfig(
            model: modelUrl.path,
            tokens: tokensUrl.path,
            noiseScale: 0.667,
            noiseScaleW: 0.8,
            lengthScale: 1.0
        )
        let modelConfig = sherpaOnnxOfflineTtsModelConfig(
            vits: vits,
            numThreads: 2,
            debug: 0,
            provider: "cpu"
        )
        var ttsConfig = sherpaOnnxOfflineTtsConfig(
            model: modelConfig,
            maxNumSentences: 1,
            silenceScale: 0.2
        )
        let wrapper = SherpaOnnxOfflineTtsWrapper(config: &ttsConfig)
        ttsWrapper = wrapper
        return wrapper
    }
    #endif

    private static func cacheUrl(for text: String) -> (String, URL) {
        let norm = TurkishIpaPhonemizer.normalizeText(text)
        let digest = SHA256.hash(data: Data("tr_fahrettin_v1|\(norm)".utf8))
            .prefix(16)
            .map { String(format: "%02x", $0) }
            .joined()
        return (digest, cacheDir.appendingPathComponent("\(digest).wav"))
    }

    static func synthesizeWav(text: String, completion: @escaping (URL?) -> Void) {
        #if canImport(SherpaOnnx)
        let clean = text.trimmingCharacters(in: .whitespacesAndNewlines)
        if clean.isEmpty {
            completion(nil)
            return
        }

        let (key, outUrl) = cacheUrl(for: clean)
        if FileManager.default.fileExists(atPath: outUrl.path),
           let attrs = try? FileManager.default.attributesOfItem(atPath: outUrl.path),
           let size = attrs[.size] as? Int, size > 1024 {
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
                let codepoints = TurkishIpaPhonemizer.phonemizeToCodepoints(
                    clean,
                    allowedCodepoints: allowedCodepoints
                )
                if !codepoints.isEmpty {
                    let genConfig = SherpaOnnxGenerationConfigSwift(
                        silenceScale: 0.2,
                        speed: 0.96,
                        sid: 0,
                        phonemeCodepoints: codepoints
                    )
                    let audio = tts.generateWithConfig(
                        text: "",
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
                            }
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

// MARK: - Microsoft Edge Neural Male TTS Client (Native Swift + Sec-MS-GEC v2 + Disk Cache)
private final class EdgeNeuralTtsClient: NSObject {
    private static let trustedToken = "6A5AA1D4EAFF4E9FB37E23D68491D6F4"
    private static let edgeCopyright = "Copyright (C) Microsoft Corporation. All rights reserved."
    private static var clockOffsetSeconds: Double = 0

    private static let cacheDir: URL = {
        let base = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first!
        let dir = base.appendingPathComponent("liravo_tts_v2", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir
    }()

    // Turkish Broadcast Brand Pronunciation Normalizer (speech-only, keeps visual text authentic!)
    private static let trBrandRules: [(String, String)] = [
        ("\\bOpenAI\\b", "Opın Eyay"),
        ("\\bChatGPT\\b", "Çet Cipiti"),
        ("\\bApple\\b", "Epıl"),
        ("\\biPhone\\b", "Ayfon"),
        ("\\biPad\\b", "Ayped"),
        ("\\bGoogle\\b", "Gugıl"),
        ("\\bMicrosoft\\b", "Maykrosoft"),
        ("\\bNVIDIA\\b", "Envidya"),
        ("\\bSpaceX\\b", "Speys İks"),
        ("\\bYouTube\\b", "Yutub"),
        ("\\bNetflix\\b", "Netfliks"),
        ("\\bSpotify\\b", "Spotifay"),
        ("\\bBBC\\b", "Bibisi"),
        ("\\bGuardian\\b", "Gardiyın"),
        ("\\bPDF\\b", "Pidiyef"),
        ("\\bAI\\b", "Eyay"),
        ("\\bCEO\\b", "Siyo"),
        ("\\bUSB\\b", "Yuesbi"),
    ]

    static func normalizeTurkishForSpeech(_ raw: String) -> String {
        var out = raw
        for (pattern, repl) in trBrandRules {
            if let regex = try? NSRegularExpression(pattern: pattern, options: [.caseInsensitive]) {
                let range = NSRange(out.startIndex..., in: out)
                out = regex.stringByReplacingMatches(in: out, options: [], range: range, withTemplate: repl)
            }
        }
        return out
    }

    private static func swapHalves(_ v: UInt32) -> UInt32 {
        return (v << 16) | (v >> 16)
    }

    private static func swapTerm(_ word: UInt32, _ key: UInt32, _ sw: UInt32, _ ss: UInt32, _ sp: UInt32) -> UInt32 {
        let sum = (word &* key) &+ (swapHalves(word) &* sw)
        let prod = swapHalves(sum) &* ss
        return (swapHalves(prod) &* sp) &+ prod
    }

    private static func swapAndMultiply(_ value: UInt32, _ mults: [UInt32]) -> UInt32 {
        var v = value
        for m in mults {
            v = swapHalves(v) &* m
        }
        return v
    }

    private static func readUInt32LE(_ bytes: [UInt8], _ offset: Int) -> UInt32 {
        return UInt32(bytes[offset])
            | (UInt32(bytes[offset + 1]) << 8)
            | (UInt32(bytes[offset + 2]) << 16)
            | (UInt32(bytes[offset + 3]) << 24)
    }

    private static func writeUInt32LE(_ val: UInt32) -> [UInt8] {
        return [
            UInt8(val & 0xFF),
            UInt8((val >> 8) & 0xFF),
            UInt8((val >> 16) & 0xFF),
            UInt8((val >> 24) & 0xFF),
        ]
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
        return s
            .replacingOccurrences(of: "&", with: "&amp;")
            .replacingOccurrences(of: "<", with: "&lt;")
            .replacingOccurrences(of: ">", with: "&gt;")
            .replacingOccurrences(of: "\"", with: "&quot;")
            .replacingOccurrences(of: "'", with: "&apos;")
    }

    static func resolveNeuralMaleVoice(langCode: String, voiceKey: String) -> (voice: String, locale: String, pitch: String) {
        switch langCode.lowercased() {
        case "tr":
            // Studio Turkish Male Neural voice (tr-TR-AhmetNeural) with 4 distinct natural male profiles — NEVER female Yelda!
            switch voiceKey {
            case "andrew": return ("tr-TR-AhmetNeural", "tr-TR", "-3Hz")
            case "michael": return ("tr-TR-AhmetNeural", "tr-TR", "-6Hz")
            case "brian": return ("tr-TR-AhmetNeural", "tr-TR", "+3Hz")
            default: return ("tr-TR-AhmetNeural", "tr-TR", "+0Hz")
            }
        case "es": return ("es-ES-AlvaroNeural", "es-ES", "+0Hz")
        case "de": return ("de-DE-ConradNeural", "de-DE", "+0Hz")
        case "ja": return ("ja-JP-KeitaNeural", "ja-JP", "+0Hz")
        default:
            switch voiceKey {
            case "andrew": return ("en-US-AndrewNeural", "en-US", "+0Hz")
            case "michael": return ("en-US-GuyNeural", "en-US", "-2Hz")
            case "brian": return ("en-US-BrianNeural", "en-US", "+0Hz")
            default: return ("en-GB-RyanNeural", "en-GB", "+0Hz")
            }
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
        let cleanText = langCode.lowercased() == "tr" ? normalizeTurkishForSpeech(text) : text
        let (voiceName, locale, pitch) = resolveNeuralMaleVoice(langCode: langCode, voiceKey: voiceKey)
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

        var request = URLRequest(url: url, timeoutInterval: 8.0)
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

        // Guard timeout (7.5s max so UI never hangs)
        DispatchQueue.global(qos: .userInitiated).asyncAfter(deadline: .now() + 7.5) {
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

// MARK: - Liravo Native Audio Plugin (Neural Male Studio TTS + Background Audio + Offline Fallback)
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
    private var activeVoiceKey = "george"
    private var activeJsRate: Float = 0.98
    private var currentPauseMs: Double = 0
    private var sessionToken: Int = 0

    override public func load() {
        fallbackSynth.delegate = self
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

    private func pickOfflineFallbackVoice(langCode: String, voiceKey: String) -> (AVSpeechSynthesisVoice?, Float) {
        let prefix: String
        switch langCode.lowercased() {
        case "tr": prefix = "tr-TR"
        case "es": prefix = "es-ES"
        case "de": prefix = "de-DE"
        case "ja": prefix = "ja-JP"
        default: prefix = (voiceKey == "george" || voiceKey == "andrew") ? "en-GB" : "en-US"
        }

        let matching = AVSpeechSynthesisVoice.speechVoices().filter {
            $0.language.lowercased().hasPrefix(prefix.lowercased()) ||
            $0.language.lowercased().hasPrefix(langCode.lowercased())
        }

        let preferredMale = langCode.lowercased() == "tr"
            ? ["Cem"]
            : ["Daniel", "Arthur", "Oliver", "Evan", "Aaron", "Nathan", "Gordon"]

        // Always prioritize highest voice quality (Premium > Enhanced > Default) first,
        // then preferred male narrator. Never artificially lower pitch on compact voices!
        let sorted = matching.sorted { a, b in
            if a.quality.rawValue != b.quality.rawValue {
                return a.quality.rawValue > b.quality.rawValue
            }
            let aMale = preferredMale.contains(where: { a.name.localizedCaseInsensitiveContains($0) }) ? 0 : 1
            let bMale = preferredMale.contains(where: { b.name.localizedCaseInsensitiveContains($0) }) ? 0 : 1
            return aMale < bMale
        }

        let chosen = sorted.first ?? AVSpeechSynthesisVoice(language: prefix)
        return (chosen, 1.0)
    }

    @objc func speakSteps(_ call: CAPPluginCall) {
        let steps = (call.getArray("steps") as? [[String: Any]]) ?? []
        let voiceKey = call.getString("voice") ?? "george"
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

            self.configureAudioSession()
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
                            SherpaTurkishTtsEngine.synthesizeWav(text: nextText) { _ in }
                        } else {
                            EdgeNeuralTtsClient.synthesizeMp3(text: nextText, langCode: nextLang, voiceKey: self.activeVoiceKey, jsRate: self.activeJsRate) { _ in }
                        }
                    }
                }

                let playOrFallback: (URL?) -> Void = { [weak self] audioUrl in
                    DispatchQueue.main.async {
                        guard let self = self, expectedToken == self.sessionToken else { return }
                        if let audioUrl = audioUrl, let player = try? AVAudioPlayer(contentsOf: audioUrl) {
                            self.audioPlayer = player
                            player.delegate = self
                            player.enableRate = true
                            player.rate = max(0.75, min(1.25, self.activeJsRate))
                            player.prepareToPlay()
                            if player.play() {
                                return
                            }
                        }
                        // Offline fallback: AVSpeechSynthesizer (natural pitch 1.0)
                        let (voice, pitch) = self.pickOfflineFallbackVoice(langCode: lang, voiceKey: self.activeVoiceKey)
                        let speechText = lang.lowercased() == "tr" ? EdgeNeuralTtsClient.normalizeTurkishForSpeech(text) : text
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
                    // 1. Primary Turkish: 100% On-Device Neural Voice (k2-fsa/sherpa-onnx + vits-piper-tr_TR-fahrettin-medium)
                    SherpaTurkishTtsEngine.synthesizeWav(text: text) { wavUrl in
                        if let wavUrl = wavUrl {
                            playOrFallback(wavUrl)
                        } else {
                            EdgeNeuralTtsClient.synthesizeMp3(text: text, langCode: lang, voiceKey: self.activeVoiceKey, jsRate: self.activeJsRate) { mp3Url in
                                playOrFallback(mp3Url)
                            }
                        }
                    }
                } else {
                    // 1. Primary Foreign Languages: Edge Neural Male + Disk Cache
                    EdgeNeuralTtsClient.synthesizeMp3(text: text, langCode: lang, voiceKey: self.activeVoiceKey, jsRate: self.activeJsRate) { mp3Url in
                        playOrFallback(mp3Url)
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
            self.currentPauseMs = 0 // already applied via postUtteranceDelay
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
            self.sessionToken += 1
            self.stopInternalPlayers()
            if let prev = self.activeCall {
                self.activeCall = nil
                prev.resolve(["completed": false])
            }
            call.resolve()
        }
    }
}
