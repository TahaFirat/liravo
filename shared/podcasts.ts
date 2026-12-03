import type { CefrLevel, LangCode } from './types.js';
import { INTERNATIONAL_WORLD_STORIES } from './worldStories.js';
import { CURATED_EDITORIAL_NEWS } from './curatedNews.js';

export type PodcastCategory =
  | 'tech'
  | 'world'
  | 'science'
  | 'business'
  | 'culture'
  | 'sport'
  | 'stories'
  | 'daily'
  | 'classics'
  | 'sleep';

export const REAL_PHOTOS = {
  coffee:
    'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=900&q=80',
  night:
    'https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=900&q=80',
  library:
    'https://images.unsplash.com/photo-1507842217343-583bb7270b66?auto=format&fit=crop&w=900&q=80',
  city:
    'https://images.unsplash.com/photo-1477959858617-67f85cf4f1df?auto=format&fit=crop&w=900&q=80',
  kyoto:
    'https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=900&q=80',
  space:
    'https://images.unsplash.com/photo-1446776811953-b23d57bd21aa?auto=format&fit=crop&w=900&q=80',
} as const;

export interface PodcastSegment {
  id: string;
  chapter: string;
  targetText: string;
  easyText?: string; // Beginner-adapted A1-A2 reading tier
  turkishText: string;
  keyPhrase: string;
  keyPhraseTr: string;
  noteTr: string;
}

export interface BilingualPodcast {
  id: string;
  lang: LangCode;
  level: CefrLevel;
  title: string; // Turkish title or headline
  titleTarget?: string; // Authentic original English/target headline for news cards
  subtitle: string;
  durationMin: number;
  category: PodcastCategory;
  isSleepFriendly?: boolean;
  isLiveNews?: boolean;
  isBriefing?: boolean;
  sourceLabel: string;
  sourceUrl?: string;
  publishedAt?: string;
  coverImage: string;
  introTr: string;
  segments: PodcastSegment[];
}

