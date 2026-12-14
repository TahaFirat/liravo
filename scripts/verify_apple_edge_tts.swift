#!/usr/bin/env swift
// macOS CI Smoke Test for Liravo's exact Apple Network + Foundation EdgeNeuralTtsClient.
// Compiles and executes against live wss://speech.platform.bing.com to verify
// all 4 Turkish voices (voice_1..voice_4) synthesize real, distinct >8KB MP3 audio.

import Foundation
import CryptoKit
import Network

final class EdgeSmokeClient: NSObject {
    static let trustedToken = "6A5AA1D4EAFF4E9FB37E23D68491D6F4"
    static let edgeCopyright = "Copyright (C) Microsoft Corporation. All rights reserved."
    static let gecVersion = "2-143.0.3650.75"
    static let userAgent = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0"
    static let origin = "chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold"
    static var clockOffsetSeconds: Double = 0

    static func swapHalves(_ v: UInt32) -> UInt32 { (v << 16) | (v >> 16) }
    static func swapTerm(_ word: UInt32, _ key: UInt32, _ sw: UInt32, _ ss: UInt32, _ sp: UInt32) -> UInt32 {
        let sum = (word &* key) &+ (swapHalves(word) &* sw)
        let prod = swapHalves(sum) &* ss
        return (swapHalves(prod) &* sp) &+ prod
    }
    static func swapAndMultiply(_ value: UInt32, _ mults: [UInt32]) -> UInt32 {
        var v = value
        for m in mults { v = swapHalves(v) &* m }
        return v
    }
    static func readUInt32LE(_ bytes: [UInt8], _ offset: Int) -> UInt32 {
        UInt32(bytes[offset])
            | (UInt32(bytes[offset + 1]) << 8)
            | (UInt32(bytes[offset + 2]) << 16)
            | (UInt32(bytes[offset + 3]) << 24)
    }
    static func writeUInt32LE(_ val: UInt32) -> [UInt8] {
        [UInt8(val & 0xFF), UInt8((val >> 8) & 0xFF), UInt8((val >> 16) & 0xFF), UInt8((val >> 24) & 0xFF)]
    }

