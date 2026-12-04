# Sistem Mimarisi ve Doğrulanmış Açık Kaynak Depolar (11 Repo)

## Uçtan Uca 4 Katmanlı Mimari
1. **Mobil İstemci (React Native + Expo veya Flutter):**
   - Saydam kaydırılabilir iOS Liquid Glass alt navbar (`react-native-glass-tabs` veya `glassy_ui_ios`).
   - Çevrimdışı SQLite/WatermelonDB yerel önbellek + `ts-fsrs` yerel bellek hesabı.
   - ONNX Runtime Mobile ile cihaz içi telaffuz puanlaması (`pronunciation-scoring`).
2. **Bellek & Müfredat Servisi (FastAPI / Node.js + PostgreSQL + pgvector):**
   - `py-fsrs` ile kullanıcı tekrar loglarından haftalık kişiselleştirilmiş FSRS parametre optimizasyonu.
   - `Lute v3` tarzı çok kelimeli öbek (chunk) kapsama filtresi (%95–98 bilinen oran kontrolü).
   - `FreeLingo` tarzı deterministik A1–B2 CEFR kazanım ağacı.
3. **Gerçek Zamanlı Sesli AI Katmanı (LiveKit Cloud / Self-Hosted):**
   - `livekit/agents` WebRTC oturumu + Silero VAD (akıllı sıra algılama).
   - Streaming STT (Deepgram Nova-3 çok dilli) → Recast yönlendirmeli LLM → `livekit-kokoro` (~80ms TTFB) TTS.
   - `live-voice-tutor` yankı önleme (self-echo mitigation) hattı.
4. **Telaffuz Değerlendirme Servisi (Hibrit Cihaz İçi + Sunucu):**
   - A1–A2 hızlı gölgeleme için cihaz içi ONNX GOP (`pronunciation-scoring`).
   - Çok dilli derin fonem/prozodi analizi için CPU dostu `OpenPronounce` mikroservisi.

## Doğrulanmış 11 Açık Kaynak Depo
1. **[open-spaced-repetition/ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs)** — FSRS-3..FSRS-7 TypeScript zamanlayıcı (`desiredRetention`, `costAdr`, `leech`, `fuzzing`).
2. **[open-spaced-repetition/py-fsrs](https://github.com/open-spaced-repetition/py-fsrs)** — Python FSRS paketi ve kişiselleştirilmiş parametre optimizasyonu.
3. **[LuteOrg/lute-v3](https://github.com/LuteOrg/lute-v3)** — 1.6k+ yıldızlı okuma tabanlı çok kelimeli öbek bilinirlik takibi.
4. **[ArtCC/freelingo](https://github.com/ArtCC/freelingo)** — A1–C2 CEFR müfredat ağacı, seviye tespit ve 50 sesli rol yapma şablonu.
5. **[livekit/agents](https://github.com/livekit/agents)** — WebRTC gerçek zamanlı sesli AI ajan sunucu çatısı.
6. **[taresh18/livekit-kokoro](https://github.com/taresh18/livekit-kokoro)** — ~80ms TTFB açık kaynak Kokoro TTS LiveKit eklentisi.
7. **[oyekamal/live-voice-tutor](https://github.com/oyekamal/live-voice-tutor)** — Hoparlör modunda yapay zekânın kendi sesini duyması (self-echo) sorununa belgelenmiş çözüm.
8. **[Halleck45/OpenPronounce](https://github.com/Halleck45/OpenPronounce)** — İngilizce + 6 dilde Wav2Vec2 fonem telaffuz puanlaması (0.85 insan korelasyonu).
9. **[JamesBelanger/pronunciation-scoring](https://github.com/JamesBelanger/pronunciation-scoring)** — Viterbi forced alignment + GOP skorlama (ONNX/WASM ile %100 cihaz içi).
10. **[louaySleman/react-native-glass-tabs](https://github.com/louaySleman/react-native-glass-tabs)** — iOS 26+ doğal Liquid Glass + Android GPU-blur Telegram tarzı kaydırılabilir alt navbar.
11. **[glassy_ui_ios (pub.dev)](https://pub.dev/packages/glassy_ui_ios)** — Flutter içinde Apple’ın gerçek SwiftUI/UIKit `glassEffect` bileşenleri.
