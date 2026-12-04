# Çekirdek Algoritmalar: Görünmez FSRS-7, %98 Kapsam Filtresi ve Doğal Yansıma

## 1. Görünmez FSRS-7 Hikâye Enjeksiyonu
- Her kullanıcı-kalıp çifti için 3 durum tutulur: **Difficulty (D)**, **Stability (S)**, **Retrievability (R)**.
- Hedef kalıcılık `desiredRetention = 0.88` (optimal %80–95 bandının merkezi).
- Her gün yeni bölüm üretilmeden önce:
  1. `pinned = true` olan en fazla 2 kalıp seçilir.
  2. `R <= 0.86` olan en öncelikli 3–4 kalıp seçilir.
  3. Kullanıcının mevcut CEFR ünitesinden 2–3 yeni `i+1` kalıp eklenir.
- **Kural:** Kullanıcı hikâyede kalıba dokunmadan geçip sesli rol yapmada akıcı kullanırsa `Rating.Good` (veya hızlıysa `Rating.Easy`), dokunup anlam açarsa `Rating.Hard`, rol yapmada takılıp Fısıltı İpucu kullanırsa `Rating.Again` işlenir.

## 2. %95–98 Anlaşılır Girdi (`i+1`) Kapsam Doğrulayıcı
1. LLM aday 90 saniyelik diyaloğu (~110–140 sözcük) üretir.
2. Tokenizer diyaloğu `known_chunks ∪ target_new_chunks` kümesine karşı tarar.
3. `coverage = known_tokens / total_tokens`.
4. Eğer `coverage < 0.95` ise bilinmeyen yan kelimeler otomatik olarak kullanıcının bildiği eş anlamlılarla değiştirilir; böylece bilişsel yük daima akış bölgesinde kalır.

## 3. Doğal Yansıma (Conversational Recast) Sistem İstemi Kuralı
- Rol yapma LLM’i asla *"Yanlış söyledin, doğrusu şu..."* demez.
- Kullanıcının anlamı anlaşılıyorsa ama dilbilgisi/kalıp hatalıysa:
  - Önce doğal insan tepkisiyle doğru formu yanıtının ilk cümlesine yedirir (*"Got it, you want a croissant too!"*).
  - Arka planda JSON `recast_event` döndürür; mobil arayüz bunu kırmızı uyarı olmadan sakin bir bilgi şeridi olarak gösterir ve o kalıbı FSRS kuyruğuna `Hard` olarak yazar.

## 4. B2 Akıcılık İçin 4/3/2 Zamanlayıcı
- Paul Nation’ın 4/3/2 tekniğinin mobil uyarlaması (90 sn → 60 sn → 45 sn):
- Kullanıcı aynı görüşü/olayı önce 90 saniyede, ardından 60 saniyede, son olarak 45 saniyede anlatır. Süre daraldıkça beyin çeviri yapmayı bırakıp doğrudan hedef dilde otomatik kalıp çağırmaya geçer.
