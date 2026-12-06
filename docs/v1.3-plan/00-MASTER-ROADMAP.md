# Liravo v1.3.0 — Master Geliştirme ve Kusursuzlaştırma Planı

Bu klasör, kullanıcının bildirdiği tüm hataları kökünden çözen ve Liravo'yu App Store'da amiral gemisi kalitesine taşıyan **v1.3.0** teknik mimari planlarını içerir. `/goal` komutu verildiğinde tüm fazlar sırasıyla uygulanacak, test edilecek ve iOS App Store'a gönderilmeye hazır hâle getirilecektir.

---

## 1. Tespit Edilen Sorunlar ve Kök Neden Özeti

| # | Bildirilen Sorun | Doğrulanan Kök Neden (Dosya & Satır) | Çözüm Dosyası |
|---|---|---|---|
| **1** | **Ekran kayıyor / üst durum çubuğuyla çakışıyor** (ekran görüntüsünde `07:39` ve pil göstergesi `Konuş` başlığının üstüne biniyor) | `ios/App/App/App.swift:11` `.ignoresSafeArea()` uyguladığı için UIKit `view.safeAreaInsets` değerini `0` döndürüyor; `CapacitorView.swift:85-101` bu `0px` değerini `--native-safe-top` olarak CSS'e yazıyor ve `src/index.css:6` içindeki `env(safe-area-inset-top)` yedeğini eziyor. Ayrıca klavye açılınca `visualViewport` yönetilmediği için ekran kayıyor. | [01-IOS-SAFEAREA-AND-LAYOUT-FIX.md](./01-IOS-SAFEAREA-AND-LAYOUT-FIX.md) |
| **2** | **Tüm Türkçe sesler aynı konuşuyor + doğal/akıcı olmalı + 4 farklı seçenek** | `CapacitorView.swift:535-625` içindeki `SherpaTurkishTtsEngine.synthesizeWav` metodu seçilen `voiceKey` parametresini hiç almıyor ve her zaman tek bir Piper modelini (`tr_TR-fahrettin-medium.onnx`) sabit hızda çalıştırıyor. Ayrıca `AVAudioPlayer.rate` ile çifte hız ölçeklemesi yapılıyor. | [02-TURKISH-VOICES-AND-AUDIO-PRO.md](./02-TURKISH-VOICES-AND-AUDIO-PRO.md) |
| **3** | **Seslerde insan ismi yazmasın** (`David`, `Selim`, `Michael`, `Mert`, `George`, `Kerem` vb. kaldırılsın) | `src/App.tsx:37-46, 627`, `src/hooks/useNaturalAudio.ts:10`, `src/screens/VoicePracticeScreen.tsx:157` içinde kişisel isimler sabit tanımlanmış. | [02-TURKISH-VOICES-AND-AUDIO-PRO.md](./02-TURKISH-VOICES-AND-AUDIO-PRO.md) |
| **4** | **Yapay zeka ile konuşma bozuk: `"Yes"` deyince hep `%71` ve `"watched the sheep"` cevabını tekrar ediyor** | `VoicePracticeScreen.tsx:125-128` ilk hikâyenin (`The Boy Who Cried Wolf`) anahtar kalıbını (`"watched the sheep"`) sohbet hedefi yapıyor. `shared/recastEngine.ts:178-220` yalnızca 6 sabit regex içerdiğinden her mesajda aynı şablonu dönüyor. `shared/pronunciationEngine.ts:106-154` ise `"Yes"` ile `"watched the sheep"` arasındaki harf farkını hesaplayıp her tur `%71` üretiyor. | [03-AI-SPEAKING-COACH-AND-TRANSCRIPT.md](./03-AI-SPEAKING-COACH-AND-TRANSCRIPT.md) |
| **5** | **Transkript kısmı iOS'ta zayıf / güvenilmez** | `src/hooks/useSpeech.ts` yalnızca WebKit `webkitSpeechRecognition` kullanıyor; iOS `WKWebView` içinde native `SFSpeechRecognizer` + `AVAudioEngine` köprüsü yok, canlı RMS ses dalgası, kelime bazlı güven skoru (`SFTranscriptionSegment.confidence`) ve akıllı sessizlik tespiti (VAD) bulunmuyor. | [03-AI-SPEAKING-COACH-AND-TRANSCRIPT.md](./03-AI-SPEAKING-COACH-AND-TRANSCRIPT.md) |
| **6** | **Uygulama geneli profesyonel cila** | Ayarlar menüsünde eski `Liravo v1.1` yazısı (`App.tsx:889`), klavye/scroll sıçramaları, ses önizleme kalitesi ve konuşma turu özet eksikliği. | [04-PRO-POLISH-AND-UPGRADES.md](./04-PRO-POLISH-AND-UPGRADES.md) |

---

