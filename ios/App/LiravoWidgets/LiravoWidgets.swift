import SwiftUI
import WidgetKit

// MARK: - Editorial Theme Tokens (Warm Paper & Obsidian Ink — Matches Liravo App)

private struct LiravoEditorialPalette {
    let bg: Color
    let surface: Color
    let ink: Color
    let secondary: Color
    let accent: Color
    let rule: Color

    static func forScheme(_ scheme: ColorScheme) -> LiravoEditorialPalette {
        if scheme == .dark {
            return LiravoEditorialPalette(
                bg: Color(red: 0.067, green: 0.075, blue: 0.094),       // #111318
                surface: Color(red: 0.114, green: 0.125, blue: 0.157),  // #1D2028
                ink: Color(red: 0.961, green: 0.949, blue: 0.922),      // #F5F2EB
                secondary: Color(red: 0.659, green: 0.643, blue: 0.608),// #A8A49B
                accent: Color(red: 0.898, green: 0.541, blue: 0.329),   // #E58A54
                rule: Color(red: 0.176, green: 0.192, blue: 0.235)      // #2D313C
            )
        }
        return LiravoEditorialPalette(
            bg: Color(red: 0.969, green: 0.961, blue: 0.941),           // #F7F5F0
            surface: Color(red: 0.933, green: 0.918, blue: 0.886),      // #EEEAE2
            ink: Color(red: 0.090, green: 0.086, blue: 0.078),          // #171614
            secondary: Color(red: 0.420, green: 0.396, blue: 0.365),    // #6B655D
            accent: Color(red: 0.784, green: 0.353, blue: 0.196),       // #C85A32
            rule: Color(red: 0.898, green: 0.875, blue: 0.831)          // #E5DFD4
        )
    }
}

private extension View {
    @ViewBuilder
    func liravoWidgetBackground<Background: View>(
        @ViewBuilder _ content: () -> Background
    ) -> some View {
        if #available(iOS 17.0, *) {
            self.containerBackground(for: .widget, content: content)
        } else {
            self.background(content())
        }
    }
}

private extension WidgetConfiguration {
    func liravoContentMarginsDisabled() -> some WidgetConfiguration {
        if #available(iOS 17.0, *) {
            return self.contentMarginsDisabled()
        } else {
            return self
        }
    }
}

// MARK: - 1. Günün Kalıbı (Editorial Word & Idiom Widget)

struct LiravoPhraseCard: Codable, Hashable {
    let phrase: String
    let ipa: String
    let turkish: String
    let example: String
    let exampleTr: String
    let level: String
}

