# iOS Liquid Glass Kaydırılabilir Navbar ve Okunaklı Tipografi Kılavuzu

## 1. Telegram / YouTube iOS Tarzı Saydam Kaydırılabilir Alt Navbar
- **Geometri:** Ekran kenarlarından 14px içeride, alttan 16px yukarıda yüzen tam kapsül (`border-radius: 999px`).
- **Cam Efekti:** `backdrop-filter: blur(24px) saturate(190%)`, gündüz `rgba(255,255,255,0.72)`, gece `rgba(20,24,34,0.72)` ve ince 1px iç ışık çerçevesi.
- **Kaydırılabilir Seçim Hapı:** Aktif sekme göstergesi anında atlamak yerine `cubic-bezier(0.32, 0.72, 0, 1)` yay eğrisiyle kayar; kullanıcı parmağını bar üzerinde yatay sürüklediğinde (scrub) sekmeler arasında anlık geçiş ve hafif dokunsal titreşim (Haptic Selection) verir.
- **Gerçek Mobil Paketler:** React Native için [react-native-glass-tabs](https://github.com/louaySleman/react-native-glass-tabs), Flutter için [glassy_ui_ios](https://pub.dev/packages/glassy_ui_ios).

## 2. Okunaklı Tipografi Kuralları (İnce ve Küçük Yazıya Son)
- **Minimum Ağırlık:** Gövde metni en az **500 (Medium)**, etiketler ve butonlar **600–700 (SemiBold/Bold)**. Asla 300/Light font kullanılmaz.
- **Minimum Boyutlar:** Diyalog gövdesi **16–17px**, kart başlıkları **15–16px**, ikincil açıklama **12.5–13px**, alt navbar etiketi **11–12px**.
- **Kontrast:** Tüm metin/zemin çiftlerinde WCAG AAA (≥ 7:1) hedeflenir.
