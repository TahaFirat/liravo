# 03 — Profesyonel AI Konuşma Koçu & Güçlü Native iOS Transkript Motoru

## 1. Mevcut Sistemin Neden Bozuk Olduğu (Ekran Görüntüsü Analizi)

Kullanıcının ekran görüntüsünde `"Yes"` cevabına iki kez üst üste `%71` ve `"Got it, that makes total sense! You could also say 'watched the sheep' here..."` dönmesinin **4 kesin nedeni**:

1. **İlgisiz Hikâye Sızıntısı (`src/screens/VoicePracticeScreen.tsx:125-128`):**
   `topicMode === 'news'` iken `activeArticle.segments[0].keyPhrase` (`"watched the sheep"` — Ezop'un *Yalancı Çoban* hikâyesinden!) hedef kalıp olarak atanıyor.
2. **6 Kuraldan İbaret Statik Şablon (`shared/recastEngine.ts:13-221`):**
   Konuşma geçmişi (`messages[]`), diyalog aşaması, soru/kısa cevap ayrımı ve tekrar koruması **sıfır**. 6 sabit İngilizce regex eşleşmezse her turda harfi harfine aynı `"Got it, that makes total sense! You could also say ..."` şablonu dönüyor.
3. **Sahte Telaffuz Puanı (`shared/pronunciationEngine.ts:106-154`):**
   Kullanıcının yazdığı ya da söylediği `"Yes"` metnini `"watched the sheep"` ile karakter düzeyinde Levenshtein mesafesine sokup `(68 + ~0.10*30)` → her seferinde **`%71`** çıkarıyor! Üstelik klavyeyle yazılan metinlere bile telaffuz puanı basıyor!
4. **iOS'ta Native Ses Tanıma (STT) Eksikliği (`src/hooks/useSpeech.ts`):**
   Yalnızca Web Speech API (`webkitSpeechRecognition`) kullanılıyor; iOS `WKWebView` içinde native `SFSpeechRecognizer` + `AVAudioEngine` yok, gerçek zamanlı kelime güven puanı (`confidence`), mikrofon seviye ölçümü (RMS dalga) ve akıllı sessizlik tespiti (VAD) bulunmuyor.

---

## 2. Bölüm A — Endüstri Standardında Native iOS Transkript Motoru (`LiravoSpeechPlugin`)

Speak, ELSA Speak ve Praktika'nın iOS mimarisinden esinlenen **çift-katmanlı, düşük gecikmeli native Swift ses tanıma eklentisi** (`ios/App/App/CapacitorView.swift` içine `LiravoSpeechPlugin` olarak eklenecek):

### 2.1 Native Swift Özellikleri (`SFSpeechRecognizer` + `AVAudioEngine`)
- **İzin Yönetimi (`requestPermissions`):** `SFSpeechRecognizer.requestAuthorization` + `AVAudioSession.requestRecordPermission` temiz ve kullanıcı dostu hata/durum mesajlarıyla yönetilir.
- **Kesintisiz `AVAudioSession` Geçişi:**
  - Dinleme başladığında: `LiravoAudioPlugin` anında durdurulur → oturum `.playAndRecord`, mode `.measurement` / `.voiceChat`, options `[.defaultToSpeaker, .allowBluetoothHFP]` moduna geçer (donanımsal yankı engelleme — AEC).
  - Dinleme bittiğinde: `AVAudioEngine` tap temizlenir ve oturum `.playback` + `.spokenAudio` moduna geri alınır (böylece AI cevabının sesi asla kısık veya kulaklık hatasında kalmaz!).
- **Canlı Akış Transkript (`shouldReportPartialResults = true`):**
  - iOS 16+ üzerinde `addsPunctuation = true` aktif edilir (nokta, virgül, soru işareti otomatik!).
  - `taskHint = .dictation` + aktif senaryoya özel **`contextualStrings`** (ör. kafede `oat latte, croissant, espresso, to go`; haberde aktif başlık kelimeleri) beslenerek öğrenen aksanlarında tanıma doğruluğu büyük ölçüde artırılır!
  - Cihaz içi destek varsa `requiresOnDeviceRecognition` akıllıca değerlendirilir (çevrimdışıysa zorunlu `true`, çevrimiçiyse en yüksek doğruluk için Apple hibrit motoru).
- **Canlı RMS Ses Seviyesi (20 Hz):**
  - `AVAudioEngine.inputNode.installTap` üzerinden her 50 ms'de normalize edilmiş ses şiddeti (`level: 0.0...1.0`) `speechLevel` olayıyla JS'e gönderilir → gerçek zamanlı nefes alan mikrofon dalgası!
- **Kelime Bazlı Akustik Telemetri (`SFTranscriptionSegment`):**
  - Konuşma bittiğinde yalnızca düz metin değil, şu zengin nesne döner:
    ```ts
    export interface SpeechSegmentTelemetry {
      text: string;
      confidence: number; // 0.0 - 1.0 (gerçek akustik tanıma güveni)
      timestampSec: number;
      durationSec: number;
    }
    export interface SpeechFinalResult {
      transcript: string;
      segments: SpeechSegmentTelemetry[];
      durationSec: number;
      avgConfidence: number; // 0 - 100
      wpm: number;           // gerçek segment sürelerinden hesaplı
      pauseCount: number;    // 0.6sn+ duraksama sayısı
      source: 'native-ios' | 'web-speech';
    }
    ```
- **Akıllı Sessizlik Tespiti (Adaptive VAD):**
  - Kullanıcı henüz konuşmaya başlamadan erken kesmez (en az 5 sn bekleme).
  - Konuşma algılandıktan sonra **1.9 saniye** sessizlik olunca (kullanıcı ortada düşünürken sözünü kesmeden!) otomatik sonlandırır veya kullanıcı mikrofona/gönder butonuna basarak anında bitirebilir.
  - İsteğe bağlı **"Önce Kontrol Et / Otomatik Gönder"** anahtarı: Kullanıcı isterse transkripti metin kutusunda görüp düzenleyerek gönderir, isterse eller serbest (hands-free) otomatik gönderimle akıcı sohbet eder.

---

## 3. Bölüm B — Sıfır Tekrarlı, Bağlam Farkında Çok Turlu AI Konuşma Koçu

Tek şablonlu `recastEngine.ts` yerine **3 katmanlı hibrit zekâ mimarisi** (`shared/conversationCoach.ts` + native/HTTP köprüsü):

### Katman 1 — Cihaz İçi Apple Intelligence (`#if canImport(FoundationModels)`, iOS 26+ destekli cihazlar)
- iOS 26+ ve Apple Intelligence destekleyen iPhone'larda (`SystemLanguageModel.default.isAvailable`) doğrudan `LiravoCoachPlugin` üzerinden **%100 ücretsiz, %100 çevrimdışı, %100 özel** gerçek üretken LLM koçu!
- Strict JSON şemasıyla `{ reply, replyTr, naturalUpgrade, feedbackTr, nextHints[2], goalProgress }` üretir.

### Katman 2 — Çevrimiçi Yapılandırılabilir AI Koç (Opsiyonel Hafif API / Cloudflare Worker)
- Ağ varken ve yapılandırılmışsa CORS'suz `LiravoHttp.postJson` üzerinden son 8 mesaj geçmişi + CEFR seviyesi (`A1–B2`) + senaryo hedefleriyle doğal diyalog üretir (zaman aşımı 4.5 sn; yanıt gelmezse anında Katman 3'e düşer).