private enum LiravoPhraseCatalog {
    static let items: [LiravoPhraseCard] = [
        LiravoPhraseCard(phrase: "could I grab", ipa: "/kʊd aɪ ɡræb/", turkish: "alabilir miyim", example: "Hi, could I grab an iced oat latte to go?", exampleTr: "Merhaba, paket olarak soğuk yulaf sütlü latte alabilir miyim?", level: "A2"),
        LiravoPhraseCard(phrase: "have a lot on my plate", ipa: "/hæv ə lɒt ɒn maɪ pleɪt/", turkish: "işim başımdan aşkın", example: "Sorry I missed your call, I have a lot on my plate this week.", exampleTr: "Aramanı kaçırdığım için kusura bakma, bu hafta işim başımdan aşkın.", level: "B1"),
        LiravoPhraseCard(phrase: "silver lining", ipa: "/ˈsɪlvər ˈlaɪnɪŋ/", turkish: "işin iyi yanı, umut ışığı", example: "Every setback hides a small silver lining.", exampleTr: "Her aksiliğin içinde küçük bir iyi yan saklıdır.", level: "B2"),
        LiravoPhraseCard(phrase: "at the top of his lungs", ipa: "/æt ðə tɒp əv hɪz lʌŋz/", turkish: "avazı çıktığı kadar", example: "The boy shouted for help at the top of his lungs.", exampleTr: "Çocuk avazı çıktığı kadar yardım diye bağırdı.", level: "B1"),
        LiravoPhraseCard(phrase: "can't help feeling", ipa: "/kɑːnt hɛlp ˈfiːlɪŋ/", turkish: "elimde olmadan hissetmek", example: "I can't help feeling we missed a simpler solution.", exampleTr: "Daha basit bir çözümü kaçırdığımızı hissetmeden edemiyorum.", level: "B1"),
        LiravoPhraseCard(phrase: "in the long run", ipa: "/ɪn ðə lɒŋ rʌn/", turkish: "uzun vadede", example: "Daily listening pays off remarkably in the long run.", exampleTr: "Her gün dinleme yapmak uzun vadede fazlasıyla karşılığını verir.", level: "B1"),
        LiravoPhraseCard(phrase: "read between the lines", ipa: "/riːd bɪˈtwiːn ðə laɪnz/", turkish: "satır aralarını okumak", example: "If you read between the lines, she wants more time.", exampleTr: "Satır aralarını okursan, daha fazla zaman istediğini anlarsın.", level: "B2"),
        LiravoPhraseCard(phrase: "take it for granted", ipa: "/teɪk ɪt fɔːr ˈɡrɑːntɪd/", turkish: "cepte görmek, kıymetini bilmemek", example: "We often take quiet mornings for granted.", exampleTr: "Sessiz sabahların kıymetini çoğu zaman bilmiyoruz.", level: "B2"),
        LiravoPhraseCard(phrase: "only to find", ipa: "/ˈoʊnli tuː faɪnd/", turkish: "bakıp da ... görmek", example: "They rushed up the hill, only to find nobody there.", exampleTr: "Tepeye koştular ama orada kimsenin olmadığını gördüler.", level: "B1"),
        LiravoPhraseCard(phrase: "call it a day", ipa: "/kɔːl ɪt ə deɪ/", turkish: "bugünlük paydos etmek", example: "We've finished the draft — let's call it a day.", exampleTr: "Taslağı bitirdik, bugünlük paydos edelim.", level: "B1"),
        LiravoPhraseCard(phrase: "on the same page", ipa: "/ɒn ðə seɪm peɪdʒ/", turkish: "aynı fikirde olmak", example: "Let's review the notes so everyone is on the same page.", exampleTr: "Herkesin aynı fikirde olması için notları gözden geçirelim.", level: "B1"),
        LiravoPhraseCard(phrase: "break the ice", ipa: "/breɪk ði aɪs/", turkish: "buzları eritmek", example: "A short story is a warm way to break the ice.", exampleTr: "Kısa bir hikâye buzları eritmenin sıcak bir yoludur.", level: "A2"),
        LiravoPhraseCard(phrase: "a bit too busy", ipa: "/ə bɪt tuː ˈbɪzi/", turkish: "biraz fazla kalabalık", example: "The layout feels a bit too busy on a small screen.", exampleTr: "Tasarım küçük ekranda biraz fazla kalabalık duruyor.", level: "B1"),
        LiravoPhraseCard(phrase: "hinges on", ipa: "/ˈhɪndʒɪz ɒn/", turkish: "... bağlı olmak", example: "The whole release hinges on clear, natural audio.", exampleTr: "Tüm sürüm, net ve doğal sese bağlı.", level: "B2"),
        LiravoPhraseCard(phrase: "get the hang of", ipa: "/ɡɛt ðə hæŋ əv/", turkish: "elini alıştırmak, kavramak", example: "After three days, you really get the hang of it.", exampleTr: "Üç gün sonra gerçekten elin alışıyor.", level: "B1"),
        LiravoPhraseCard(phrase: "out of the blue", ipa: "/aʊt əv ðə bluː/", turkish: "durup dururken, aniden", example: "An old friend texted me completely out of the blue.", exampleTr: "Eski bir arkadaşım durup dururken mesaj attı.", level: "B1"),
        LiravoPhraseCard(phrase: "keep an eye on", ipa: "/kiːp æn aɪ ɒn/", turkish: "göz kulak olmak", example: "Could you keep an eye on my bag for a minute?", exampleTr: "Bir dakikalığına çantama göz kulak olabilir misin?", level: "A2"),
        LiravoPhraseCard(phrase: "make up your mind", ipa: "/meɪk ʌp jʊər maɪnd/", turkish: "kararını vermek", example: "Take your time before you make up your mind.", exampleTr: "Kararını vermeden önce acele etme.", level: "A2"),
        LiravoPhraseCard(phrase: "worth the wait", ipa: "/wɜːrθ ðə weɪt/", turkish: "beklemeye değer", example: "Fresh espresso at sunrise is always worth the wait.", exampleTr: "Gün doğumunda taze espresso her zaman beklemeye değer.", level: "A2"),
        LiravoPhraseCard(phrase: "second nature", ipa: "/ˈsɛkənd ˈneɪtʃər/", turkish: "ikinci doğa, alışkanlık", example: "Soon, natural phrasing becomes second nature.", exampleTr: "Yakında doğal ifade kullanmak alışkanlığa dönüşür.", level: "B2"),
        LiravoPhraseCard(phrase: "for nothing", ipa: "/fɔːr ˈnʌθɪŋ/", turkish: "boşuna, nafile", example: "None of your quiet daily practice is for nothing.", exampleTr: "Sessiz günlük pratiğinin hiçbiri boşuna değil.", level: "A2"),
        LiravoPhraseCard(phrase: "cut corners", ipa: "/kʌt ˈkɔːrnərz/", turkish: "kolaya kaçmak", example: "Good craftsmanship never cuts corners on detail.", exampleTr: "İyi işçilik detaylarda asla kolaya kaçmaz.", level: "B2"),
        LiravoPhraseCard(phrase: "once in a while", ipa: "/wʌns ɪn ə waɪl/", turkish: "arada bir", example: "Step back once in a while to see how far you've come.", exampleTr: "Ne kadar yol aldığını görmek için arada bir geriye bak.", level: "A2"),
        LiravoPhraseCard(phrase: "bring to the table", ipa: "/brɪŋ tuː ðə ˈteɪbəl/", turkish: "katkı sunmak", example: "Every teammate brings a fresh perspective to the table.", exampleTr: "Her ekip arkadaşı masaya taze bir bakış açısı getirir.", level: "B2"),
        LiravoPhraseCard(phrase: "by all means", ipa: "/baɪ ɔːl miːnz/", turkish: "elbette, tabii ki", example: "If you want to replay that line, by all means do.", exampleTr: "O satırı tekrar dinlemek istersen, elbette dinle.", level: "B1"),
        LiravoPhraseCard(phrase: "slow and steady", ipa: "/sloʊ ænd ˈstɛdi/", turkish: "yavaş ama istikrarlı", example: "Slow and steady wins every language marathon.", exampleTr: "Yavaş ama istikrarlı olmak her dil maratonunu kazandırır.", level: "A2"),
        LiravoPhraseCard(phrase: "bear in mind", ipa: "/bɛər ɪn maɪnd/", turkish: "akılda tutmak", example: "Bear in mind that context beats memorizing isolated lists.", exampleTr: "Bağlamın tekil listeler ezberlemekten üstün olduğunu akılda tut.", level: "B2"),
        LiravoPhraseCard(phrase: "get straight to the point", ipa: "/ɡɛt streɪt tuː ðə pɔɪnt/", turkish: "doğrudan konuya girmek", example: "Good news briefings get straight to the point.", exampleTr: "İyi haber bültenleri doğrudan konuya girer.", level: "B1"),
        LiravoPhraseCard(phrase: "lose track of time", ipa: "/luːz træk əv taɪm/", turkish: "zamanın nasıl geçtiğini anlamamak", example: "I completely lost track of time reading that chapter.", exampleTr: "O bölümü okurken zamanın nasıl geçtiğini hiç anlamadım.", level: "B1"),
        LiravoPhraseCard(phrase: "food for thought", ipa: "/fuːd fɔːr θɔːt/", turkish: "düşündürücü fikir", example: "That essay left me with plenty of food for thought.", exampleTr: "O makale bana üzerinde düşünecek çok şey bıraktı.", level: "B2"),
        LiravoPhraseCard(phrase: "piece of cake", ipa: "/piːs əv keɪk/", turkish: "çocuk oyuncağı, çok kolay", example: "Once you hear the rhythm, the phrasing is a piece of cake.", exampleTr: "Ritmi bir kez duyunca ifade biçimi çocuk oyuncağı oluyor.", level: "A2"),
        LiravoPhraseCard(phrase: "wrap up", ipa: "/ræp ʌp/", turkish: "toparlayıp bitirmek", example: "Let's wrap up with a two-minute speaking recap.", exampleTr: "İki dakikalık konuşma özetiyle toparlayıp bitirelim.", level: "B1"),
        LiravoPhraseCard(phrase: "in a nutshell", ipa: "/ɪn ə ˈnʌtʃɛl/", turkish: "özetle, kısacası", example: "In a nutshell, immersion builds instinct faster than rules.", exampleTr: "Kısacası, dile maruz kalmak kurallardan daha hızlı sezgi kazandırır.", level: "B2"),
        LiravoPhraseCard(phrase: "keep up with", ipa: "/kiːp ʌp wɪð/", turkish: "ayak uydurmak, takip etmek", example: "Short morning headlines help you keep up with the world.", exampleTr: "Kısa sabah manşetleri dünyayı takip etmene yardımcı olur.", level: "B1"),
        LiravoPhraseCard(phrase: "set the tone", ipa: "/sɛt ðə toʊn/", turkish: "havasını belirlemek", example: "Ten calm minutes of reading sets the tone for the day.", exampleTr: "On dakikalık sakin bir okuma günün havasını belirler.", level: "B2"),
        LiravoPhraseCard(phrase: "come across", ipa: "/kʌm əˈkrɒs/", turkish: "denk gelmek, rastlamak", example: "Save every natural phrase you come across in articles.", exampleTr: "Makalelerde denk geldiğin her doğal kalıbı kaydet.", level: "B1"),
        LiravoPhraseCard(phrase: "turn the corner", ipa: "/tɜːrn ðə ˈkɔːrnər/", turkish: "dönüm noktasını aşmak", example: "Your listening skills turn the corner around week three.", exampleTr: "Dinleme becerin üçüncü hafta civarında dönüm noktasını aşar.", level: "C1"),
        LiravoPhraseCard(phrase: "stand out", ipa: "/stænd aʊt/", turkish: "öne çıkmak, göze çarpmak", example: "Clear pronunciation makes your message stand out.", exampleTr: "Net telaffuz mesajının öne çıkmasını sağlar.", level: "B1"),
        LiravoPhraseCard(phrase: "give it a shot", ipa: "/ɡɪv ɪt ə ʃɒt/", turkish: "bir şans vermek, denemek", example: "Don't worry about perfection — just give it a shot.", exampleTr: "Mükemmelliği dert etme, sadece bir dene.", level: "A2"),
        LiravoPhraseCard(phrase: "on track", ipa: "/ɒn træk/", turkish: "yolunda, hedefe uygun", example: "Five minutes a day keeps your streak right on track.", exampleTr: "Günde beş dakika serini tam yolunda tutar.", level: "B1"),
    ]

