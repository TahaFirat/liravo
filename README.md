# Sarmal — A1’den B2’ye Bilimsel Dil Edinimi Uygulaması (Tam Yığın PWA)

Klasördeki tüm ürün, tasarım, UX ve mimari spesifikasyonların eksiksiz, test edilmiş ve üretime hazır tam yığın uygulaması.

## Öne Çıkan Özellikler
- **Gerçek `ts-fsrs` v6 (FSRS-7) Motoru:** Çift zaman ölçekli bellek eğrisi (`stability` + `stabilityFast`, `desiredRetention: 0.88`), leech kurtarma (`lapses >= 4`) ve kartsız **Yarının Kişisel Hikâyesi** enjeksiyonu.
- **%95–98 Anlaşılır Girdi (`i+1`) Kapsam Doğrulayıcı:** Hikâye diyaloglarını kullanıcının bilinen kalıp grafiğine göre analiz eder; kapsam %95 altına düşerse zor yan sözcükleri otomatik sadeleştirir.
- **4 Dil · A1 → B2 Görsel Mikro-Hikâyeler:** İngilizce (`EN`), İspanyolca (`ES`), Almanca (`DE`) ve Japonca (`JA`) için 16 tam çok turlu bölüm + kişiselleştirilmiş Yarın bölümü.
- **4 Kademeli Sesli Çıktı Merdiveni:**
  1. **A1 Yankı (Shadowing):** Cihaz içi IPA fonem & kelime düzeyinde yumuşak GOP yüzde çubukları (kırmızı çarpı yok).
  2. **A2 Kalıp Tamamlama:** Doğal bağlamda sözcük öbeği tamamlama.
  3. **B1/B2 AI Rol Yapma:** Michael Long'un **Doğal Yansıma (Conversational Recast)** kuralı, 15 sn *"Neden böyle?"*, **Fısıltı İpucu (Whisper Button)**, canlı WPM ve dolgu kelime telemetrisi.
  4. **B2 4/3/2 Akıcılık Zamanlayıcısı:** Paul Nation'ın 4/3/2 tekniği (`90s → 60s → 45s` ve klasik `4dk → 3dk → 2dk`), WPM hızlanma ölçümü ve öz-değerlendirme rubriği.
- **Kelime & Kalıp Deposu (Lexical Vault):** Sahne görseli çapası, ses klibi, FSRS-7 durum etiketleri, *"Yarının Hikâyesine Sabitle"* ve gerçek **CSV / Anki (`.tsv`)** dışa aktarımı.
- **OLED Eller Serbest Cep Modu:** Yürüyüş/toplu taşıma için otomatik FSRS-7 sesli tekrar döngüsü.
- **iOS Liquid Glass Kaydırılabilir Alt Navbar & 4 WCAG AAA Tema:** Kâğıt, Gece, İsviçre ve Botanik temaları; `blur(24px) saturate(190%)`, parmak/fareyle yatay sürükleme (scrub) ve `cubic-bezier(0.32, 0.72, 0, 1)` yay animasyonu.
- **Paul Nation 4 Şerit Dengesi & Cambridge 600 Saat Çubuğu:** Sahte XP ve seri stresi yerine gerçek edinim metrikleri.
- **Tam Yığın Kalıcılık + Çevrimdışı PWA:** Node 24 yerleşik `node:sqlite` veritabanı + Express 5 API + Service Worker + PostgreSQL (`database/schema.sql`) + Python LiveKit Recast Ajanı (`services/voice-agent/livekit_recast_agent.py`).

## Çalıştırma Komutları
```bash
cd sarmal-app
npm install
npm test          # Tüm FSRS-7, i+1, Recast, GOP ve API testlerini çalıştırır
npm run build     # TypeScript + Vite üretim derlemesi
npm start         # Üretim sunucusunu http://localhost:3001 adresinde başlatır
npm run dev       # Geliştirme modu (API :3001 + Vite :5173)
```