### Katman 3 — Derin Çevrimdışı Çok Turlu Diyalog Motoru (Asla Bozulmayan, Asla Tekrar Etmeyen Çekirdek!)
İnternet yokken veya Apple Intelligence olmayan cihazlarda bile **gerçek bir dil koçu gibi** davranan akıllı durum makinesi (`shared/conversationCoach.ts`):

1. **6 Gerçek Senaryo + Aşamalı Mikro-Hedefler (Speak Live Roleplays Modeli):**
   - **Haber (`news`):** Aktif haberin gerçek başlığını ve konusunu (teknoloji, ekonomi, bilim, dünya vb.) analiz eder — **asla ilgisiz hikâye kalıbı (`"watched the sheep"`) çekmez!** 4 aşama: *Başlık Tepkisi → Neden/Gerekçe → Kişisel Etki → Özet Görüş*.
   - **Kafe (`cafe`):** *İçecek Siparişi → Boyut/Süt/Buz Özelleştirme → Yan Ürün → Ödeme & Vedalaşma*.
   - **Seyahat (`travel`):** *Geliş Amacı → Yol/Ulaşım Tarifi → Yerel Öneri → Teşekkür & Plan*.
   - **İş (`work`):** *Rol & Güncel Proje → Karşılaşılan Zorluk → Çözüm/Ekip Çalışması → Gelecek Adım*.
   - **Havalimanı (`airport`):** *Pasaport & Check-in → Koltuk/Bagaj Tercihi → Kapı & Uçuş Saati → Güvenlik/Uğurlama*.
   - **Serbest Sohbet (`free` — YENİ!):** Günlük hayat, hobiler, hafta sonu, film/kitap, hedefler üzerine dinamik sohbet.
   - Tüm senaryolar **EN, ES, DE, JA** dillerinin tamamı için özgün başlangıç, takip soruları ve ipuçlarıyla desteklenir!