    static func card(for date: Date) -> (card: LiravoPhraseCard, slotProgress: Double) {
        // Optional forward-compatible shared App Group override if configured later
        if let shared = UserDefaults(suiteName: "group.com.tahafirat.liravo"),
           let data = shared.data(forKey: "liravo_widget_word_v1"),
           let custom = try? JSONDecoder().decode(LiravoPhraseCard.self, from: data) {
            return (custom, 0.72)
        }
        let cal = Calendar.current
        let dayOfYear = cal.ordinality(of: .day, in: .year, for: date) ?? 1
        let hour = cal.component(.hour, from: date)
        let slot = hour / 3 // rotates smoothly every 3 hours (8 slots/day)
        let idx = abs((dayOfYear * 8 + slot)) % items.count
        let progress = Double(slot + 1) / 8.0
        return (items[idx], progress)
    }
}

struct LiravoWordEntry: TimelineEntry {
    let date: Date
    let card: LiravoPhraseCard
    let slotProgress: Double
}

struct LiravoWordProvider: TimelineProvider {
    func placeholder(in context: Context) -> LiravoWordEntry {
        LiravoWordEntry(date: Date(), card: LiravoPhraseCatalog.items[2], slotProgress: 0.65)
    }

    func getSnapshot(in context: Context, completion: @escaping (LiravoWordEntry) -> Void) {
        let pick = LiravoPhraseCatalog.card(for: Date())
        completion(LiravoWordEntry(date: Date(), card: pick.card, slotProgress: pick.slotProgress))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<LiravoWordEntry>) -> Void) {
        let now = Date()
        var entries: [LiravoWordEntry] = []
        // Pre-schedule 8 smooth 3-hour transitions across the next 24 hours
        for step in 0..<8 {
            let entryDate = Calendar.current.date(byAdding: .hour, value: step * 3, to: now) ?? now
            let pick = LiravoPhraseCatalog.card(for: entryDate)
            entries.append(LiravoWordEntry(date: entryDate, card: pick.card, slotProgress: pick.slotProgress))
        }
        completion(Timeline(entries: entries, policy: .atEnd))
    }
}