export const BILINGUAL_PODCASTS: BilingualPodcast[] = [
  // ==================== 1. REAL-LIFE DAILY SLICE (A2) ====================
  {
    id: 'pod-en-daily-morning-to-night',
    lang: 'en',
    level: 'A2',
    title: 'Sabahtan Akşama Günlük Yaşam',
    titleTarget: 'From Morning Coffee to Quiet Evening',
    subtitle: 'Uyanış, kafe siparişi, iş günü ve akşam rutini',
    durationMin: 12,
    category: 'daily',
    sourceLabel: 'Günlük Hayat',
    coverImage: REAL_PHOTOS.coffee,
    introTr: 'Günlük yaşamdan doğal İngilizce cümleler ve Türkçe karşılıkları.',
    segments: [
      {
        id: 'd-01',
        chapter: 'Sabah',
        targetText: 'The morning sunlight fills the quiet room as I slowly wake up.',
        turkishText: 'Ben yavaşça uyanırken sabah güneş ışığı sessiz odayı dolduruyor.',
        keyPhrase: 'fills the quiet room',
        keyPhraseTr: 'sessiz odayı dolduruyor',
        noteTr: 'Günlük anlatımda "as" eş zamanlı iki olayı bağlar.',
      },
      {
        id: 'd-02',
        chapter: 'Sabah',
        targetText: 'A calm morning routine gives me the energy to tackle the day ahead.',
        turkishText: 'Sakin bir sabah rutini bana önümdeki günle baş edebilmek için enerji veriyor.',
        keyPhrase: 'tackle the day ahead',
        keyPhraseTr: 'önümüzdeki günle baş etmek, günü sırtlamak',
        noteTr: '"Tackle" bir işi kararlılıkla ele almak anlamında sık kullanılır.',
      },
      {
        id: 'd-03',
        chapter: 'Kahve',
        targetText: 'I head to the kitchen and put the kettle on for a fresh cup of coffee.',
        turkishText: 'Mutfağa geçiyor ve taze bir fincan kahve için su ısıtıcısını açıyorum.',
        keyPhrase: 'put the kettle on',
        keyPhraseTr: 'su ısıtıcısını açmak, kahve suyu koymak',
        noteTr: 'Doğal ev içi konuşma kalıbı.',
      },
      {
        id: 'd-04',
        chapter: 'Kahvaltı',
        targetText: 'I sit by the window for ten minutes without checking my phone.',
        turkishText: 'Telefonuma bakmadan on dakika boyunca pencerenin kenarında oturuyorum.',
        keyPhrase: 'without checking my phone',
        keyPhraseTr: 'telefonuma bakmadan',
        noteTr: '"Without + fiil-ing" yapısı "... yapmadan" anlamını verir.',
      },
      {
        id: 'd-05',
        chapter: 'Kafe',
        targetText: 'I stop by the corner café and ask, could I grab an iced oat latte, to go?',
        turkishText: 'Köşedeki kafeye uğruyor ve "Paket olarak soğuk yulaf sütlü latte alabilir miyim?" diyorum.',
        keyPhrase: 'could I grab',
        keyPhraseTr: 'alabilir miyim (kafede doğal sipariş)',
        noteTr: 'Kafelerde "I want" yerine "could I grab" çok daha doğal tınlar.',
      },
      {
        id: 'd-06',
        chapter: 'İş Günü',
        targetText: 'Even when I have a lot on my plate, taking things one step at a time keeps me focused.',
        turkishText: 'İşim başımdan aşkın olsa bile her şeyi adım adım yapmak beni odaklı tutuyor.',
        keyPhrase: 'have a lot on my plate',
        keyPhraseTr: 'işim başımdan aşkın olmak',
        noteTr: 'Yoğunluk anlatan en yaygın günlük deyimlerden biridir.',
      },
      {
        id: 'd-07',
        chapter: 'Öğle',
        targetText: 'Around noon, I step outside to get some fresh air and grab a quick bite.',
        turkishText: 'Öğlene doğru biraz temiz hava almak ve hızlıca bir şeyler atıştırmak için dışarı çıkıyorum.',
        keyPhrase: 'grab a quick bite',
        keyPhraseTr: 'hızlıca bir şeyler atıştırmak',
        noteTr: 'Kısa öğle molası davetlerinin standart kalıbı.',
      },
      {
        id: 'd-08',
        chapter: 'Öğle',
        targetText: 'I run into an old friend at the park and we catch up over warm tea.',
        turkishText: 'Parkta eski bir arkadaşımla karşılaşıyorum ve sıcak çay eşliğinde hasret gideriyoruz.',
        keyPhrase: 'catch up',
        keyPhraseTr: 'hasret gidermek, haberleşmek',
        noteTr: '"Run into" tesadüfen karşılaşmak demektir.',
      },
      {
        id: 'd-09',
        chapter: 'Akşam',
        targetText: 'Cooking dinner at home helps me switch off from work completely.',
        turkishText: 'Evde akşam yemeği pişirmek işten tamamen kopmama yardımcı oluyor.',
        keyPhrase: 'switch off',
        keyPhraseTr: 'zihnini dinlendirmek, işten kopmak',
        noteTr: 'Gün sonu rahatlamayı anlatan modern ifade.',
      },
      {
        id: 'd-10',
        chapter: 'Gece',
        targetText: 'Finally, I wind down with a book and drift off to sleep.',
        turkishText: 'Son olarak bir kitapla gevşiyor ve huzurla uykuya dalıyorum.',
        keyPhrase: 'wind down',
        keyPhraseTr: 'gevşemek, günün yorgunluğunu atmak',
        noteTr: '"Drift off to sleep" yavaşça uykuya dalmak demektir.',
      },
    ],
  },

  // ==================== 2. PUBLIC DOMAIN CLASSIC: MARCUS AURELIUS (B1) ====================
  {
    id: 'pod-en-classic-marcus',
    lang: 'en',
    level: 'B1',
    title: 'Marcus Aurelius · Kendime Düşünceler',
    titleTarget: 'Meditations — Selected Excerpts (Public Domain)',
    subtitle: 'Stoacı felsefeden özgün İngilizce pasajlar ve Türkçe çevirileri',
    durationMin: 9,
    category: 'classics',
    sourceLabel: 'Kamu Malı · Klasik',
    coverImage: REAL_PHOTOS.library,
    introTr: 'Kamu malı klasik metinlerden seçilmiş özgün İngilizce pasajlar.',
    segments: [
      {
        id: 'ma-01',
        chapter: 'Kitap II',
        targetText: 'When you wake up in the morning, tell yourself how fortunate you are to be alive, to breathe, to think, and to enjoy.',
        turkishText: 'Sabah uyandığında hayatta olmanın, nefes almanın, düşünmenin ve yaşamaktan keyif almanın ne büyük bir şans olduğunu kendine hatırlat.',
        keyPhrase: 'how fortunate you are',
        keyPhraseTr: 'ne kadar şanslı olduğun',
        noteTr: 'Marcus Aurelius’un ünlü sabah meditasyonu pasajı (Kamu Malı).',
      },
      {
        id: 'ma-02',
        chapter: 'Kitap IV',
        targetText: 'You have power over your mind, not outside events. Realize this, and you will find strength.',
        turkishText: 'Dış olaylar üzerinde değil, kendi zihnin üzerinde gücün var. Bunu fark ettiğinde gerçek gücü bulacaksın.',
        keyPhrase: 'power over your mind',
        keyPhraseTr: 'zihnin üzerindeki güç / kontrol',
        noteTr: 'Kısa ve net yapısıyla B1 okuma için çok etkili bir pasaj.',
      },
      {
        id: 'ma-03',
        chapter: 'Kitap V',
        targetText: 'The happiness of your life depends upon the quality of your thoughts.',
        turkishText: 'Yaşamının mutluluğu düşüncelerinin niteliğine bağlıdır.',
        keyPhrase: 'depends upon',
        keyPhraseTr: '... bağlıdır (resmi / edebi kullanım)',
        noteTr: '"Depend upon" edebi metinlerde "depend on" yerine sıkça görülür.',
      },
      {
        id: 'ma-04',
        chapter: 'Kitap VII',
        targetText: 'Waste no more time arguing about what a good person should be. Be one.',
        turkishText: 'İyi bir insanın nasıl olması gerektiğini tartışarak daha fazla zaman kaybetme. Öyle biri ol.',
        keyPhrase: 'waste no more time',
        keyPhraseTr: 'daha fazla zaman kaybetme',
        noteTr: 'Güçlü ve akılda kalıcı emir kipi yapısı.',
      },
      {
        id: 'ma-05',
        chapter: 'Kitap VIII',
        targetText: 'If you are distressed by anything external, the pain is not due to the thing itself, but to your estimate of it.',
        turkishText: 'Dışsal bir şey seni üzüyorsa acı o şeyin kendisinden değil, senin ona biçtiğin değerden kaynaklanır.',
        keyPhrase: 'due to',
        keyPhraseTr: '... kaynaklanan, ... nedeniyle',
        noteTr: 'Haber ve makalelerde neden bildiren en sık kullanılan kalıplardan biri.',
      },
      {
        id: 'ma-06',
        chapter: 'Kitap IX',
        targetText: 'Everything we hear is an opinion, not a fact. Everything we see is a perspective, not the truth.',
        turkishText: 'Duyduğumuz her şey bir görüştür, olgu değil. Gördüğümüz her şey bir bakış açısıdır, mutlak hakikat değil.',
        keyPhrase: 'a perspective',
        keyPhraseTr: 'bir bakış açısı',
        noteTr: 'Tartışma ve köşe yazılarında çok değerli bir kavramsal ifade.',
      },
    ],
  },

  // ==================== 3. PUBLIC DOMAIN CLASSIC: O. HENRY (B1) ====================
  {
    id: 'pod-en-classic-ohenry',
    lang: 'en',
    level: 'B1',
    title: 'O. Henry · Noel Hediyesi (Özgün Kesit)',
    titleTarget: 'The Gift of the Magi — Original Short Story',
    subtitle: '1905 tarihli dünyaca ünlü kısa hikâyeden sadeleştirilmemiş kesitler',
    durationMin: 10,
    category: 'classics',
    sourceLabel: 'Kamu Malı · Edebiyat',
    coverImage: REAL_PHOTOS.city,
    introTr: 'O. Henry’nin 1905 yılında yayımlanan kamu malı kısa hikâyesinden kesitler.',
    segments: [
      {
        id: 'oh-01',
        chapter: 'Bölüm 1',
        targetText: 'One dollar and eighty-seven cents. That was all. And sixty cents of it was in pennies.',
        turkishText: 'Bir dolar seksen yedi sent. Hepsi buydu. Ve bunun altmış senti bozuk paralardandı.',
        keyPhrase: 'that was all',
        keyPhraseTr: 'hepsi buydu',
        noteTr: 'O. Henry’nin meşhur kısa ve vurucu açılış cümlesi.',
      },
      {
        id: 'oh-02',
        chapter: 'Bölüm 1',
        targetText: 'Three times Della counted it. Tomorrow would be Christmas Day, and she had only one dollar and eighty-seven cents to buy Jim a present.',
        turkishText: 'Della parayı üç kez saydı. Yarın Noel Günü olacaktı ve Jim’e hediye almak için sadece bir dolar seksen yedi senti vardı.',
        keyPhrase: 'buy a present',
        keyPhraseTr: 'hediye almak',
        noteTr: 'Hikâye geçmiş zamanında ("counted", "would be") doğal akış.',
      },
      {
        id: 'oh-03',
        chapter: 'Bölüm 2',
        targetText: 'There were two possessions of the James Dillingham Youngs in which they both took a mighty pride.',
        turkishText: 'James Dillingham Young çiftinin ikisinin de büyük gurur duyduğu iki değerli eşyası vardı.',
        keyPhrase: 'took a mighty pride',
        keyPhraseTr: 'büyük gurur duymak',
        noteTr: '"Take pride in" kalıbının edebi hikâye kullanımı.',
      },
      {
        id: 'oh-04',
        chapter: 'Bölüm 2',
        targetText: 'One was Jim’s gold watch that had been his father’s and his grandfather’s. The other was Della’s hair.',
        turkishText: 'Biri Jim’in babasından ve dedesinden kalma altın saatiydi. Diğeri ise Della’nın saçlarıydı.',
        keyPhrase: 'the other was',
        keyPhraseTr: 'diğeri ise ... idi',
        noteTr: 'İki öğeyi sırayla tanıtırken "One was... The other was..." kalıbı kullanılır.',
      },
      {
        id: 'oh-05',
        chapter: 'Bölüm 3',
        targetText: 'She stood by the window and looked out dully at a gray cat walking a gray fence in a gray backyard.',
        turkishText: 'Pencerenin kenarında durdu ve gri bir arka bahçede gri bir çitin üzerinde yürüyen gri kediye dalgın dalgın baktı.',
        keyPhrase: 'looked out',
        keyPhraseTr: 'dışarı baktı',
        noteTr: 'Renk tekrarıyla atmosfer kuran ünlü betimleme.',
      },
      {
        id: 'oh-06',
        chapter: 'Final',
        targetText: 'Of all who give and receive gifts, such as they are wisest. Everywhere they are wisest.',
        turkishText: 'Hediye veren ve alan herkes arasında onlar gibi olanlar en bilge kişilerdir. Her yerde en bilge onlardır.',
        keyPhrase: 'give and receive',
        keyPhraseTr: 'vermek ve almak',
        noteTr: 'Hikâyenin zamansız kapanış cümlesi.',
      },
    ],
  },

  // ==================== 4. PUBLIC DOMAIN CLASSIC: SENECA (B2) ====================
  {
    id: 'pod-en-classic-seneca',
    lang: 'en',
    level: 'B2',
    title: 'Seneca · Hayatın Kısalığı Üzerine',
    titleTarget: 'On the Shortness of Life (Public Domain)',
    subtitle: 'Zaman yönetimi, odak ve bilinçli yaşam üzerine klasik metin',
    durationMin: 9,
    category: 'classics',
    sourceLabel: 'Kamu Malı · Felsefe',
    coverImage: REAL_PHOTOS.kyoto,
    introTr: 'Seneca’nın zaman üzerine zamansız denemesinden kamu malı kesitler.',
    segments: [
      {
        id: 'sn-01',
        chapter: 'Zaman',
        targetText: 'It is not that we have a short time to live, but that we waste a lot of it.',
        turkishText: 'Yaşamak için kısa bir zamanımız olduğu doğru değil; asıl mesele onun büyük bir kısmını boşa harcamamız.',
        keyPhrase: 'it is not that',
        keyPhraseTr: 'mesele ... olması değil',
        noteTr: 'Güçlü argüman kurarken "It is not that A, but that B" yapısı harikadır.',
      },
      {
        id: 'sn-02',
        chapter: 'Zaman',
        targetText: 'Life is long enough, and a sufficiently generous amount has been given to us for the highest achievements if it were all well invested.',
        turkishText: 'Hayat yeterince uzundur ve iyi değerlendirildiği takdirde en yüksek başarılar için bize cömertçe zaman verilmiştir.',
        keyPhrase: 'well invested',
        keyPhraseTr: 'iyi değerlendirilmiş / yatırım yapılmış',
        noteTr: 'Zamanı yatırım gibi ele alan B2 ifade.',
      },
      {
        id: 'sn-03',
        chapter: 'Dikkat',
        targetText: 'People are frugal in guarding their personal property, but as soon as it comes to squandering time they are most wasteful.',
        turkishText: 'İnsanlar maddi varlıklarını korurken tutumludur ama iş zamanı harcamaya gelince son derece savurgandırlar.',
        keyPhrase: 'when it comes to',
        keyPhraseTr: 'iş ... gelince, söz konusu ... olunca',
        noteTr: 'Günlük ve profesyonel İngilizcede en çok kullanılan geçiş kalıplarından biri.',
      },
      {
        id: 'sn-04',
        chapter: 'Şimdiki An',
        targetText: 'Putting things off is the biggest waste of life; it snatches away each day as it comes.',
        turkishText: 'İşleri ertelemek hayatın en büyük israfıdır; her günü daha gelir gelmez elimizden koparıp alır.',
        keyPhrase: 'putting things off',
        keyPhraseTr: 'işleri ertelemek',
        noteTr: '"Put off" ertelemek anlamında günlük konuşmada çok yaygındır.',
      },
      {
        id: 'sn-05',
        chapter: 'Özgürlük',
        targetText: 'The whole future lies in uncertainty: live immediately.',
        turkishText: 'Bütün gelecek belirsizlik içinde yatar: hemen şimdi yaşa.',
        keyPhrase: 'lies in uncertainty',
        keyPhraseTr: 'belirsizlik içinde yatıyor',
        noteTr: 'Kısa, keskin ve akılda kalıcı kapanış.',
      },
    ],
  },

  // ==================== 5. REAL-LIFE TRAVEL & CITY SLICE (A1) ====================
  {
    id: 'pod-en-travel-city',
    lang: 'en',
    level: 'A1',
    title: 'Yeni Bir Şehirde İlk Gün',
    titleTarget: 'First Day in a New City: Station, Hotel & Street',
    subtitle: 'Tren istasyonu, otel girişi, yön sorma ve restoran sohbetleri',
    durationMin: 9,
    category: 'daily',
    sourceLabel: 'Günlük Hayat',
    coverImage: REAL_PHOTOS.city,
    introTr: 'Seyahat sırasında en sık karşılaşacağın gerçek konuşma kalıpları.',
    segments: [
      {
        id: 'tr-01',
        chapter: 'İstasyon',
        targetText: 'Excuse me, could you tell me which way to platform four?',
        turkishText: 'Affedersiniz, dördüncü perona hangi yönden gidildiğini söyleyebilir misiniz?',
        keyPhrase: 'which way to',
        keyPhraseTr: '... yönü hangisi',
        noteTr: 'Yol sorarken uzun cümle yerine "which way to + yer" kullanılır.',
      },
      {
        id: 'tr-02',
        chapter: 'Yön',
        targetText: 'Go straight past the bakery and take the first left.',
        turkishText: 'Fırını geçip dümdüz ilerleyin ve ilk soldan dönün.',
        keyPhrase: 'take the first left',
        keyPhraseTr: 'ilk soldan dönmek',
        noteTr: 'Yön tariflerini anlamanın en temel kalıbı.',
      },
      {
        id: 'tr-03',
        chapter: 'Otel',
        targetText: 'Hello, I have a reservation under my name for three nights.',
        turkishText: 'Merhaba, adım adına üç gecelik bir rezervasyonum var.',
        keyPhrase: 'under my name',
        keyPhraseTr: 'adım adına, ismime kayıtlı',
        noteTr: 'Otel ve restoran girişlerinin standart ifadesi.',
      },
      {
        id: 'tr-04',
        chapter: 'Keşif',
        targetText: 'Could you recommend a good local place for dinner around here?',
        turkishText: 'Bu civarda akşam yemeği için güzel bir yerel mekân önerebilir misiniz?',
        keyPhrase: 'around here',
        keyPhraseTr: 'bu civarda, buralarda',
        noteTr: 'Yerli insanlarla sohbet başlatmanın kolay yolu.',
      },
      {
        id: 'tr-05',
        chapter: 'Akşam',
        targetText: 'I head back to the hotel feeling ready for tomorrow.',
        turkishText: 'Yarına hazır hissederek otele geri dönüyorum.',
        keyPhrase: 'head back',
        keyPhraseTr: 'geri dönmek',
        noteTr: '"Go back" yerine günlük konuşmada çok doğaldır.',
      },
    ],
  },

  // ==================== 6. NIGHT CALM / SLEEP LISTENING (A2) ====================
  {
    id: 'pod-en-sleep-calm',
    lang: 'en',
    level: 'A2',
    title: 'Gece Dinleme · Sakin İngilizce',
    titleTarget: 'Evening Wind-Down & Quiet Listening',
    subtitle: 'Yavaş tempo, koyu ekran ve yumuşak geçişli cümleler',
    durationMin: 10,
    category: 'sleep',
    isSleepFriendly: true,
    sourceLabel: 'Gece Modu',
    coverImage: REAL_PHOTOS.night,
    introTr: 'Günün sonunda sakin tempoda İngilizce ve Türkçe dinleme.',
    segments: [
      {
        id: 'sl-01',
        chapter: 'Akşam',
        targetText: 'The city outside is finally growing quiet as the evening settles in.',
        turkishText: 'Akşam çökerken dışarıdaki şehir nihayet sessizleşiyor.',
        keyPhrase: 'growing quiet',
        keyPhraseTr: 'yavaş yavaş sessizleşmek',
        noteTr: '"Grow + sıfat" yavaş değişimi anlatır.',
      },
      {
        id: 'sl-02',
        chapter: 'Nefes',
        targetText: 'You do not need to rush anymore; everything important can wait until tomorrow.',
        turkishText: 'Artık acele etmene gerek yok; önemli olan her şey yarına kadar bekleyebilir.',
        keyPhrase: 'wait until tomorrow',
        keyPhraseTr: 'yarına kadar beklemek',
        noteTr: 'Sade ve sakin günlük cümle.',
      },
      {
        id: 'sl-03',
        chapter: 'Huzur',
        targetText: 'Soft rain taps against the glass while the room stays warm and cozy.',
        turkishText: 'Oda sıcak ve rahat kalırken yumuşak yağmur cama usulca vuruyor.',
        keyPhrase: 'warm and cozy',
        keyPhraseTr: 'sıcak ve huzurlu',
        noteTr: '"Cozy" samimi ve rahat ortamı ifade eder.',
      },
      {
        id: 'sl-04',
        chapter: 'Öğrenme',
        targetText: 'Little by little, new English phrases begin to feel familiar and natural.',
        turkishText: 'Azar azar yeni İngilizce kalıplar tanıdık ve doğal gelmeye başlıyor.',
        keyPhrase: 'little by little',
        keyPhraseTr: 'azar azar, yavaş yavaş',
        noteTr: 'Süreç anlatan yaygın kalıp.',
      },
      {
        id: 'sl-05',
        chapter: 'Uyku',
        targetText: 'Tomorrow is a fresh start, and I will wake up feeling rested and clear.',
        turkishText: 'Yarın taze bir başlangıç ve dinlenmiş, berrak bir zihinle uyanacağım.',
        keyPhrase: 'a fresh start',
        keyPhraseTr: 'taze bir başlangıç',
        noteTr: 'Gece akışını kapatan yalın cümle.',
      },
    ],
  },

  // ==================== SPANISH ====================
  {
    id: 'pod-es-daily',
    lang: 'es',
    level: 'A2',
    title: 'Madrid’de Günlük Hayat',
    titleTarget: 'Un día tranquilo en Madrid',
    subtitle: 'Kafe, sokak ve akşam sohbetleri',
    durationMin: 8,
    category: 'daily',
    sourceLabel: 'Günlük Hayat',
    coverImage: REAL_PHOTOS.coffee,
    introTr: 'İspanyolca günlük konuşma kesitleri.',
    segments: [
      {
        id: 'es-p1',
        chapter: 'Sabah',
        targetText: 'La luz de la mañana entra suavemente por la ventana mientras me despierto.',
        turkishText: 'Ben uyanırken sabah ışığı pencereden yumuşakça içeri giriyor.',
        keyPhrase: 'mientras me despierto',
        keyPhraseTr: 'ben uyanırken',
        noteTr: '"Mientras" eş zamanlı eylemleri bağlar.',
      },
      {
        id: 'es-p2',
        chapter: 'Kafe',
        targetText: 'Bajo a la cafetería de la esquina y pregunto: ¿me pones un café con leche de avena para llevar?',
        turkishText: 'Köşedeki kafeye iniyor ve soruyorum: "Paket olarak yulaf sütlü bir kahve verir misin?"',
        keyPhrase: '¿me pones',
        keyPhraseTr: 'bana ... verir misin',
        noteTr: 'İspanya’da kafelerde en yerel sipariş kalıbı.',
      },
      {
        id: 'es-p3',
        chapter: 'Yolda',
        targetText: 'Perdona, ¿sabes por dónde se va al andén cuatro?',
        turkishText: 'Affedersiniz, dördüncü perona nereden gidildiğini biliyor musunuz?',
        keyPhrase: 'por dónde se va a',
        keyPhraseTr: '... tarafına nereden gidilir',
        noteTr: 'Yol sormanın akıcı kalıbı.',
      },
      {
        id: 'es-p4',
        chapter: 'Akşam',
        targetText: 'Por un lado el día fue intenso, por otro me siento muy tranquilo ahora.',
        turkishText: 'Bir yandan gün yoğundu, diğer yandan şimdi kendimi çok huzurlu hissediyorum.',
        keyPhrase: 'por un lado ... por otro',
        keyPhraseTr: 'bir yandan ... diğer yandan',
        noteTr: 'Dengeli karşılaştırma yapısı.',
      },
    ],
  },

  // ==================== GERMAN ====================
  {
    id: 'pod-de-daily',
    lang: 'de',
    level: 'A2',
    title: 'Berlin’de Günlük Yaşam',
    titleTarget: 'Ein ruhiger Tag in Berlin',
    subtitle: 'Sabah kahvesi, istasyon ve akşam',
    durationMin: 8,
    category: 'daily',
    sourceLabel: 'Günlük Hayat',
    coverImage: REAL_PHOTOS.city,
    introTr: 'Almanca günlük konuşma kesitleri.',
    segments: [
      {
        id: 'de-p1',
        chapter: 'Sabah',
        targetText: 'Am Morgen öffne ich das Fenster und atme tief die frische Luft ein.',
        turkishText: 'Sabah pencereyi açıyor ve taze havayı derinlemesine içime çekiyorum.',
        keyPhrase: 'tief einatmen',
        keyPhraseTr: 'derin nefes almak',
        noteTr: 'Ayrılabilen fiil cümle sonunda kapanır.',
      },
      {
        id: 'de-p2',
        chapter: 'Kafe',
        targetText: 'Hallo, ich hätte gerne einen Hafer-Latte zum Mitnehmen.',
        turkishText: 'Merhaba, paket olarak yulaf sütlü bir latte rica edebilir miyim?',
        keyPhrase: 'ich hätte gerne',
        keyPhraseTr: '... rica edebilir miyim',
        noteTr: 'Kafelerde kibar sipariş standardı.',
      },
      {
        id: 'de-p3',
        chapter: 'Akşam',
        targetText: 'Am Abend schalte ich ab und genieße die ruhige Zeit zu Hause.',
        turkishText: 'Akşam zihnimi dinlendiriyor ve evdeki sakin zamanın tadını çıkarıyorum.',
        keyPhrase: 'abschalten',
        keyPhraseTr: 'kafayı dinlemek, işten kopmak',
        noteTr: 'Gün sonu rahatlamayı anlatan doğal fiil.',
      },
    ],
  },

  // ==================== JAPANESE ====================
  {
    id: 'pod-ja-daily',
    lang: 'ja',
    level: 'A2',
    title: 'Tokyo’da Sakin Bir Gün',
    titleTarget: '東京の静かな一日',
    subtitle: 'Sabah, kafe ve istasyon konuşmaları',
    durationMin: 8,
    category: 'daily',
    sourceLabel: 'Günlük Hayat',
    coverImage: REAL_PHOTOS.kyoto,
    introTr: 'Japonca günlük konuşma kesitleri.',
    segments: [
      {
        id: 'ja-p1',
        chapter: 'Sabah',
        targetText: 'おはようございます。今日も静かでいい朝ですね。',
        turkishText: 'Günaydın. Bugün de sakin ve güzel bir sabah, değil mi?',
        keyPhrase: 'いい朝ですね',
        keyPhraseTr: 'güzel bir sabah, değil mi',
        noteTr: 'Sonundaki "ね" sıcak ortak duygu katar.',
      },
      {
        id: 'ja-p2',
        chapter: 'Kafe',
        targetText: 'アイスオーツラテをテイクアウトでお願いします。',
        turkishText: 'Paket olarak soğuk yulaf sütlü latte rica ediyorum.',
        keyPhrase: 'をお願いします',
        keyPhraseTr: '... rica ediyorum',
        noteTr: 'Kafelerde kibar sipariş kalıbı.',
      },
      {
        id: 'ja-p3',
        chapter: 'İstasyon',
        targetText: 'すみません、四番ホームはどちらですか。',
        turkishText: 'Affedersiniz, dördüncü peron hangi taraftadır?',
        keyPhrase: 'はどちらですか',
        keyPhraseTr: '... hangi taraftadır',
        noteTr: 'Nazik yön sorma kalıbı.',
      },
    ],
  },
];

export function getPodcastsForLang(lang: LangCode): BilingualPodcast[] {
  const base = BILINGUAL_PODCASTS.filter((p) => p.lang === lang);
  if (lang === 'en') {
    return [...CURATED_EDITORIAL_NEWS, ...INTERNATIONAL_WORLD_STORIES, ...base];
  }
  return base;
}