2. **Diyalog Eylemi & Niyet Sınıflandırıcı (Intent / Dialogue Act Classifier):**
   Kullanıcının tam olarak ne dediğini anlar:
   - **Kısa/Minimal Cevap (`yes`, `no`, `yeah`, `ok`, `maybe`, `sure`, `evet`, tek kelime):**
     - Asla "Harika, watched the sheep de diyebilirsin" demez!
     - Doğal tepki verir + nazikçe genişletmeye teşvik eder:
       - Örn. Haber turunda `"Yes"` → *"Glad you caught it! What stood out to you the most about it?"*
       - Türkçe koç notu: *"Kısa onay güzel! Şimdi bir gerekçe eklemeyi dene: 'Yes, I think it matters because...'"*
   - **Soru Sorma (`?`, `what`, `where`, `how`, `can I`, `could I`, `do you`, `which`):**
     - Önce kullanıcının sorusunu **rol içinde gerçekten yanıtlar** (ör. `"How much is it?"` → `"That comes to $5.50 altogether. Would you like to pay by card or cash?"`), sonra sohbeti bir sonraki aşamaya taşır!
   - **Gerekçe / Fikir Bildirme (`because`, `I think`, `in my opinion`, `I feel`, `honestly`, `actually`):**
     - Kullanıcının bahsettiği anahtar konuyu yansıtır (active listening reflection) ve derinleştirici yeni bir soru sorar!
   - **Türkçe Yazma / Karışık Dil (Code-Switching):**
     - Kullanıcı takılıp Türkçe yazarsa (`"bilmiyorum"`, `"kahve istiyorum"`) bunu algılar ve o cümlenin hedef dildeki doğal karşılığını öğretip sohbeti sürdürür!

3. **Sıkı Tekrar Engelleme (`usedReplyIds` + `turnIndex`):**
   - Her turda kullanılan yanıt ID'si kaydedilir; aynı cümle aynı oturumda **matematiksel olarak bir daha seçilemez**.