struct LiravoWordWidgetView: View {
    @Environment(\.widgetFamily) private var family
    @Environment(\.colorScheme) private var colorScheme
    let entry: LiravoWordEntry

    var body: some View {
        let p = LiravoEditorialPalette.forScheme(colorScheme)
        switch family {
        case .accessoryInline:
            ViewThatFits {
                Text("\(entry.card.phrase) · \(entry.card.turkish)")
                Text(entry.card.phrase)
            }
            .widgetURL(URL(string: "liravo://words"))

        case .accessoryCircular:
            ZStack {
                AccessoryWidgetBackground()
                Gauge(value: entry.slotProgress) {
                    Text(entry.card.level)
                        .font(.system(size: 11, weight: .bold, design: .monospaced))
                } currentValueLabel: {
                    VStack(spacing: 0) {
                        Text(String(entry.card.phrase.prefix(1)).uppercased())
                            .font(.system(size: 18, weight: .bold, design: .serif))
                        Text(entry.card.level)
                            .font(.system(size: 8.5, weight: .bold, design: .monospaced))
                            .opacity(0.8)
                    }
                }
                .gaugeStyle(.accessoryCircularCapacity)
                .widgetAccentable()
            }
            .widgetURL(URL(string: "liravo://words"))

        case .accessoryRectangular:
            VStack(alignment: .leading, spacing: 2) {
                HStack(spacing: 4) {
                    Text("LİRAVO")
                        .font(.system(size: 9.5, weight: .bold, design: .monospaced))
                        .opacity(0.75)
                    Text("·")
                        .opacity(0.55)
                    Text(entry.card.level)
                        .font(.system(size: 9.5, weight: .bold, design: .monospaced))
                        .widgetAccentable()
                }
                Text(entry.card.phrase)
                    .font(.system(size: 14.5, weight: .bold, design: .serif))
                    .lineLimit(1)
                    .minimumScaleFactor(0.82)
                Text(entry.card.turkish)
                    .font(.system(size: 12, weight: .medium))
                    .opacity(0.85)
                    .lineLimit(1)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .widgetURL(URL(string: "liravo://words"))

        case .systemSmall:
            VStack(alignment: .leading, spacing: 0) {
                HStack {
                    Text("KALIP")
                        .font(.system(size: 10, weight: .bold, design: .monospaced))
                        .tracking(0.8)
                        .foregroundColor(p.accent)
                    Spacer()
                    Text(entry.card.level)
                        .font(.system(size: 10, weight: .bold, design: .monospaced))
                        .foregroundColor(p.secondary)
                        .padding(.horizontal, 6)
                        .padding(.vertical, 2)
                        .background(p.surface)
                        .clipShape(Capsule())
                }

                Spacer(minLength: 6)

                Text(entry.card.phrase)
                    .font(.system(size: 19, weight: .bold, design: .serif))
                    .foregroundColor(p.ink)
                    .lineLimit(2)
                    .minimumScaleFactor(0.78)
                    .fixedSize(horizontal: false, vertical: true)

                Rectangle()
                    .fill(p.rule)
                    .frame(height: 1)
                    .padding(.vertical, 7)

                Text(entry.card.turkish)
                    .font(.system(size: 13, weight: .semibold))
                    .foregroundColor(p.secondary)
                    .lineLimit(2)

                Spacer(minLength: 4)

                HStack {
                    Text(entry.card.ipa)
                        .font(.system(size: 9.5, weight: .regular, design: .monospaced))
                        .foregroundColor(p.secondary.opacity(0.85))
                        .lineLimit(1)
                    Spacer()
                    Image(systemName: "arrow.up.right")
                        .font(.system(size: 10, weight: .semibold))
                        .foregroundColor(p.accent)
                }
            }
            .padding(14)
            .liravoWidgetBackground { p.bg }
            .widgetURL(URL(string: "liravo://words"))

        default:
            VStack(alignment: .leading, spacing: 8) {
                HStack(alignment: .center) {
                    Text("GÜNÜN KALIBI")
                        .font(.system(size: 10, weight: .bold, design: .monospaced))
                        .tracking(1.0)
                        .foregroundColor(p.accent)
                    Spacer()
                    Text(entry.card.ipa)
                        .font(.system(size: 10.5, weight: .regular, design: .monospaced))
                        .foregroundColor(p.secondary)
                        .lineLimit(1)
                    Text(entry.card.level)
                        .font(.system(size: 10, weight: .bold, design: .monospaced))
                        .foregroundColor(p.ink)
                        .padding(.horizontal, 7)
                        .padding(.vertical, 2)
                        .background(p.surface)
                        .clipShape(Capsule())
                }

                HStack(alignment: .firstTextBaseline, spacing: 8) {
                    Text(entry.card.phrase)
                        .font(.system(size: 21, weight: .bold, design: .serif))
                        .foregroundColor(p.ink)
                        .lineLimit(1)
                        .minimumScaleFactor(0.75)
                    Text("— \(entry.card.turkish)")
                        .font(.system(size: 13.5, weight: .semibold))
                        .foregroundColor(p.accent)
                        .lineLimit(1)
                        .minimumScaleFactor(0.8)
                }

                VStack(alignment: .leading, spacing: 3) {
                    Text("“\(entry.card.example)”")
                        .font(.system(size: 12.5, weight: .medium, design: .serif))
                        .italic()
                        .foregroundColor(p.ink.opacity(0.92))
                        .lineLimit(2)
                    Text(entry.card.exampleTr)
                        .font(.system(size: 11.5, weight: .regular))
                        .foregroundColor(p.secondary)
                        .lineLimit(1)
                }
                .padding(.horizontal, 10)
                .padding(.vertical, 8)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(p.surface)
                .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
            }
            .padding(14)
            .liravoWidgetBackground { p.bg }
            .widgetURL(URL(string: "liravo://words"))
        }
    }
}

struct LiravoWordWidget: Widget {
    let kind: String = "LiravoWordWidget"

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: LiravoWordProvider()) { entry in
            LiravoWordWidgetView(entry: entry)
        }
        .configurationDisplayName("Günün Kalıbı")
        .description("Kilit ve ana ekranda her gün doğal İngilizce kalıplar ve Türkçe karşılıkları.")
        .supportedFamilies([
            .accessoryInline,
            .accessoryCircular,
            .accessoryRectangular,
            .systemSmall,
            .systemMedium,
        ])
        .liravoContentMarginsDisabled()
    }
}

