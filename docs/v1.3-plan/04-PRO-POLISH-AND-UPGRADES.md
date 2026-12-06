# 04 — Profesyonel Uygulama Cilası, Test Stratejisi ve v1.3.0 Yayın Planı

Bu doküman, temel hatalar çözüldükten sonra Liravo'yu gerçek bir App Store "Editörün Seçimi" seviyesine çıkaracak profesyonel rötuşları ve otomasyon doğrulama planını tanımlar.

---

## 1. Uygulama Geneli Profesyonel Yükseltmeler

### 1.1 Tutarlı İsimsiz Ses Deneyimi (Tüm Ekranlar)
- **`src/App.tsx`:**
  - `MALE_STUDIO_VOICES` kaldırılır → `VOICE_PROFILES` (`Ses 1 · Sıcak Erkek`, `Ses 2 · Derin Erkek`, `Ses 3 · Akıcı Kadın`, `Ses 4 · Samimi Kadın`).
  - Header butonu: `EN · Ses 1` (eski `EN · Michael` yerine).
  - Ayarlar alt bilgisi: eski `Liravo v1.1` yerine `Liravo v1.3` (package.json ile senkronize).
  - Ses seçildiğinde hem kısa Türkçe hem hedef dil önizlemesi anında yeni seçilen gerçek sesle çalınır.
- **`src/screens/PodcastPlayerScreen.tsx` & `src/screens/VoicePracticeScreen.tsx`:**
  - `characterName: 'George'` gibi tüm kalan kişi isimleri temizlenir → nötr rol başlıkları (`Konuşma Koçu`, `Barista`, `Danışma`, `Mülakatçı`, `Check-in Görevlisi`).
- **`src/hooks/useNaturalAudio.ts` & `server/ttsService.ts`:**
  - `VoicePreset = 'voice_1' | 'voice_2' | 'voice_3' | 'voice_4'` (eski `'george' | 'andrew' | 'michael' | 'brian'` kayıtları açılışta otomatik olarak `'voice_1'..'voice_4'` karşılıklarına çevrilir; kimsenin ayarı bozulmaz).

### 1.2 Ses & Oynatıcı Cilası
- **Anında Ses Değişimi:** Kullanıcı dinleme sırasında Ayarlar'dan `Ses 1` → `Ses 3` yaptığında mevcut önbellek temizlenir, bir sonraki cümle (veya mevcut cümle) gecikmesiz yeni seçilen sesle devam eder.
- **Konuşma Hızı Tutarlılığı:** `0.85x`, `0.95x`, `1.0x`, `1.10x` hızları artık yalnızca sentez motoruna tek kez uygulanır (`AVAudioPlayer` çift hız çarpması kaldırılır), böylece ses kalınlaşıp incelmez.
- **Sıfır Tıkırtı / Temiz Geçiş:** `LiravoSpeechPlugin` ile `LiravoAudioPlugin` ortak bir `LiravoAudioSessionCoordinator` üzerinden ses oturumunu paylaşır; mikrofon kapanıp AI konuşmaya başlarken iOS hoparlör/kulaklık kesintisi yaşanmaz.

### 1.3 Haber & Sözlük Sağlamlığı (v1.2.0 Kazanımlarının Korunması)
- `LiravoWidgets` (`Günün Kalıbı` + `Canlı Haber Manşeti`), canlı Guardian/BBC haber akışı ve çok anlamlı Türkçe kelime sözlüğü eksiksiz korunur.
- `VoicePracticeScreen` içindeki AI baloncuğundaki herhangi bir kelimeye dokunulduğunda doğrudan aynı çok anlamlı Türkçe sözlük + tek dokunuşla `Kelimelerim`'e kaydetme çalışır!

