# 01 — iOS Safe-Area, Çentik Çakışması ve Ekran Kayması Kesin Çözümü

## 1. Sorunun Teknik Analizi (Ekran Görüntüsü Doğrulaması)

Ekran görüntüsünde (`Konuş` ekranı, iPhone Dynamic Island / Çentik):
- Üstte iOS saat (`07:39`), `◀ App Store` geri dönüş bağlantısı, Wi-Fi ve pil (`86`) göstergeleri doğrudan **`Konuş`** başlığı ve **`EN · Michael`** butonunun **üstüne biniyor**.
- Kullanıcı metin kutusuna dokunduğunda veya sayfa kenarından sürüklediğinde ekran dikey olarak kayıyor/sıçrıyor.

### Kök Neden Zinciri (4 Katmanlı Hata)

1. **`ios/App/App/App.swift:10-11`:**
   ```swift
   CapacitorView()
       .ignoresSafeArea()
   ```
   SwiftUI `.ignoresSafeArea()` uyguladığında, içine sarılan `UIViewControllerRepresentable` (`LiravoBridgeViewController`) görünümünün `view.safeAreaInsets` değeri UIKit tarafından **`UIEdgeInsets.zero` (`top: 0, bottom: 0`)** olarak iletilir.

2. **`ios/App/App/CapacitorView.swift:85-101`:**
   ```swift
   let insets = view.safeAreaInsets // .ignoresSafeArea() yüzünden 0 geliyor!
   let topPx = Int(ceil(insets.top)) // 0
   r.style.setProperty('--native-safe-top', '0px');
   ```
   Böylece `--native-safe-top` CSS değişkeni açıkça **`0px`** olarak atanır.

3. **`src/index.css:5-8`:**
   ```css
   :root {
     --safe-top: var(--native-safe-top, env(safe-area-inset-top, 0px));
   }
   ```
   CSS'te `var(--a, fallback)` yalnızca `--a` **tanımsızsa** yedeğe düşer. `--native-safe-top` değeri `0px` olarak tanımlandığı için `env(safe-area-inset-top)` **hiç devreye girmez** ve tüm başlıklar `paddingTop: 10px` ile doğrudan durum çubuğunun altına yapışır!

4. **Klavye ve `WKWebView` Viewport Kayması:**
   - `VoicePracticeScreen.tsx` içindeki `<input type="text">` odaklandığında iOS `WKWebView` dahili scrollView'ı yukarı kaydırmaya çalışır; `isScrollEnabled = false` olsa bile klavye kapandığında `contentOffset.y` sıfırlanmayabilir ve tüm fixed kabuk (`fixed inset-0`) yukarıda takılı kalır.
   - Ayrıca `index.html` viewport etiketinde `maximum-scale=1.0, user-scalable=no` bulunmadığı için `<input>` font boyutu `< 16px` (`text-[15px]`) olduğunda iOS Safari/WKWebView otomatik **zoom-in** yapar ve ekran yanlara/yukarı kayar!

---

## 2. Kesin Çözüm Mimarisi

### 2.1 Native Swift Safe-Area ve Scroll/Klavye Kilidi (`ios/App/App/CapacitorView.swift`)

1. **Gerçek Pencere Safe-Area Okuması:**
   `view.safeAreaInsets` yerine gerçek fiziksel pencere/sahne safe-area değerlerini maksimum alarak hesapla:
   ```swift
   private func resolvedSafeAreaInsets() -> UIEdgeInsets {
       let windowInsets = view.window?.safeAreaInsets
           ?? UIApplication.shared.connectedScenes
               .compactMap { $0 as? UIWindowScene }
               .flatMap { $0.windows }
               .first(where: { $0.isKeyWindow })?.safeAreaInsets
           ?? .zero
       let statusBarHeight = view.window?.windowScene?.statusBarManager?.statusBarFrame.height ?? 0
       let top = max(view.safeAreaInsets.top, windowInsets.top, statusBarHeight)
       let bottom = max(view.safeAreaInsets.bottom, windowInsets.bottom)
       return UIEdgeInsets(top: top, left: windowInsets.left, bottom: bottom, right: windowInsets.right)
   }
   ```
   - **Kritik Kural:** `top == 0` ise `--native-safe-top` değişkenini **hiç yazma** (böylece CSS `env(safe-area-inset-top)` yedeği asla ezilmez).
   - **Çift Enjeksiyon Garantisi:** `WKUserScript` (`atDocumentStart`) + `viewDidAppear` + `viewSafeAreaInsetsDidChange` + `viewDidLayoutSubviews` + `UIApplication.didBecomeActiveNotification` ile ilk boyamadan itibaren tek kare bile zıplama olmadan doğru piksel (`59px` Dynamic Island / `47px` çentik / `20px` SE) uygulanır.