// MARK: - 2. Canlı Haber Manşeti (Live BBC Bilingual News Widget)

struct LiravoNewsEntry: TimelineEntry {
    let date: Date
    let source: String
    let publishedAt: String
    let headlineEn: String
    let headlineTr: String
    let isLive: Bool
}

private enum LiravoLiveNewsFetcher {
    private static let fallbackHeadlines: [(source: String, en: String, tr: String)] = [
        ("BBC Tech", "On-device AI models run faster on everyday phones while keeping data private.", "Cihaz içi yapay zekâ modelleri verileri gizli tutarak telefonlarda daha hızlı çalışıyor."),
        ("BBC World", "High-speed night trains connect major European capitals as a low-carbon choice.", "Yüksek hızlı gece trenleri büyük Avrupa başkentlerini düşük karbonlu seçenekle bağlıyor."),
        ("BBC Science", "Astronomers detect clear water vapor signals in a nearby temperate exoplanet.", "Gökbilimciler yakın bir ılıman ötegezegende net su buharı sinyalleri tespit etti."),
        ("BBC Business", "European tech firms report higher employee retention with four-day schedules.", "Avrupa teknoloji şirketleri dört günlük çalışma düzeniyle daha yüksek bağlılık bildirdi."),
        ("BBC Tech", "Next-generation solid-state batteries promise shorter charging times for EVs.", "Yeni nesil katı hal bataryaları elektrikli araçlarda daha kısa şarj süreleri vadediyor."),
        ("BBC Science", "Deep-ocean robots map coral ecosystems thriving thousands of meters below.", "Derin okyanus robotları binlerce metre aşağıda gelişen mercan ekosistemlerini haritaladı."),
    ]