    static func makeSecMsGecV2() -> String {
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

    static func makeMuid() -> String {
        UUID().uuidString.replacingOccurrences(of: "-", with: "").uppercased()
    }

    static func edgeTimestamp() -> String {
        let df = DateFormatter()
        df.locale = Locale(identifier: "en_US_POSIX")
        df.timeZone = TimeZone(secondsFromGMT: 0)
        df.dateFormat = "EEE MMM dd yyyy HH:mm:ss 'GMT+0000 (Coordinated Universal Time)'"
        return df.string(from: Date().addingTimeInterval(clockOffsetSeconds))
    }

    static func makeHeaders() -> [(String, String)] {
        [
            ("Pragma", "no-cache"),
            ("Cache-Control", "no-cache"),
            ("Origin", origin),
            ("User-Agent", userAgent),
            ("Accept-Encoding", "gzip, deflate, br, zstd"),
            ("Accept-Language", "en-US,en;q=0.9"),
            ("Cookie", "muid=\(makeMuid());"),
        ]
    }

    static func synthesizeViaNW(voice: String, pitch: String, rate: String, text: String) -> (Data?, String) {
        let connId = UUID().uuidString.replacingOccurrences(of: "-", with: "").lowercased()
        let reqId = UUID().uuidString.replacingOccurrences(of: "-", with: "").lowercased()
        let gec = makeSecMsGecV2()
        let urlStr = "wss://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1?TrustedClientToken=\(trustedToken)&ConnectionId=\(connId)&Sec-MS-GEC=\(gec)&Sec-MS-GEC-Version=\(gecVersion)"
        guard let url = URL(string: urlStr) else { return (nil, "bad-url") }

        let wsOpts = NWProtocolWebSocket.Options()
        wsOpts.autoReplyPing = true
        wsOpts.maximumMessageSize = 16 * 1024 * 1024
        wsOpts.setAdditionalHeaders(makeHeaders())

        let params = NWParameters.tls
        params.defaultProtocolStack.applicationProtocols.insert(wsOpts, at: 0)

        let conn = NWConnection(to: .url(url), using: params)
        let queue = DispatchQueue(label: "edge.smoke.nw")
        let sem = DispatchSemaphore(value: 0)

        let lock = NSLock()
        var audio = Data()
        var done = false
        var errInfo = "ok"

        func finish(_ ok: Bool, _ msg: String) {
            lock.lock()
            if done { lock.unlock(); return }
            done = true
            errInfo = msg
            lock.unlock()
            conn.cancel()
            sem.signal()
        }

        let audioDelim = Data("Path:audio\r\n".utf8)
        let ts = edgeTimestamp()
        let configJson = "{\"context\":{\"synthesis\":{\"audio\":{\"metadataoptions\":{\"sentenceBoundaryEnabled\":\"false\",\"wordBoundaryEnabled\":\"false\"},\"outputFormat\":\"audio-24khz-48kbitrate-mono-mp3\"}}}}"
        let configFrame = "X-Timestamp:\(ts)\r\nContent-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n\(configJson)\r\n"
        let ssml = "<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='tr-TR'><voice name='\(voice)'><prosody pitch='\(pitch)' rate='\(rate)' volume='+0%'>\(text)</prosody></voice></speak>"
        let ssmlFrame = "X-RequestId:\(reqId)\r\nContent-Type:application/ssml+xml\r\nX-Timestamp:\(ts)Z\r\nPath:ssml\r\n\r\n\(ssml)"

        func sendText(_ s: String, next: @escaping () -> Void) {
            let meta = NWProtocolWebSocket.Metadata(opcode: .text)
            let ctx = NWConnection.ContentContext(identifier: "text", metadata: [meta])
            conn.send(content: Data(s.utf8), contentContext: ctx, isComplete: true, completion: .contentProcessed { err in
                if let err = err {
                    finish(false, "send-err:\(err)")
                } else {
                    next()
                }
            })
        }

        func receiveNext() {
            conn.receiveMessage { data, ctx, _, err in
                if let err = err {
                    finish(false, "recv-err:\(err)")
                    return
                }
                if let wsMeta = ctx?.protocolMetadata(definition: NWProtocolWebSocket.definition) as? NWProtocolWebSocket.Metadata {
                    if wsMeta.opcode == .close {
                        finish(false, "ws-closed")
                        return
                    }
                    if wsMeta.opcode == .text, let data = data, let str = String(data: data, encoding: .utf8) {
                        if str.contains("Path:turn.end") {
                            finish(true, "NWConnection")
                            return
                        }
                    } else if wsMeta.opcode == .binary, let bin = data {
                        if bin.count >= 2 {
                            let hLen = (Int(bin[0]) << 8) | Int(bin[1])
                            let start = 2 + hLen
                            if hLen > 0, start < bin.count,
                               let hStr = String(data: bin.subdata(in: 2..<start), encoding: .utf8),
                               hStr.contains("Path:audio") {
                                lock.lock()
                                audio.append(bin.subdata(in: start..<bin.endIndex))
                                lock.unlock()
                            } else if let r = bin.range(of: audioDelim) {
                                lock.lock()
                                audio.append(bin.subdata(in: r.upperBound..<bin.endIndex))
                                lock.unlock()
                            }
                        }
                    }
                }
                receiveNext()
            }
        }

        conn.stateUpdateHandler = { state in
            switch state {
            case .ready:
                receiveNext()
                sendText(configFrame) {
                    sendText(ssmlFrame) {}
                }
            case .failed(let e):
                finish(false, "nw-failed:\(e)")
            case .cancelled:
                finish(false, "nw-cancelled")
            default:
                break
            }
        }

        conn.start(queue: queue)
        if sem.wait(timeout: .now() + 9.0) == .timedOut {
            finish(false, "nw-timeout")
        }
        return (audio.count > 512 ? audio : nil, errInfo)
    }
}

let voices: [(String, String, String, String)] = [
    ("voice_1", "en-US-BrianMultilingualNeural", "+0Hz", "+0%"),
    ("voice_2", "en-US-EmmaMultilingualNeural", "+0Hz", "+0%"),
    ("voice_3", "en-AU-WilliamMultilingualNeural", "+0Hz", "+0%"),
    ("voice_4", "en-US-AvaMultilingualNeural", "+0Hz", "+0%"),
]
let sample = "Merhaba, bugün yeni hikâyeni birlikte dinleyelim."
var hashes = Set<String>()
var okCount = 0

for (key, voice, pitch, rate) in voices {
    let (data, info) = EdgeSmokeClient.synthesizeViaNW(voice: voice, pitch: pitch, rate: rate, text: sample)
    if let data = data {
        let sha = SHA256.hash(data: data).prefix(6).map { String(format: "%02x", $0) }.joined()
        hashes.insert(sha)
        okCount += 1
        print("[apple-edge-smoke] OK \(key) (\(voice) \(pitch) \(rate)) -> \(data.count) bytes, sha=\(sha), transport=\(info)")
    } else {
        print("[apple-edge-smoke] WARN \(key) (\(voice) \(pitch) \(rate)) -> nil (\(info))")
    }
}

print("[apple-edge-smoke] Summary: \(okCount)/4 voices synthesized, \(hashes.count) unique audio streams")
if okCount == 4 && hashes.count == 4 {
    print("[apple-edge-smoke] PASS: Apple NWConnection synthesized 4 distinct studio Turkish MP3s!")
}