4. **40+ Gerçek Türkçe-Konuşan (L1 Interference) Dilbilgisi & Doğallık Kuralı:**
   - EN: `I am agree`, `I am wanting`, `yesterday I go`, `go to home`, `make sport`, `open the light`, `depends of`, `more better`, `I have 25 years`, `he don't`, `she have`, `informations`, `advices`, `explain me`, `discuss about`, `married with`, `listen music`, `very much good`, vb.
   - ES / DE / JA için de en yaygın 8–10 gerçek öğrenen hatası.
   - **Gereksiz yeşil kart yok:** Kullanıcı zaten doğal ve hatasız bir cümle kurduysa zorlama düzeltme gösterilmez; yalnızca temiz bir onay veya istenirse bir üst CEFR düzeyi alternatif sunulur!

---

## 4. Bölüm C — Dürüst, Çok Boyutlu Puanlama & Profesyonel Konuşma Arayüzü

1. **Sahte `%71` Tarihe Karışıyor:**
   - **Klavyeden yazılan mesajlar (`inputMode === 'text'`):** Telaffuz yüzdesi (`%71`) **KESİNLİKLE GÖSTERİLMEZ**! Bunun yerine cümle kalitesine göre nazik etiket (`Doğal`, `Net`, `Geliştirilebilir`) ve varsa 1 satırlık Türkçe koç notu gösterilir.
   - **Mikrofonla söylenen mesajlar (`inputMode === 'voice'`):**
     - Gerçek `SFTranscriptionSegment.confidence` değerlerinden hesaplanan **Telaffuz / Netlik Skoru** (ör. `"Yes"` net söylendiyse **`%96`**!) + **Akıcılık (WPM)** gösterilir.
     - Kelime bazlı renkli alt çizgi: Yeşil (`≥85%`), Amber (`65–84%`), Yumuşak Mercan (`<65%`). Kullanıcı düşük güven skorlu herhangi bir kelimeye dokunursa doğru telaffuzu yavaş hızda dinleyebilir!

2. **Konuşma Ekranı (`VoicePracticeScreen.tsx`) UX Yükseltmeleri:**
   - **Otomatik En Alta Kaydırma (`scrollIntoView`):** Her yeni mesajda ve canlı transkript gelirken sohbet akıcı biçimde en alta iner.
   - **Görev İlerleme Çubuğu:** Üstte kompakt `Hedef 2/4 · Konuyu aç` şeridi (görev tamamlanınca kutlama + özet kartı: toplam tur, ortalama netlik, WPM, öğrenilen yeni kalıplar + tek dokunuşla `Kelimelerim`'e kaydetme!).
   - **Her Baloncukta `TR` Çeviri & Dinle Butonu:** AI mesajına dokunarak dinleme + küçük `TR` düğmesiyle anında Türkçe karşılığını açıp kapatma.
   - **Dinamik Tur İpuçları:** İpucu düğmesi artık hep aynı 2 sabit cümleyi değil, **o anki soruya özel** 2–3 gerçek yanıt önerisini gösterir.
   - **Canlı Transkript Önizleme Kartı:** Mikrofon açıkken gerçek RMS dalga çubukları, canlı akan metin, `İptal` ve `Gönder` butonları net biçimde görünür.

---

## 5. Doğrulama Kriterleri

- [ ] `Konuş` → `Haber` sekmesinde `"Yes"` yazıldığında/söylendiğinde **asla** `%71` ve `"watched the sheep"` dönmez; tutarlı, bağlama uygun ve her tur değişen yanıt üretir.
- [ ] Aynı senaryoda art arda 6 tur sohbet edildiğinde sıfır tekrar yanıt görülür.
- [ ] Yazılı mesajda sahte telaffuz yüzdesi çıkmaz; mikrofonla konuşulan mesajda gerçek kelime bazlı güven skoru ve WPM görünür.
- [ ] iOS'ta mikrofon izni → canlı kısmi transkript → RMS ses dalgası → sessizlikte/butonla otomatik gönderim → AI sesli yanıtı arasında ses oturumu çakışması yaşanmaz.