    static func fallbackEntry(for date: Date) -> LiravoNewsEntry {
        let hour = Calendar.current.component(.hour, from: date)
        let pick = fallbackHeadlines[hour % fallbackHeadlines.count]
        return LiravoNewsEntry(
            date: date,
            source: pick.source,
            publishedAt: "Bugün",
            headlineEn: pick.en,
            headlineTr: pick.tr,
            isLive: false
        )
    }

    private static func decodeXmlEntities(_ raw: String) -> String {
        var s = raw
        if let cdataRegex = try? NSRegularExpression(pattern: "<!\\[CDATA\\[([\\s\\S]*?)\\]\\]>", options: []) {
            s = cdataRegex.stringByReplacingMatches(in: s, options: [], range: NSRange(s.startIndex..., in: s), withTemplate: "$1")
        }
        return s
            .replacingOccurrences(of: "&amp;", with: "&")
            .replacingOccurrences(of: "&quot;", with: "\"")
            .replacingOccurrences(of: "&#8217;", with: "'")
            .replacingOccurrences(of: "&#039;", with: "'")
            .replacingOccurrences(of: "&apos;", with: "'")
            .replacingOccurrences(of: "&lt;", with: "<")
            .replacingOccurrences(of: "&gt;", with: ">")
            .replacingOccurrences(of: "\\s+", with: " ", options: .regularExpression)
            .trimmingCharacters(in: .whitespacesAndNewlines)
    }

    private static func firstTag(_ tag: String, in xml: String) -> String? {
        guard let regex = try? NSRegularExpression(pattern: "<\(tag)[^>]*>([\\s\\S]*?)</\(tag)>", options: [.caseInsensitive]),
              let match = regex.firstMatch(in: xml, options: [], range: NSRange(xml.startIndex..., in: xml)),
              let r = Range(match.range(at: 1), in: xml) else {
            return nil
        }
        return decodeXmlEntities(String(xml[r]))
    }

    private static func relativeTimeTr(from rfc2822: String?) -> String {
        guard let raw = rfc2822, !raw.isEmpty else { return "Canlı" }
        let fmt = DateFormatter()
        fmt.locale = Locale(identifier: "en_US_POSIX")
        fmt.dateFormat = "EEE, dd MMM yyyy HH:mm:ss zzz"
        guard let parsed = fmt.date(from: raw) else { return "Bugün" }
        let mins = max(1, Int(round(Date().timeIntervalSince(parsed) / 60.0)))
        if mins < 60 { return "\(mins) dk önce" }
        let hrs = max(1, Int(round(Double(mins) / 60.0)))
        if hrs < 24 { return "\(hrs) sa önce" }
        return "Bugün"
    }