## 2. Plan Dokümanları Haritası

1. **[01-IOS-SAFEAREA-AND-LAYOUT-FIX.md](./01-IOS-SAFEAREA-AND-LAYOUT-FIX.md)** — iOS Dynamic Island / Safe-Area kesin çözümü, klavye-duyarlı `visualViewport` kilidi ve tüm ekranların üst/alt boşluk denetimi.
2. **[02-TURKISH-VOICES-AND-AUDIO-PRO.md](./02-TURKISH-VOICES-AND-AUDIO-PRO.md)** — GitHub & Hugging Face Türkçe TTS model karşılaştırması, **Supertonic-3 (`sherpa-onnx`, 123 MB int8, 24 kHz)** ile **4 farklı doğal Türkçe ses (2 Erkek + 2 Kadın)**, sıfır insan ismi politikası ve stüdyo akıcılık optimizasyonu.
3. **[03-AI-SPEAKING-COACH-AND-TRANSCRIPT.md](./03-AI-SPEAKING-COACH-AND-TRANSCRIPT.md)** — Native Swift `LiravoSpeechPlugin` (`SFSpeechRecognizer` + `AVAudioEngine` + kelime güven skoru + VAD), sıfır tekrar garantili çok turlu akıllı diyalog motoru, Apple Intelligence (`FoundationModels`) / hibrit LLM desteği ve dürüst telaffuz/akıcılık puanlaması.
4. **[04-PRO-POLISH-AND-UPGRADES.md](./04-PRO-POLISH-AND-UPGRADES.md)** — Ek profesyonel UX yükseltmeleri, test senaryoları, IPA boyut bütçesi (<200 MB) ve v1.3.0 yayın/doğrulama listesi.

---

## 3. `/goal` Uygulama Sırası (Fazlar)

1. **Faz 1 — iOS Safe-Area & Viewport Kilidi:** `CapacitorView.swift`, `App.swift`, `src/index.css`, `useVisualViewport` ve tüm ekran başlık/alt boşlukları.
2. **Faz 2 — 4 Farklı Doğal Türkçe Ses & İsimsiz Ses Sistemi:** `scripts/bundle_ci_turkish_tts.mjs` (Supertonic-3 int8), `CapacitorView.swift` (`SherpaSupertonicTtsEngine` + çift hız hatası düzeltmesi), `useNaturalAudio.ts`, `App.tsx`, `PodcastPlayerScreen.tsx`, `VoicePracticeScreen.tsx`, `server/ttsService.ts`.
3. **Faz 3 — Native iOS Güçlü Transkript Motoru (`LiravoSpeechPlugin`):** `CapacitorView.swift` (`SFSpeechRecognizer` + `AVAudioEngine` + RMS metering + `SFTranscriptionSegment` confidence/timestamps), `src/native/liravoNative.ts`, `src/hooks/useSpeech.ts`.
4. **Faz 4 — Kusursuz Çok Turlu AI Konuşma Koçu & Dürüst Puanlama:** Yeni `shared/conversationCoach.ts`, güncellenmiş `shared/pronunciationEngine.ts`, `src/screens/VoicePracticeScreen.tsx`, `src/api/client.ts` ve opsiyonel iOS 26 `FoundationModels` native köprüsü.
5. **Faz 5 — Doğrulama, Testler & v1.3.0 Derleme/Yükleme:** Birim testleri (`vitest`), `npm.cmd run build`, CI macOS Xcode arşivi & IPA boyut/içerik denetimi, App Store Connect yüklemesi.

---

## 4. Değişmez Kurallar (Guardrails)

- **Sıfır insan ismi:** Arayüzün hiçbir yerinde `David`, `Selim`, `George`, `Andrew`, `Michael`, `Brian`, `Mert`, `Kerem`, `Demir`, `Kaan`, `Elif`, `Emre` gibi kişi isimleri yer almayacak; yalnızca temiz stil/numara etiketleri (`Ses 1 · Sıcak Erkek` vb.) kullanılacak.
- **Sıfır sahte puan:** Yazılı mesajlarda sahte telaffuz yüzdesi (`%71`) gösterilmeyecek; mikrofonla konuşulanlarda yalnızca gerçek akustik güven skoru (`SFTranscriptionSegment.confidence`) + WPM gösterilecek.
- **Sıfır yerel disk şişmesi:** Büyük ONNX ses modelleri yalnızca GitHub Actions (`GITHUB_ACTIONS=true`) derlemesinde indirilecek; yerel çalışma klasörü ~300 MB altında kalacak.
- **App Store hücresel limit uyumu:** Toplam imzalı IPA boyutu **200 MB** sınırının altında (~136 MB) tutulacak ve ticari dağıtıma uygun lisans (`OpenRAIL-M` / `Apache-2.0` / `CC-BY-4.0`) kullanılacak.