### 1.4 Otomatik Yayın & Hata Önleme (v1.3.0)
- `package.json`, `ios/App/App.xcodeproj/project.pbxproj` (hem `App` hem `LiravoWidgets` Debug/Release), `scripts/asc_setup_all.mjs` tümü **`1.3.0`** olarak güncellenir.
- `ios/App/scripts/fix_embedded_framework_plists.sh` korunur (Apple `90208` `onnxruntime.framework` doğrulaması artık her build'de otomatik yeşil geçer).

---

## 2. Kapsamlı Otomatik Test Planı (`vitest`)

`/goal` uygulamasında aşağıdaki yeni birim testleri yazılıp %100 yeşil doğrulanacaktır:

1. **`tests/conversationCoach.test.ts`:**
   - `"Yes"` / `"No"` / `"Ok"` kısa yanıtlarının `"watched the sheep"` veya sabit şablon üretmediğini ve bağlama özel açıcı soru sorduğunu doğrular.
   - Aynı senaryoda art arda 6 turda **sıfır tekrar eden AI yanıtı** üretildiğini doğrular.
   - Soru cümlelerine (`"How much is it?"`, `"Where is gate 12?"`) rol içinde gerçek cevap verildiğini doğrular.
   - 4 dil (`en`, `es`, `de`, `ja`) ve 6 senaryo (`news`, `cafe`, `travel`, `work`, `airport`, `free`) için doğru dilde başlangıç + ipucu + L1 hata yakalama testleri.
   - Yazılı mesajda `pronScore === undefined` olduğunu, mikrofon telemetrisi verildiğinde gerçek `avgConfidence` + `wpm` döndüğünü doğrular.
2. **`tests/voicesAndLayout.test.ts`:**
   - Tüm ses kataloğunun tam 4 benzersiz ses (`voice_1..4`) içerdiğini ve etiketlerde yasaklı insan isimlerinin (`George`, `Andrew`, `Michael`, `Brian`, `David`, `Selim`, `Mert`, `Kerem`, `Demir`, `Kaan`) **sıfır** geçtiğini doğrular.
   - Eski `voicePreset` değerlerinin (`george` → `voice_1`) sorunsuz göç ettiğini doğrular.
   - `src/index.css` içinde `--safe-top` ve `--safe-bottom` kurallarının `max(var(--native-safe-*), env(safe-area-inset-*))` kullandığını doğrular.
3. **Mevcut Testlerin Korunması:**
   - `tests/translationAndNews.test.ts` (5/5 yeşil).
   - `npm.cmd run build` (`tsc --noEmit && vite build && node scripts/bundle_ci_turkish_tts.mjs`) sıfır hata.
   - `scripts/store_preflight_audit.py` + `project.pbxproj` sözdizimi & UUID bütünlüğü kontrolü.

---

## 3. IPA Boyut & Performans Bütçesi (v1.3.0)

| Bileşen | Tahmini Boyut | Not |
|---|---|---|
| Web bundle + Capacitor + Swift + `LiravoWidgets.appex` + `onnxruntime` | ~13 MB | Sıkıştırılmış IPA içi |
| `sherpa-onnx-supertonic-3-tts-int8` (10 stil, 24 kHz, 31 dil) | ~123 MB | Sadece CI'da paketlenir (yerelde 0 MB) |
| **Toplam İmzalı IPA** | **~136 MB** | Apple 200 MB hücresel indirme sınırının altında! |
| Yerel proje klasörü (`c:\Users\Taha\Desktop\liravo`) | **~300 MB** | Sıfır yerel model şişmesi |

---

## 4. `/goal` Tamamlanma Tanımı (Definition of Done)

`/goal` komutu verildiğinde işin bitti sayılması için tüm maddeler yeşil olmalıdır:
1. Tüm 4 teknik dokümandaki değişiklikler eksiksiz kodlanmış ve test edilmiş olacak.
2. `npm.cmd run build` ve tüm birim testleri (`translationAndNews`, `conversationCoach`, `voicesAndLayout`) %100 geçecek.
3. Değişiklikler `main` dalına push edilecek ve GitHub Actions `iOS App Store Build & Upload` (`upload_to_appstore=true`) macOS derlemesi + `altool` yüklemesi hatasız tamamlanacak.
4. Oluşan IPA içinden `Supertonic-3` dosyaları, `LiravoWidgets.appex`, `LiravoSpeechPlugin` ve boyut (<200 MB) doğrulanacak.
5. (İsteğe bağlı / kullanıcı isterse) App Store Connect'te `v1.3.0` incelemeye gönderilecek.