    private static func translateToTurkish(_ text: String, completion: @escaping (String?) -> Void) {
        var comps = URLComponents(string: "https://translate.googleapis.com/translate_a/single")
        comps?.queryItems = [
            URLQueryItem(name: "client", value: "gtx"),
            URLQueryItem(name: "sl", value: "en"),
            URLQueryItem(name: "tl", value: "tr"),
            URLQueryItem(name: "dt", value: "t"),
            URLQueryItem(name: "q", value: text),
        ]
        guard let url = comps?.url else {
            completion(nil)
            return
        }
        var req = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 6.0)
        req.setValue("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)", forHTTPHeaderField: "User-Agent")

        URLSession.shared.dataTask(with: req) { data, response, error in
            guard error == nil,
                  (response as? HTTPURLResponse)?.statusCode == 200,
                  let data = data,
                  let root = try? JSONSerialization.jsonObject(with: data) as? [Any],
                  let sentences = root.first as? [[Any]] else {
                completion(nil)
                return
            }
            let joined = sentences.compactMap { $0.first as? String }.joined().trimmingCharacters(in: .whitespacesAndNewlines)
            if joined.isEmpty || joined.lowercased() == text.lowercased() {
                completion(nil)
                return
            }
            completion(joined)
        }.resume()
    }

    static func fetchFreshHeadline(completion: @escaping (LiravoNewsEntry) -> Void) {
        let feeds: [(label: String, url: String)] = [
            ("BBC Tech", "https://feeds.bbci.co.uk/news/technology/rss.xml"),
            ("BBC World", "https://feeds.bbci.co.uk/news/world/rss.xml"),
        ]
        let pickIdx = (Calendar.current.component(.hour, from: Date()) / 2) % feeds.count
        let chosen = feeds[pickIdx]

        guard let feedUrl = URL(string: chosen.url) else {
            completion(fallbackEntry(for: Date()))
            return
        }

        var req = URLRequest(url: feedUrl, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 7.0)
        req.setValue("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)", forHTTPHeaderField: "User-Agent")

        URLSession.shared.dataTask(with: req) { data, response, error in
            guard error == nil,
                  (response as? HTTPURLResponse)?.statusCode == 200,
                  let data = data,
                  let xml = String(data: data, encoding: .utf8),
                  let itemRegex = try? NSRegularExpression(pattern: "<item\\b[^>]*>([\\s\\S]*?)</item>", options: [.caseInsensitive]),
                  let match = itemRegex.firstMatch(in: xml, options: [], range: NSRange(xml.startIndex..., in: xml)),
                  let blockRange = Range(match.range(at: 1), in: xml) else {
                completion(fallbackEntry(for: Date()))
                return
            }

            let block = String(xml[blockRange])
            guard let titleEn = firstTag("title", in: block), titleEn.count >= 12 else {
                completion(fallbackEntry(for: Date()))
                return
            }
            let pubStr = relativeTimeTr(from: firstTag("pubDate", in: block))

            translateToTurkish(titleEn) { titleTr in
                if let tr = titleTr {
                    completion(
                        LiravoNewsEntry(
                            date: Date(),
                            source: chosen.label,
                            publishedAt: pubStr,
                            headlineEn: titleEn,
                            headlineTr: tr,
                            isLive: true
                        )
                    )
                } else {
                    completion(fallbackEntry(for: Date()))
                }
            }
        }.resume()
    }
}

struct LiravoNewsProvider: TimelineProvider {
    func placeholder(in context: Context) -> LiravoNewsEntry {
        LiravoLiveNewsFetcher.fallbackEntry(for: Date())
    }

    func getSnapshot(in context: Context, completion: @escaping (LiravoNewsEntry) -> Void) {
        if context.isPreview {
            completion(LiravoLiveNewsFetcher.fallbackEntry(for: Date()))
            return
        }
        LiravoLiveNewsFetcher.fetchFreshHeadline { entry in
            completion(entry)
        }
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<LiravoNewsEntry>) -> Void) {
        LiravoLiveNewsFetcher.fetchFreshHeadline { entry in
            let nextRefresh = Calendar.current.date(byAdding: .minute, value: 30, to: Date()) ?? Date().addingTimeInterval(1800)
            completion(Timeline(entries: [entry], policy: .after(nextRefresh)))
        }
    }
}

struct LiravoNewsWidgetView: View {
    @Environment(\.widgetFamily) private var family
    @Environment(\.colorScheme) private var colorScheme
    let entry: LiravoNewsEntry

