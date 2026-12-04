# Kelime & Kalıp Deposu (Lexical Vault) — Ürün ve Veri Tasarımı

Klasik uygulamalardaki statik "Kelime Listesi" kullanıcıyı sıkar çünkü bağlamdan kopuktur. Sarmal’ın **Kelime & Kalıp Deposu**, her kaydı yaşadığı sahneyle ve FSRS-7 bellek eğrisiyle birlikte saklar.

## Temel Yetenekler
1. **Tekil Kelime Değil, Sözcük Öbeği (Lexical Chunk):** Sistem `make`, `up`, `mind` kelimelerini ayrı tutmaz; `make up my mind` bloğunu tek anlamsal birim olarak kaydeder (ayrıca tekil kelime kırılımı da aranabilir).
2. **Sahne Çapası (Scene Anchor):** Her kayıt, ilk kez duyulduğu hikâye bölümünün görseli, tam cümlesi ve orijinal ses klibiyle bağlantılıdır. Kullanıcı bir kalıba dokunduğunda o 4 saniyelik sahne sesini anında tekrar dinler.
3. **Canlı FSRS-7 Durum Etiketleri:**
   - **Güçlü (`R ≥ %90`):** Yeşil/Teal gösterge, uzun kararlılık aralığı.
   - **Tekrar Yakın (`%80 ≤ R < %90`):** Sıcak vurgu; otomatik olarak yarının hikâyesine veya Cep Modu’na aday gösterilir.
   - **Zorlanan / Leech (`lapses ≥ 4`):** Otomatik olarak daha kolay ve görsel ağırlıklı bir A1/A2 bağlamında yeniden sunulur.
4. **Yarının Hikâyesine Sabitle (Pin to Tomorrow):** Kullanıcı özellikle iş toplantısında veya seyahatte kullanmak istediği 3–5 kalıbı sabitler; hikâye motoru ertesi günün senaryosunu mutlaka o kalıpları içerecek şekilde üretir.
5. **Hızlı Arama, Filtreleme & Dışa Aktarma:** Anlık arama (hedef dil, Türkçe anlam veya sahne adı), CEFR (`A1–B2`) filtresi, durum filtresi (`Tümü`, `Tekrar Yakın`, `Hikâyeye Sabit`, `Zorlanan`) ve isteyen ileri kullanıcılar için CSV / Anki `.apkg` dışa aktarma.