2. **Klavye Kapanışında `contentOffset` Sıfırlama & Scroll Kilidi:**
   - `UIResponder.keyboardWillHideNotification` ve `UIResponder.keyboardDidHideNotification` gözlemcileri eklenerek `webView.scrollView.setContentOffset(.zero, animated: false)` zorlanır.
   - `UIScrollViewDelegate` (`scrollViewDidScroll`) üzerinde ana `webView.scrollView` kayması her zaman `.zero`'a geri kilitlenir (iç `.app-scroll` ve sohbet listesi kendi akıcı iOS momentum kaydırmasını korur).
   - Klavye yüksekliği `--keyboard-height` CSS değişkeni olarak canlı enjekte edilir (`keyboardWillChangeFrameNotification`), böylece `Konuş` ekranındaki mesaj yazma çubuğu klavyenin tam üstüne pürüzsüz oturur ve üst başlık asla yerinden oynamaz!

### 2.2 CSS & Viewport Sertleştirmesi (`index.html` & `src/index.css`)

1. **`index.html`:**
   ```html
   <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover" />
   ```
   - `input, textarea` için iOS otomatik yakınlaştırmasını (auto-zoom) engellemek adına minimum `font-size: 16px` kuralı getirilir.

2. **`src/index.css`:**
   ```css
   :root {
     --safe-top: max(var(--native-safe-top, 0px), env(safe-area-inset-top, 0px));
     --safe-bottom: max(var(--native-safe-bottom, 0px), env(safe-area-inset-bottom, 0px));
     --keyboard-height: 0px;
   }
   ```
   - `html, body, #root` için `height: 100dvh` + `height: 100%` + `touch-action: manipulation` + `overscroll-behavior: none` uygulanır.

3. **Klavye Açıkken Akıllı Alt Dock Gizleme (`App.tsx` & `VoicePracticeScreen.tsx`):**
   - `--keyboard-height > 0` olduğunda (klavye açıkken) yüzen alt 5 sekmeli `LiquidGlassNavbar` yumuşakça gizlenir ve `Konuş` sohbet alanı `paddingBottom: calc(var(--keyboard-height) + 8px)` alır. Böylece mesaj kutusu ile sohbet baloncukları arasında sıfır boşluk veya çakışma olur; klavye kapanınca alt dock anında geri gelir!

---

## 3. Ekran Bazlı Safe-Area Denetim Listesi

| Ekran / Bileşen | Üst Boşluk (`--safe-top`) | Alt Boşluk (`--safe-bottom`) | Klavye / Kaydırma Davranışı |
|---|---|---|---|
| `App.tsx` (`<header>`) | `calc(var(--safe-top) + 8px)` | — | Sabit (`shrink-0`), asla kaymaz |
| `PodcastPlayerScreen.tsx` | `calc(var(--safe-top) + 8px)` | Dock üstü net temizlik | Dahili teleprompter scroll |
| `DocumentReaderScreen.tsx` | `calc(var(--safe-top) + 10px)` | `calc(var(--safe-bottom) + 14px)` | Alt çekmece safe-area uyumlu |
| `VoicePracticeScreen.tsx` | `App.tsx` sabit header altında | Klavye kapalı: dock + 10px; açık: `var(--keyboard-height) + 8px` | Sadece mesaj listesi kayar, yeni mesajda otomatik en alta iner |
| `HomeScreen.tsx` / `LandingScreen.tsx` / `SavedScreen.tsx` | `App.tsx` sabit header altında | `calc(max(10px, var(--safe-bottom)) + 88px)` | `.app-scroll` momentum kaydırma |
| `Toast.tsx` | `calc(var(--safe-top) + 12px)` | — | Dynamic Island altında görünür |
| `LiquidGlassNavbar.tsx` | — | `calc(max(10px, var(--safe-bottom)))` | Klavye açıkken gizlenir |

---

## 4. Doğrulama Kriterleri

- [ ] iPhone Dynamic Island (`safeAreaInsets.top = 59`) ve çentikli iPhone (`47`) modellerinde üst başlık durum çubuğundan net biçimde aşağıda başlıyor.
- [ ] `Konuş` ekranında metin kutusuna dokunup yazı yazıp klavyeyi kapatınca ekran `0px` sapma ile eski konumunda kalıyor (sıfır zoom, sıfır kayma).
- [ ] Yatay veya dikey dış sürüklemede arka plan beyaz/siyah boşluk sızdırmıyor (`overscroll-behavior: none` + `UIScrollView` kilitli).