    var body: some View {
        let p = LiravoEditorialPalette.forScheme(colorScheme)
        switch family {
        case .accessoryRectangular:
            VStack(alignment: .leading, spacing: 2) {
                HStack(spacing: 4) {
                    Circle()
                        .frame(width: 5, height: 5)
                        .widgetAccentable()
                    Text("\(entry.source.uppercased()) · \(entry.publishedAt)")
                        .font(.system(size: 9.5, weight: .bold, design: .monospaced))
                        .lineLimit(1)
                }
                Text(entry.headlineEn)
                    .font(.system(size: 12.5, weight: .bold, design: .serif))
                    .lineLimit(2)
                Text(entry.headlineTr)
                    .font(.system(size: 11, weight: .regular))
                    .opacity(0.82)
                    .lineLimit(1)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .widgetURL(URL(string: "liravo://explore"))

        case .systemSmall:
            VStack(alignment: .leading, spacing: 0) {
                HStack(spacing: 5) {
                    Circle()
                        .fill(p.accent)
                        .frame(width: 6, height: 6)
                    Text(entry.source.uppercased())
                        .font(.system(size: 9.5, weight: .bold, design: .monospaced))
                        .tracking(0.6)
                        .foregroundColor(p.accent)
                        .lineLimit(1)
                    Spacer()
                }

                Spacer(minLength: 6)

                Text(entry.headlineEn)
                    .font(.system(size: 15, weight: .bold, design: .serif))
                    .foregroundColor(p.ink)
                    .lineLimit(3)
                    .minimumScaleFactor(0.84)

                Rectangle()
                    .fill(p.rule)
                    .frame(height: 1)
                    .padding(.vertical, 6)

                Text(entry.headlineTr)
                    .font(.system(size: 11.5, weight: .medium))
                    .foregroundColor(p.secondary)
                    .lineLimit(2)

                Spacer(minLength: 4)

                HStack {
                    Text(entry.publishedAt)
                        .font(.system(size: 9.5, weight: .medium, design: .monospaced))
                        .foregroundColor(p.secondary.opacity(0.85))
                    Spacer()
                    Image(systemName: "headphones")
                        .font(.system(size: 10.5, weight: .semibold))
                        .foregroundColor(p.accent)
                }
            }
            .padding(14)
            .liravoWidgetBackground { p.bg }
            .widgetURL(URL(string: "liravo://explore"))

        default:
            VStack(alignment: .leading, spacing: 0) {
                HStack(spacing: 6) {
                    Circle()
                        .fill(p.accent)
                        .frame(width: 6.5, height: 6.5)
                    Text("LİRAVO BÜLTEN")
                        .font(.system(size: 10, weight: .bold, design: .monospaced))
                        .tracking(0.9)
                        .foregroundColor(p.ink)
                    Text("·")
                        .foregroundColor(p.secondary)
                    Text(entry.source)
                        .font(.system(size: 10, weight: .bold, design: .monospaced))
                        .foregroundColor(p.accent)
                    Spacer()
                    Text(entry.publishedAt)
                        .font(.system(size: 10, weight: .medium, design: .monospaced))
                        .foregroundColor(p.secondary)
                }

                Rectangle()
                    .fill(p.rule)
                    .frame(height: 1)
                    .padding(.vertical, 8)

                Text(entry.headlineEn)
                    .font(.system(size: 17, weight: .bold, design: .serif))
                    .foregroundColor(p.ink)
                    .lineLimit(2)
                    .minimumScaleFactor(0.84)

                Spacer(minLength: 5)

                Text(entry.headlineTr)
                    .font(.system(size: 13, weight: .medium))
                    .foregroundColor(p.secondary)
                    .lineLimit(2)

                Spacer(minLength: 6)

                HStack {
                    Text("Çift dilli oku & dinle")
                        .font(.system(size: 11, weight: .semibold))
                        .foregroundColor(p.accent)
                    Spacer()
                    Image(systemName: "headphones")
                        .font(.system(size: 12, weight: .semibold))
                        .foregroundColor(p.accent)
                }
            }
            .padding(14)
            .liravoWidgetBackground { p.bg }
            .widgetURL(URL(string: "liravo://explore"))
        }
    }
}

struct LiravoNewsWidget: Widget {
    let kind: String = "LiravoNewsWidget"

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: LiravoNewsProvider()) { entry in
            LiravoNewsWidgetView(entry: entry)
        }
        .configurationDisplayName("Canlı Haber Manşeti")
        .description("Kilit ve ana ekranda BBC'den anlık İngilizce manşet ve Türkçe çevirisi.")
        .supportedFamilies([
            .accessoryRectangular,
            .systemSmall,
            .systemMedium,
        ])
        .liravoContentMarginsDisabled()
    }
}

// MARK: - Widget Bundle Entrypoint

@main
struct LiravoWidgetBundle: WidgetBundle {
    var body: some Widget {
        LiravoWordWidget()
        LiravoNewsWidget()
    }
}
