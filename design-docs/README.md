# Sarmal — A1’den B2’ye Mobil Dil Uygulaması Tam Ürün, Tasarım ve Mimari Paketi

Bu paket, İngilizce ve diğer dilleri (İspanyolca, Almanca, Japonca vb.) sıfırdan (A1) akıcı B2 seviyesine taşıyan **Sarmal** mobil uygulamasını uçtan uca tasarlamak ve geliştirmek için gereken tüm varlıkları içerir.

## Klasör Yapısı

1. **`01_design_assets/`**
   - 5 adet yüksek çözünürlüklü editoryal uygulama görseli (Kapak konsepti, 4 şeritli sarmal mimari şeması, A1 Kafe sahnesi, A2 Tren İstasyonu sahnesi, B1 Tasarım Stüdyosu sahnesi).
   - `design_tokens.json`: Figma Tokens Studio, Flutter ve React Native için 4 tema, okunaklı tipografi ölçeği ve iOS Liquid Glass navbar değerleri.
2. **`02_interactive_prototype/`**
   - `sarmal-final-prototip.html`: Tarayıcıda doğrudan açılabilen, Telegram/YouTube iOS tarzı saydam kaydırılabilir alt navbar’a, okunaklı fontlara ve tam işlevli **Kelime & Kalıp Deposu**’na sahip final etkileşimli prototip.
   - `sarmal-tasarim-yonleri.html`: 4 farklı görsel yönü (Kâğıt, Gece, İsviçre, Botanik) yan yana 3’lü iPhone ekranlarıyla karşılaştıran galeri.
3. **`03_product_and_competitors/`**
   - `01_urun_ozellikleri_ve_prd.md`: A1–B2 tam özellik seti ve ürün gereksinimleri (PRD).
   - `02_rakip_analizi_10_uygulama.md`: Duolingo, Babbel, Busuu, LingQ, Anki, Speak, ELSA Speak, Memrise, Pimsleur ve Drops’un derin analizi ve Sarmal’ın üstünlükleri.
   - `03_kelime_ve_kalip_deposu_spec.md`: Kelime & Kalıp Deposu (Lexical Vault) tam veri ve UX tasarımı.
4. **`04_architecture_and_algorithms/`**
   - `01_sistem_mimarisi_ve_github_repolari.md`: Uçtan uca mobil + backend + sesli AI mimarisi ve 11 doğrulanmış açık kaynak depo.
   - `02_algoritmalar_fsrs7_iplus1_recast.md`: Görünmez FSRS-7, %95–98 Anlaşılır Girdi (`i+1`), Doğal Yansıma (Conversational Recast) ve 4/3/2 akıcılık algoritmaları.
   - `03_veritabani_semasi.sql`: Üretime hazır PostgreSQL şeması.
   - `04_starter_code/`: `fsrs_story_scheduler.ts`, `livekit_recast_agent.py` ve `liquid_glass_navbar_spec.tsx`.
5. **`05_ux_and_ios_guidelines/`**
   - `ios_liquid_glass_navbar_ve_tipografi.md`: iOS 26+ Liquid Glass / Android GPU Blur saydam kaydırılabilir navbar ve okunaklı tipografi kılavuzu.
