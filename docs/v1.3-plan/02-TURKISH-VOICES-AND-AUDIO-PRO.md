# 02 — 4 Farklı Doğal Türkçe Ses Mimarisi & İsimsiz Ses Sistemi

## 1. Mevcut Sorunlar

1. **Tüm Türkçe sesler aynı konuşuyor:** `ios/App/App/CapacitorView.swift:535-625` içindeki `SherpaTurkishTtsEngine.synthesizeWav(text:)` metodu `voiceKey` parametresini hiç kabul etmiyor ve her seçimde tek bir modeli (`tr_TR-fahrettin-medium.onnx`) sabit `speed: 0.96` ile çalıştırıyor.
2. **Seslerde kişisel isimler görünüyor:** `src/App.tsx:37-46` ve `627` satırlarında `George · Mert`, `Andrew · Kerem`, `Michael · Demir`, `Brian · Kaan` yazıyor; üst çubukta `EN · Michael` görünüyor. Kullanıcı açıkça **"seslere de isim verme yok david selim falan yazmasın"** dedi.
3. **Doğallık & akıcılık kaybı:**
   - Mevcut el yapımı Swift `TurkishIpaPhonemizer`, `espeak-ng` vurgu/hece istisnalarının tamamını kapsayamadığı için bazı bileşik kelimelerde ve alıntı sözcüklerde robotik/kesik tonlama üretiyor.
   - `CapacitorView.swift:1101` satırında `AVAudioPlayer.rate = self.activeJsRate` uygulanıyor; hem sentez aşamasında (`speed: 0.96` / SSML `rate`) hem oynatıcıda hız değiştirildiği için çifte hız/ton bozulması yaşanıyor.

---

## 2. GitHub & Hugging Face Canlı Araştırma Sonuçları (2026 Güncel)

Tarayıcı üzerinden `k2-fsa/sherpa-onnx`, `rhasspy/piper-voices` ve Hugging Face açık kaynak Türkçe TTS repoları tek tek doğrulandı:

| Model / Repo | Ses Sayısı & Cinsiyet | Kalite & Örnekleme | Boyut (ONNX) | Lisans | iOS `sherpa-onnx` Uyumu |
|---|---|---|---|---|---|
| **`Supertone/supertonic-3`** (`sherpa-onnx-supertonic-3-tts-int8-2026-05-11.tar.bz2`) | **10 farklı stil: 5 Kadın (`F1–F5`) + 5 Erkek (`M1–M5`)** | **24 kHz**, flow-matching, 31 dil (`tr`, `en`, `es`, `de`, `ja` dâhil), doğal Türkçe prosodi | **123 MB** (tek paket int8, tüm 10 ses dâhil!) | **OpenRAIL-M** (App Store ticari dağıtıma uygun) | **Doğrudan yerleşik!** (`sherpaOnnxOfflineTtsSupertonicModelConfig` + `--lang tr`, ek bağımlılık yok) |
| `empiriolabsai/canora-turkish` (Kokoro-82M) | 2 ses (1 Kadın + 1 Erkek) | 24 kHz, 3.44% WER / 4.24 UTMOS | 115 MB (int8) | Apache-2.0 | Özel Kokoro/espeak-tr G2P gerekir |
| `KittenML/kitten-tts-2-mini` | 2 Türkçe Kadın | 24 kHz | 47.5 MB (int4) / 82.7 MB (int8) | Apache-2.0 | Özel ONNX runtime köprüsü gerekir |
| `ozgurguler/piper-tr-antalia-medium` | 1 Kadın (stüdyo seslendirmen) | 22.05 kHz, Piper VITS | 60.6 MB | CC-BY-4.0 | Piper VITS (`sherpa-onnx` uyumlu, tek ses) |
| `ozgurguler/ahenk-cep-tr` | 1 Kadın | 48 kHz, EMA-Lightning | 13.3 MB (int8/fp16) | CC-BY-4.0 | Özel çoklu ONNX boru hattı gerekir |
| `rhasspy/piper-voices` (`dfki`) | 1 Erkek | 22.05 kHz, 8.18% WER | 63.2 MB (20 MB int8) | **CC-BY-NC-SA 4.0** (ticari yasak!) | Tek ses & ticari lisans riskli |
| `sherpa-onnx` Piper (`fahrettin`, `fettah`) | 1 Erkek / 1 Erkek | 22.05 kHz | 64 MB (20 MB int8) | CC0 (ancak upstream `piper-voices`'tan silinme talebi var) | Tekil ses & harici fonemleştirici gerektirir |

---

## 3. Seçilen En İyi Mimari: `Supertonic-3` (Tek Model, 4 Gerçek Farklı Doğal Türkçe Ses + Çevrimdışı 5 Dil!)

### Neden `sherpa-onnx-supertonic-3-tts-int8-2026-05-11`?
1. **Tek 123 MB int8 paketle 4 (hatta 10) tamamen farklı, son derece doğal ve akıcı 24 kHz Türkçe ses:**
   - Eski `tr_TR-fahrettin-medium.onnx` (63 MB) çıkarılıp yerine `sherpa-onnx-supertonic-3-tts-int8` (123 MB) konulduğunda toplam IPA boyutu yalnızca **~136 MB** olur — Apple'ın **200 MB hücresel indirme sınırının** oldukça altında!
2. **Sıfır el yapımı IPA fonemleştirici hatası:**
   - Supertonic-3 doğrudan kendi `unicode_indexer.bin` ve çok dilli metin kodlayıcısı (`extra: ["lang": "tr", "num_steps": "5"]`) ile Türkçe UTF-8 metni doğrudan işler; Türkçe ünlü uyumu, vurgu, virgül/soru tonlaması ve akıcılık Piper'a göre sınıf atlar!
3. **Aynı model hem Türkçe hem İngilizce, İspanyolca, Almanca ve Japonca konuşur:**
   - Uçak modunda (çevrimdışı) yabancı dil hikayeleri bile artık robotik iOS `AVSpeechSynthesizer` yerine 24 kHz nöral Supertonic-3 sesiyle çalar!
4. **Hâlihazırda projeye bağlı `k2-fsa/sherpa-onnx` v2.0.3 SDK'sı içinde native Swift desteği hazır:**
   - `sherpaOnnxOfflineTtsSupertonicModelConfig(durationPredictor:textEncoder:vectorEstimator:vocoder:ttsJson:unicodeIndexer:voiceStyle:)` doğrudan mevcut SPM paketinde yer alır.

*(Not: CI derleme sırasında `sherpa-onnx-supertonic-3-tts-int8-2026-05-11.tar.bz2` içindeki `voice_style.bin` / `sid` eşlemesi otomatik doğrulanacak; herhangi bir sürüm/mimari sürprizine karşı `ozgurguler/piper-tr-antalia-medium` + `fahrettin-int8` + `fettah-int8` + `canora/ahenk` yedek planı da belgelenmiştir.)*

---

## 4. İsimsiz 4 Profesyonel Ses Profili (Sıfır Kişi İsmi!)

İç tanımlayıcılar `'george' | 'andrew' | 'michael' | 'brian'` yerine temiz `'voice_1' | 'voice_2' | 'voice_3' | 'voice_4'` olarak yenilenir (eski kayıtlı tercihler otomatik göç ettirilir).

| ID | Ayarlar Etiketi | Üst Çubuk (Header) | Ton & Karakter | Türkçe (On-Device Supertonic-3) | Yabancı Dil (Online Edge Neural / Offline Supertonic-3) |
|---|---|---|---|---|---|
| `voice_1` | **Ses 1 · Sıcak Erkek** | `Ses 1` | Dengeli, doğal günlük anlatım | `lang: "tr"`, `sid: M1` (doğal erkek 1) | EN: `en-GB-RyanNeural` / `M1` · ES: `es-ES-AlvaroNeural` · DE: `de-DE-ConradNeural` · JA: `ja-JP-KeitaNeural` |
| `voice_2` | **Ses 2 · Derin Erkek** | `Ses 2` | Tok, haber spikeri & hikâye tonu | `lang: "tr"`, `sid: M2` (derin erkek 2) | EN: `en-US-AndrewNeural` / `M2` · ES: `es-MX-JorgeNeural` · DE: `de-DE-KillianNeural` · JA: `ja-JP-KeitaNeural` |
| `voice_3` | **Ses 3 · Akıcı Kadın** | `Ses 3` | Net, canlı ve anlaşılır ton | `lang: "tr"`, `sid: F1` (akıcı kadın 1) | EN: `en-US-AriaNeural` / `F1` · ES: `es-ES-ElviraNeural` · DE: `de-DE-KatjaNeural` · JA: `ja-JP-NanamiNeural` |
| `voice_4` | **Ses 4 · Samimi Kadın** | `Ses 4` | Yumuşak, sohbet ve akşam okuma tonu | `lang: "tr"`, `sid: F2` (samimi kadın 2) | EN: `en-GB-SoniaNeural` / `F2` · ES: `es-MX-DaliaNeural` · DE: `de-DE-AmalaNeural` · JA: `ja-JP-NanamiNeural` |

> **Kesin Kural:** Uygulama arayüzünde, ses önizleme toast mesajlarında, ayarlar sayfasında, konuşma partneri etiketlerinde ve üst barda **hiçbir insan adı** (`David`, `Selim`, `George`, `Michael`, `Andrew`, `Brian`, `Mert`, `Kerem`, `Demir`, `Kaan`) bulunmayacaktır.

---

## 5. Akıcılık ve Ses Kalitesi Optimizasyonları

1. **Çift Hız Ölçekleme Hatasının Giderilmesi (`CapacitorView.swift`):**
   - Supertonic-3 sentezinde hız doğrudan `SherpaOnnxGenerationConfigSwift.speed` üzerinden verilir; `AVAudioPlayer.enableRate` **kapatılır (`false`, rate `1.0`)**.
   - Edge Neural MP3 oynatımında hız zaten SSML `rate` içinde işlendiği için `AVAudioPlayer.rate` tekrar uygulanmaz! Böylece ses perdesi (pitch) ve tınısı asla bozulmaz.
2. **Gelişmiş Türkçe Metin Normalizasyonu (Okuma Öncesi):**
   - Sayılar (`2026` → `iki bin yirmi altı`), yüzdeler (`%85` → `yüzde seksen beş`), ondalıklar (`3,5` → `üç virgül beş`), kısaltmalar (`vb.` → `ve benzeri`, `dr.` → `doktor`, `dk.` → `dakika`, `sa.` → `saat`), teknoloji markaları (`OpenAI`, `iPhone`, `BBC`, `PDF`, `AI`, `Wi-Fi`) ve uzun tire/parantez duraklamaları (`—` → `, `) temizlenir.
   - Uzun paragraflar noktalama işaretlerinden doğal soluk aralıklarına (`silenceScale: 0.25`) bölünür.
3. **Ses Bazlı Önbellek & Anında Önizleme:**
   - Disk önbellek anahtarı `"supertonic3_v1|\(lang)|\(voiceId)|\(speedBucket)|\(normalizedText)"` olur; kullanıcı Ayarlar'da `Ses 1` → `Ses 3` seçtiğinde anında **gerçek Türkçe örnek cümle** o seçilen sesle çalınır ve fark ilk saniyede duyulur!
   - Önbellek 150 MB LRU sınırıyla otomatik temizlenir.
4. **CI Paketleme (`scripts/bundle_ci_turkish_tts.mjs`):**
   - `GITHUB_ACTIONS=true` iken `https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/sherpa-onnx-supertonic-3-tts-int8-2026-05-11.tar.bz2` indirilir ve `dist/tts-supertonic3/` klasörüne çıkarılır (yerel geliştirme makinesinde hiçbir büyük dosya indirilmez).
   - `OpenRAIL-M` atıf metni (`NOTICE-SUPERTONIC.txt`) uygulama paketi ve lisans bilgisine eklenir.

---

## 6. Doğrulama Kriterleri

- [ ] Ayarlar → Ses bölümünde tam 4 seçenek görünür; hiçbirinde kişi ismi yer almaz.
- [ ] Her 4 seçeneğe dokunulduğunda 4 farklı, akıcı ve doğal Türkçe ses (2 farklı erkek + 2 farklı kadın) duyulur.
- [ ] `PodcastPlayerScreen`, `DocumentReaderScreen`, `VoicePracticeScreen` ve `SavedScreen` seçili `voice_1..4` sesini hem Türkçe hem hedef dilde tutarlı kullanır.
- [ ] Toplam imzalı IPA boyutu < 200 MB (`~136 MB`) ve yerel çalışma klasörü ~300 MB altında kalır.
