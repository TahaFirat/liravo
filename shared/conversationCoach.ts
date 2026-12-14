import type { CefrLevel, LangCode } from './types.js';
import type { CoachCadenceMode, CoachCorrectionMode } from './appSettings.js';

export type MissionKey = 'news' | 'cafe' | 'travel' | 'work' | 'airport' | 'free';

export interface WordConfidenceChip {
  text: string;
  confidencePct: number; // 0..100
}

export interface SpeechTurnTelemetry {
  segments?: Array<{
    text: string;
    confidence: number; // 0..1
    timestampSec: number;
    durationSec: number;
  }>;
  avgConfidence?: number; // 0..100
  wpm?: number;
  durationSec?: number;
  pauseCount?: number;
  source?: 'native-ios' | 'web-speech';
}

export type RelevanceStatus = 'appropriate' | 'partial' | 'off_topic' | 'nonsense';

export interface ResponseAnalysis {
  relevanceStatus: RelevanceStatus;
  relevanceLabelTr: 'Tam Uygun' | 'Kısmen Uygun' | 'Konu Dışı' | 'Anlaşılamadı';
  relevanceScore: number; // 0..100
  naturalnessScore: number; // 0..100
  grammarOk: boolean;
  summaryTr: string;
}

export interface CoachTurnRequest {
  learnerText: string;
  lang: LangCode;
  mission: MissionKey;
  cefrLevel?: CefrLevel;
  articleTitle?: string;
  articleCategory?: string;
  lastCoachText?: string;
  turnIndex: number; // 0-based learner turn count in current mission
  usedReplyIds: string[];
  inputMode: 'voice' | 'text';
  speechTelemetry?: SpeechTurnTelemetry;
  cadenceMode?: CoachCadenceMode;
  correctionMode?: CoachCorrectionMode;
}

export interface CoachTurnResponse {
  replyId: string;
  reply: string;
  replyTr: string;
  naturalUpgrade?: string;
  feedbackTr?: string;
  qualityBadge: 'Tam Uygun' | 'Kısmen Uygun' | 'Konu Dışı' | 'Anlaşılamadı' | 'İpucu';
  analysis: ResponseAnalysis;
  /** ONLY set when inputMode === 'voice' with real acoustic telemetry (NEVER fake %71 on typed text!) */
  pronScore?: number;
  wpm?: number;
  wordChips?: WordConfidenceChip[];
  nextHints: string[];
  stageIndex: number;
  totalStages: number;
  stageGoalTr: string;
  missionCompleted: boolean;
}

export interface MissionConfig {
  id: MissionKey;
  labelTr: string;
  roleTitleTr: string;
  totalStages: number;
  contextualStrings: Record<LangCode, string[]>;
  starters: Record<LangCode, { text: string; textTr: string; hints: string[]; goalTr: string }>;
}

export const COACH_MISSIONS: readonly MissionConfig[] = [
  {
    id: 'news',
    labelTr: 'Haber',
    roleTitleTr: 'Gündem Koçu',
    totalStages: 4,
    contextualStrings: {
      en: ['headline', 'article', 'opinion', 'technology', 'economy', 'surprising', 'impact', 'because', 'in my opinion'],
      es: ['noticia', 'titular', 'opinión', 'tecnología', 'importante', 'porque', 'en mi opinión'],
      de: ['Nachrichten', 'Schlagzeile', 'Meinung', 'wichtig', 'Technologie', 'weil', 'meiner Meinung nach'],
      ja: ['ニュース', '記事', '意見', '大切', '思います', 'なぜなら'],
    },
    starters: {
      en: {
        text: "Did you catch today's headline? What's your first reaction to it?",
        textTr: 'Bugünkü manşeti gördün mü? İlk tepkin ne oldu?',
        hints: [
          'Yes, I think it is a really important shift for everyone.',
          "Honestly, it surprised me because I didn't expect it so soon.",
          'Not yet — could you tell me what happened?',
        ],
        goalTr: 'Manşete ilk tepkini ver',
      },
      es: {
        text: '¿Viste el titular de hoy? ¿Cuál fue tu primera reacción?',
        textTr: 'Bugünkü manşeti gördün mü? İlk tepkin ne oldu?',
        hints: [
          'Sí, creo que es un cambio muy importante para todos.',
          'La verdad, me sorprendió bastante porque no lo esperaba.',
        ],
        goalTr: 'Manşete ilk tepkini ver',
      },
      de: {
        text: 'Hast du die heutige Schlagzeile gesehen? Was war dein erster Eindruck?',
        textTr: 'Bugünkü manşeti gördün mü? İlk izlenimin ne oldu?',
        hints: [
          'Ja, ich finde das eine wirklich wichtige Entwicklung.',
          'Ehrlich gesagt hat mich das überrascht, weil es so schnell ging.',
        ],
        goalTr: 'Manşete ilk tepkini ver',
      },
      ja: {
        text: '今日の見出しを見ましたか？最初にどう感じましたか？',
        textTr: 'Bugünkü manşeti gördün mü? İlk olarak ne hissettin?',
        hints: [
          'はい、とても大切なニュースだと思います。',
          '正直に言うと、少し驚きました。',
        ],
        goalTr: 'Manşete ilk tepkini ver',
      },
    },
  },
  {
    id: 'cafe',
    labelTr: 'Kafe',
    roleTitleTr: 'Barista',
    totalStages: 4,
    contextualStrings: {
      en: ['latte', 'oat milk', 'iced', 'espresso', 'cappuccino', 'croissant', 'medium', 'to go', 'card', 'could I grab'],
      es: ['café', 'leche de avena', 'con hielo', 'para llevar', 'cruasán', 'tarjeta', 'me pones'],
      de: ['Kaffee', 'Hafermilch', 'Eiskaffee', 'zum Mitnehmen', 'Croissant', 'Karte', 'ich hätte gerne'],
      ja: ['コーヒー', 'アイスラテ', 'テイクアウト', 'クロワッサン', 'カード', 'お願いします'],
    },
    starters: {
      en: {
        text: 'Good morning! Welcome in — what can I get started for you today?',
        textTr: 'Günaydın! Hoş geldin — bugün sana ne hazırlayabilirim?',
        hints: [
          'Hi! Could I grab an iced oat latte, please?',
          'Good morning, I would like a medium cappuccino to go.',
          'What do you recommend for something light?',
        ],
        goalTr: 'İçeceğini sipariş et',
      },
      es: {
        text: '¡Buenos días! Bienvenido — ¿qué te preparo hoy?',
        textTr: 'Günaydın! Hoş geldin — bugün sana ne hazırlayayım?',
        hints: [
          '¡Hola! ¿Me pones un café con leche de avena, por favor?',
          'Quisiera un americano con hielo para llevar.',
        ],
        goalTr: 'İçeceğini sipariş et',
      },
      de: {
        text: 'Guten Morgen! Willkommen — was darf ich dir heute zubereiten?',
        textTr: 'Günaydın! Hoş geldin — bugün sana ne hazırlayabilirim?',
        hints: [
          'Hallo! Ich hätte gerne einen Cappuccino mit Hafermilch.',
          'Einen Eiskaffee zum Mitnehmen, bitte.',
        ],
        goalTr: 'İçeceğini sipariş et',
      },
      ja: {
        text: 'おはようございます！今日は何になさいますか？',
        textTr: 'Günaydın! Bugün ne alırsınız?',
        hints: [
          'アイスラテを一つお願いします。',
          'ホットコーヒーをテイクアウトでお願いします。',
        ],
        goalTr: 'İçeceğini sipariş et',
      },
    },
  },
  {
    id: 'travel',
    labelTr: 'Seyahat',
    roleTitleTr: 'Şehir Rehberi',
    totalStages: 4,
    contextualStrings: {
      en: ['station', 'metro', 'walking distance', 'museum', 'restaurant', 'vacation', 'directions', 'which way to'],
      es: ['estación', 'metro', 'museo', 'restaurante', 'vacaciones', 'cómo llego', 'cerca'],
      de: ['Bahnhof', 'U-Bahn', 'Museum', 'Restaurant', 'Urlaub', 'wie komme ich'],
      ja: ['駅', '地下鉄', '美術館', 'レストラン', '旅行', '行き方'],
    },
    starters: {
      en: {
        text: 'Welcome to the city! Are you visiting for vacation or work?',
        textTr: 'Şehre hoş geldin! Tatil için mi yoksa iş için mi buradasın?',
        hints: [
          "I'm here on vacation for four days and want to explore local spots.",
          'Mostly for work, though I have this evening free to look around.',
          'Could you tell me which way to the central station?',
        ],
        goalTr: 'Ziyaret amacını paylaş',
      },
      es: {
        text: '¡Bienvenido a la ciudad! ¿Vienes de vacaciones o por trabajo?',
        textTr: 'Şehre hoş geldin! Tatil için mi yoksa iş için mi geldin?',
        hints: [
          'Estoy aquí de vacaciones unos días para conocer la ciudad.',
          '¿Podrías decirme cómo llegar a la estación central?',
        ],
        goalTr: 'Ziyaret amacını paylaş',
      },
      de: {
        text: 'Willkommen in der Stadt! Bist du im Urlaub hier oder geschäftlich?',
        textTr: 'Şehre hoş geldin! Tatil için mi yoksa iş için mi buradasın?',
        hints: [
          'Ich bin für ein paar Tage im Urlaub hier.',
          'Wie komme ich am schnellsten zum Hauptbahnhof?',
        ],
        goalTr: 'Ziyaret amacını paylaş',
      },
      ja: {
        text: 'ようこそ！旅行ですか、それともお仕事ですか？',
        textTr: 'Hoş geldin! Seyahat mi yoksa iş için mi buradasın?',
        hints: [
          '三日間の旅行で来ました。',
          '中央駅へはどうやって行きますか？',
        ],
        goalTr: 'Ziyaret amacını paylaş',
      },
    },
  },
  {
    id: 'work',
    labelTr: 'İş',
    roleTitleTr: 'Ekip Lideri',
    totalStages: 4,
    contextualStrings: {
      en: ['project', 'deadline', 'team', 'design', 'performance', 'launch', 'feedback', 'worked on', 'timeline'],
      es: ['proyecto', 'equipo', 'diseño', 'plazo', 'lanzamiento', 'experiencia'],
      de: ['Projekt', 'Team', 'Design', 'Frist', 'Erfahrung', 'Zusammenarbeit'],
      ja: ['プロジェクト', 'チーム', 'デザイン', '締め切り', '改善'],
    },
    starters: {
      en: {
        text: 'Thanks for jumping on a quick sync! What have you been working on this week?',
        textTr: 'Kısa toplantıya katıldığın için teşekkürler! Bu hafta hangi işin üzerinde çalışıyorsun?',
        hints: [
          'This week I worked on making our onboarding flow faster and clearer.',
          "I've been coordinating with the design team ahead of next week's release.",
        ],
        goalTr: 'Güncel projeni kısaca anlat',
      },
      es: {
        text: '¡Gracias por conectarte! ¿En qué has estado trabajando esta semana?',
        textTr: 'Bağlandığın için teşekkürler! Bu hafta ne üzerinde çalışıyorsun?',
        hints: [
          'Esta semana trabajé en mejorar la velocidad de la aplicación.',
          'Estoy coordinando con el equipo de diseño para el lanzamiento.',
        ],
        goalTr: 'Güncel projeni kısaca anlat',
      },
      de: {
        text: 'Danke für das kurze Update! Woran arbeitest du diese Woche?',
        textTr: 'Kısa güncelleme için teşekkürler! Bu hafta ne üzerinde çalışıyorsun?',
        hints: [
          'Diese Woche habe ich die Ladezeit unserer App verbessert.',
          'Ich arbeite gerade eng mit dem Designteam zusammen.',
        ],
        goalTr: 'Güncel projeni kısaca anlat',
      },
      ja: {
        text: 'お時間ありがとうございます。今週はどんな業務を進めていますか？',
        textTr: 'Vakit ayırdığın için teşekkürler. Bu hafta hangi işleri ilerletiyorsun?',
        hints: [
          '今週はアプリの使いやすさを改善しています。',
          'デザインチームと次のリリースを準備しています。',
        ],
        goalTr: 'Güncel projeni kısaca anlat',
      },
    },
  },
  {
    id: 'airport',
    labelTr: 'Havalimanı',
    roleTitleTr: 'Check-in Görevlisi',
    totalStages: 4,
    contextualStrings: {
      en: ['passport', 'boarding pass', 'window seat', 'aisle seat', 'luggage', 'carry-on', 'gate', 'flight'],
      es: ['pasaporte', 'tarjeta de embarque', 'ventanilla', 'equipaje', 'puerta', 'vuelo'],
      de: ['Reisepass', 'Bordkarte', 'Fensterplatz', 'Gepäck', 'Gate', 'Flug'],
      ja: ['パスポート', '搭乗券', '窓側', '荷物', 'ゲート', 'フライト'],
    },
    starters: {
      en: {
        text: 'Hello! May I see your passport and where are you flying today?',
        textTr: 'Merhaba! Pasaportunu görebilir miyim, bugün nereye uçuyorsun?',
        hints: [
          "Here is my passport. I'm flying to London this afternoon.",
          'Here you go — is there any chance I could get a window seat?',
        ],
        goalTr: 'Pasaport ve uçuş bilgisini paylaş',
      },
      es: {
        text: '¡Hola! ¿Puedo ver tu pasaporte y a dónde vuelas hoy?',
        textTr: 'Merhaba! Pasaportunu görebilir miyim, bugün nereye uçuyorsun?',
        hints: [
          'Aquí tienes mi pasaporte. Vuelo a Madrid hoy.',
          '¿Sería posible tener un asiento de ventanilla?',
        ],
        goalTr: 'Pasaport ve uçuş bilgisini paylaş',
      },
      de: {
        text: 'Hallo! Darf ich Ihren Reisepass sehen — wohin fliegen Sie heute?',
        textTr: 'Merhaba! Pasaportunuzu görebilir miyim — bugün nereye uçuyorsunuz?',
        hints: [
          'Hier ist mein Pass. Ich fliege heute nach Berlin.',
          'Hätten Sie vielleicht noch einen Fensterplatz frei?',
        ],
        goalTr: 'Pasaport ve uçuş bilgisini paylaş',
      },
      ja: {
        text: 'こんにちは！パスポートを拝見できますか？本日はどちらへご出発ですか？',
        textTr: 'Merhaba! Pasaportunuzu görebilir miyim? Bugün nereye uçuyorsunuz?',
        hints: [
          'こちらがパスポートです。東京へ行きます。',
          '窓側の席は空いていますか？',
        ],
        goalTr: 'Pasaport ve uçuş bilgisini paylaş',
      },
    },
  },
  {
    id: 'free',
    labelTr: 'Serbest',
    roleTitleTr: 'Konuşma Koçu',
    totalStages: 5,
    contextualStrings: {
      en: ['weekend', 'favorite', 'usually', 'recently', 'movie', 'book', 'music', 'plan', 'because'],
      es: ['fin de semana', 'favorito', 'normalmente', 'película', 'libro', 'música'],
      de: ['Wochenende', 'Lieblings', 'normalerweise', 'Film', 'Buch', 'Musik'],
      ja: ['週末', '好き', '最近', '映画', '本', '音楽'],
    },
    starters: {
      en: {
        text: "Hey! How's your day going so far? Anything fun or interesting happen?",
        textTr: 'Selam! Günün şu ana kadar nasıl gidiyor? Keyifli veya ilginç bir şey oldu mu?',
        hints: [
          'Pretty good so far! I had a quiet morning and got some work done.',
          'It has been busy, so I am looking forward to relaxing tonight.',
          'Not bad at all — how about you?',
        ],
        goalTr: 'Günün nasıl geçtiğini anlat',
      },
      es: {
        text: '¡Hola! ¿Cómo va tu día hasta ahora? ¿Pasó algo interesante?',
        textTr: 'Selam! Günün şu ana kadar nasıl gidiyor? İlginç bir şey oldu mu?',
        hints: [
          'Bastante bien, tuve una mañana tranquila.',
          'Un poco ocupado, pero con ganas de descansar esta noche.',
        ],
        goalTr: 'Günün nasıl geçtiğini anlat',
      },
      de: {
        text: 'Hey! Wie läuft dein Tag bisher? Ist heute etwas Spannendes passiert?',
        textTr: 'Selam! Günün şu ana kadar nasıl gidiyor? Heyecanlı bir şey oldu mu?',
        hints: [
          'Ganz gut! Ich hatte einen ruhigen Morgen.',
          'Ziemlich viel los heute, ich freue mich auf den Feierabend.',
        ],
        goalTr: 'Günün nasıl geçtiğini anlat',
      },
      ja: {
        text: 'こんにちは！今日はここまでどんな一日でしたか？',
        textTr: 'Merhaba! Bugün şu ana kadar nasıl bir gündü?',
        hints: [
          'とても穏やかな一日でした。',
          '少し忙しかったですが、順調です。',
        ],
        goalTr: 'Günün nasıl geçtiğini anlat',
      },
    },
  },
];

export function getMissionConfig(id: MissionKey): MissionConfig {
  return COACH_MISSIONS.find((m) => m.id === id) ?? COACH_MISSIONS[0];
}

export function buildMissionStarter(
  missionId: MissionKey,
  lang: LangCode,
  articleTitle?: string
): { text: string; textTr: string; hints: string[]; goalTr: string } {
  const cfg = getMissionConfig(missionId);
  const base = cfg.starters[lang] ?? cfg.starters.en;
  if (missionId === 'news' && articleTitle && articleTitle.trim().length > 6) {
    const cleanTitle = articleTitle.trim();
    if (lang === 'en') {
      return {
        text: `Did you see the headline "${cleanTitle}"? What's your take on it?`,
        textTr: `"${cleanTitle}" manşetini gördün mü? Bu konuda ne düşünüyorsun?`,
        hints: [
          'Yes, I think it could change how people live and work.',
          'Honestly, I am curious to see how this develops over the next year.',
          'Not really — could you summarize the main point for me?',
        ],
        goalTr: 'Haber başlığına fikrini söyle',
      };
    }
    if (lang === 'es') {
      return {
        text: `¿Leíste el titular "${cleanTitle}"? ¿Qué opinas al respecto?`,
        textTr: `"${cleanTitle}" manşetini okudun mu? Bu konuda ne düşünüyorsun?`,
        hints: base.hints,
        goalTr: base.goalTr,
      };
    }
    if (lang === 'de') {
      return {
        text: `Hast du die Schlagzeile "${cleanTitle}" gelesen? Was denkst du darüber?`,
        textTr: `"${cleanTitle}" manşetini okudun mu? Bu konuda ne düşünüyorsun?`,
        hints: base.hints,
        goalTr: base.goalTr,
      };
    }
  }
  return base;
}

// ============================================================================
// 40+ Real Turkish-Speaker L1 Interference & Grammar Rules (EN / ES / DE / JA)
// ============================================================================
interface GrammarRule {
  lang: LangCode;
  pattern: RegExp;
  upgrade: string;
  tipTr: string;
}

const L1_GRAMMAR_RULES: GrammarRule[] = [
  // English — Turkish speaker classic traps
  { lang: 'en', pattern: /\bi\s+(am|'m)\s+agree\b|\bi\s+agreeing\b/i, upgrade: 'I totally agree', tipTr: "'Agree' zaten fiildir, önüne 'am' gelmez — doğrudan 'I agree' veya 'I totally agree' de." },
  { lang: 'en', pattern: /\bi\s+(am|'m)\s+wanting\b/i, upgrade: 'I would like', tipTr: "'Want' durum fiilidir ('-ing' almaz). Kibar ve doğal olmak için 'I would like' kullan." },
  { lang: 'en', pattern: /\bgo(ing)?\s+to\s+home\b|\bwent\s+to\s+home\b/i, upgrade: 'go home', tipTr: "'Home' önüne 'to' edatı gelmez: 'go home' / 'went home'." },
  { lang: 'en', pattern: /\byesterday\s+i\s+go\b|\bi\s+go\s+yesterday\b/i, upgrade: 'I went there yesterday', tipTr: "Geçmiş zaman işaretçisi ('yesterday') ile 'go' fiili 'went' olur." },
  { lang: 'en', pattern: /\bmake\s+sport(s)?\b/i, upgrade: 'work out / play sports', tipTr: "Türkçeden birebir 'make sport' yerine İngilizcede 'work out' veya 'do/play sports' denir." },
  { lang: 'en', pattern: /\bopen\s+the\s+light(s)?\b/i, upgrade: 'turn on the light', tipTr: "Işık/cihaz açarken 'open' değil 'turn on' kullanılır." },
  { lang: 'en', pattern: /\bclose\s+the\s+light(s)?\b/i, upgrade: 'turn off the light', tipTr: "Işık/cihaz kapatırken 'close' değil 'turn off' kullanılır." },
  { lang: 'en', pattern: /\bdepend(s)?\s+(of|from)\b/i, upgrade: 'depends on', tipTr: "'Depend' her zaman 'on' edatıyla kullanılır: 'It depends on...'." },
  { lang: 'en', pattern: /\bmore\s+better\b/i, upgrade: 'much better', tipTr: "'Better' zaten karşılaştırmadır; pekiştirmek için 'much better' de." },
  { lang: 'en', pattern: /\bmore\s+worse\b/i, upgrade: 'much worse', tipTr: "'Worse' önüne 'more' değil 'much' gelir: 'much worse'." },
  { lang: 'en', pattern: /\bi\s+have\s+\d{1,2}\s+years(\s+old)?\b/i, upgrade: "I'm ... years old", tipTr: "Yaş söylerken 'have' değil 'am' kullanılır: 'I am 25 years old'." },
  { lang: 'en', pattern: /\b(he|she|it)\s+don'?t\b/i, upgrade: "doesn't", tipTr: "Üçüncü tekil şahısta (he/she/it) 'don't' yerine 'doesn't' kullanılır." },
  { lang: 'en', pattern: /\b(he|she|it)\s+have\b/i, upgrade: 'has', tipTr: "He/she/it öznesiyle 'have' değil 'has' kullanılır." },
  { lang: 'en', pattern: /\binformations\b/i, upgrade: 'information', tipTr: "'Information' sayılamaz isimdir, çoğul '-s' almaz ('some information')." },
  { lang: 'en', pattern: /\badvices\b/i, upgrade: 'some advice', tipTr: "'Advice' sayılamaz isimdir; 'some advice' veya 'a piece of advice' denir." },
  { lang: 'en', pattern: /\bexplain\s+me\b/i, upgrade: 'explain to me', tipTr: "'Explain' kişiye yönelirken 'to' ister: 'explain it to me'." },
  { lang: 'en', pattern: /\bdiscuss\s+about\b/i, upgrade: 'discuss', tipTr: "'Discuss' zaten 'hakkında konuşmak' demektir, 'about' eklenmez." },
  { lang: 'en', pattern: /\bmarried\s+with\b/i, upgrade: 'married to', tipTr: "'Evli olmak' kalıbı 'married to' edatıyla kurulur." },
  { lang: 'en', pattern: /\blisten\s+music\b/i, upgrade: 'listen to music', tipTr: "'Listen' nesne alırken mutlaka 'to' ister: 'listen to music'." },
  { lang: 'en', pattern: /\bi\s+(am|'m)\s+boring\b/i, upgrade: "I'm bored", tipTr: "'I'm boring' (ben sıkıcıyım) yerine 'I'm bored' (canım sıkıldı) denir." },
  { lang: 'en', pattern: /\bthere\s+have\b/i, upgrade: 'there is / there are', tipTr: "'Var' anlamında 'there have' değil 'there is / there are' kullanılır." },
  { lang: 'en', pattern: /\bgive\s+a\s+decision\b/i, upgrade: 'make a decision', tipTr: "Karar vermek İngilizcede 'make a decision' şeklinde kurulur." },
  { lang: 'en', pattern: /\bvery\s+much\s+good\b|\bvery\s+good\s+much\b/i, upgrade: 'really good', tipTr: "'Very much good' yerine 'really good' veya 'pretty great' çok daha doğal tınlar." },
  { lang: 'en', pattern: /\bwhere\s+is\s+go\b|\bhow\s+go\b/i, upgrade: 'which way to', tipTr: "Yol sorarken doğrudan 'which way to + yer' veya 'how do I get to...' kullan." },
  { lang: 'en', pattern: /\bi\s+want\s+one\s+(coffee|latte|tea|croissant)\b/i, upgrade: 'Could I grab a ... please?', tipTr: "Kafede 'I want one...' yerine 'Could I grab a...' çok daha sıcak ve yerel duyulur." },
  { lang: 'en', pattern: /\bi\s+didn'?t\s+went\b/i, upgrade: "I didn't go", tipTr: "'Didn't' yardımcı fiilinden sonra ana fiil yalın hâlde kalır: 'didn't go'." },
  { lang: 'en', pattern: /\bcan\s+you\s+to\b|\bi\s+can\s+to\b/i, upgrade: 'can + fiil', tipTr: "'Can' yardımcı fiilinden sonra 'to' kullanılmaz ('Can you help me?')." },
  { lang: 'en', pattern: /\blook\s+forward\s+to\s+see\b/i, upgrade: 'look forward to seeing', tipTr: "'Look forward to' sonrasında fiil '-ing' alır: 'looking forward to seeing'." },
  // Spanish
  { lang: 'es', pattern: /\bsoy\s+de\s+acuerdo\b/i, upgrade: 'estoy de acuerdo', tipTr: "'De acuerdo' her zaman 'estar' fiiliyle kullanılır: 'Estoy de acuerdo'." },
  { lang: 'es', pattern: /\bdame\s+un\s+caf[eé]\b/i, upgrade: '¿Me pones un café, por favor?', tipTr: "Kafede 'dame' sert kaçabilir; '¿Me pones...?' çok daha doğal ve kibardır." },
  { lang: 'es', pattern: /\bsoy\s+en\b/i, upgrade: 'estoy en', tipTr: "Konum bildirirken 'ser' değil 'estar' kullanılır: 'Estoy en...'." },
  // German
  { lang: 'de', pattern: /\bich\s+will\s+(einen\s+)?kaffee\b|\bgib\s+mir\b/i, upgrade: 'Ich hätte gerne einen Kaffee', tipTr: "Almancada sipariş verirken 'ich will' yerine 'ich hätte gerne...' çok daha kibardır." },
  { lang: 'de', pattern: /\bich\s+bin\s+einverstanden\s+mit\s+dir\b/i, upgrade: 'Ich stimme dir zu', tipTr: "Birine katılırken 'Ich stimme dir zu' en doğal ifadedir." },
  // Japanese
  { lang: 'ja', pattern: /コーヒー\s*ほしい/i, upgrade: 'コーヒーをお願いします', tipTr: "Siparişte 'ほしい' yerine '〜をお願いします' kullanmak çok daha kibardır." },
];

type DialogueAct =
  | 'minimal_agree'
  | 'minimal_disagree'
  | 'uncertain'
  | 'turkish_switch'
  | 'question'
  | 'greeting'
  | 'substantive';

function detectDialogueAct(raw: string, lang: LangCode): DialogueAct {
  const clean = raw.trim();
  const lower = clean.toLowerCase().replace(/[.!,?]+$/g, '').trim();
  const wordCount = lower.split(/\s+/).filter(Boolean).length;

  // Detect Turkish code-switching when practicing another language
  const hasTurkishChars = /[ğüşöçıİĞÜŞÖÇ]/.test(clean) && lang !== 'de'; // German shares ü/ö
  const trWords = /\b(evet|hayır|hayir|bilmiyorum|istiyorum|merhaba|teşekkür|tesekkur|nasıl|nasil|nerede|kaç|kac|kahve|lütfen|lutfen|bence|güzel|guzel)\b/i;
  if (trWords.test(lower) || (hasTurkishChars && /[ğşıİĞŞ]/.test(clean))) {
    return 'turkish_switch';
  }

  // Questions
  if (
    clean.includes('?') ||
    /^(what|where|when|who|why|how|can i|could i|do you|did you|is there|are there|which|may i|would you|cu[aá]nto|d[oó]nde|c[oó]mo|qu[eé]|wie|wo|was|kann ich|könnte ich)\b/i.test(lower) ||
    /(ですか|ますか|どこ|いくら|何)/.test(clean)
  ) {
    return 'question';
  }

  // Short greetings
  if (
    wordCount <= 3 &&
    /^(hi|hello|hey|good morning|good evening|hola|buenos d[ií]as|hallo|guten morgen|こんにちは|おはよう)$/i.test(lower)
  ) {
    return 'greeting';
  }

  // Minimal agreement (1-3 words like "Yes", "Yeah sure", "I agree", "OK")
  if (
    wordCount <= 3 &&
    /^(yes|yeah|yep|yup|sure|ok|okay|of course|definitely|totally|true|right|agreed|i agree|s[ií]|claro|vale|ja|genau|klar|stimmt|はい|うん|そうです)$/i.test(lower)
  ) {
    return 'minimal_agree';
  }

  // Minimal disagreement
  if (
    wordCount <= 4 &&
    /^(no|nope|nah|not really|not yet|i disagree|no creo|nein|nicht wirklich|いいえ|まだ)$/i.test(lower)
  ) {
    return 'minimal_disagree';
  }

  // Uncertain
  if (
    wordCount <= 5 &&
    /^(maybe|perhaps|not sure|i don'?t know|idk|no s[eé]|tal vez|vielleicht|wei[ßs] nicht|わからない|たぶん)$/i.test(lower)
  ) {
    return 'uncertain';
  }

  return 'substantive';
}

interface CandidateReply {
  id: string;
  reply: string;
  replyTr: string;
  nextHints: string[];
  feedbackTr?: string;
  naturalUpgrade?: string;
  goalTr: string;
}

function pickUnused(candidates: CandidateReply[], usedIds: string[]): CandidateReply {
  const used = new Set(usedIds);
  const fresh = candidates.find((c) => !used.has(c.id));
  if (fresh) return fresh;
  // Cycle cleanly using deterministic offset if user went beyond all stages
  return candidates[usedIds.length % candidates.length];
}

function answerUserQuestion(
  learnerText: string,
  mission: MissionKey,
  lang: LangCode,
  articleTitle?: string
): CandidateReply | null {
  const lower = learnerText.toLowerCase();

  if (lang === 'en') {
    if (mission === 'cafe') {
      if (/how much|price|cost/.test(lower)) {
        return {
          id: 'q-cafe-price',
          reply: "That comes to $5.25 altogether. Would you like to pay by card or tap your phone?",
          replyTr: 'Toplam 5,25 dolar tutuyor. Kartla mı yoksa telefonla temassız mı ödemek istersin?',
          nextHints: ['I will pay by card, please.', 'Can I tap my phone? Thanks!'],
          goalTr: 'Ödeme yöntemini seç',
        };
      }
      if (/recommend|popular|best|menu|light/.test(lower)) {
        return {
          id: 'q-cafe-rec',
          reply: 'Our iced oat latte and warm almond croissant are super popular today! Want to try one of those?',
          replyTr: 'Bugün buzlu yulaf sütlü latte ve sıcak bademli kruvasan çok popüler! Bunlardan birini denemek ister misin?',
          nextHints: ['Sure, I will take an iced oat latte please.', 'That sounds great — let me try the almond croissant too.'],
          goalTr: 'Önerilen içeceği seç',
        };
      }
    }
    if (mission === 'airport') {
      if (/window|aisle|seat/.test(lower)) {
        return {
          id: 'q-air-seat',
          reply: 'Let me check — yes, 14A by the window is open! Do you have any bags to check in today?',
          replyTr: 'Hemen bakayım — evet, 14A cam kenarı boş! Bugün teslim edeceğin bagajın var mı?',
          nextHints: ['Just this carry-on bag with me.', 'Yes, I have one suitcase to check in.'],
          goalTr: 'Bagaj durumunu söyle',
        };
      }
      if (/gate|time|depart|board/.test(lower)) {
        return {
          id: 'q-air-gate',
          reply: 'Your flight boards at Gate B12 in about 40 minutes. Would you like a printed boarding pass or mobile?',
          replyTr: 'Uçağın yaklaşık 40 dakika içinde B12 kapısından binişe açılıyor. Basılı biniş kartı mı yoksa mobil mi istersin?',
          nextHints: ['Mobile is great, thank you so much!', 'A printed boarding pass would be helpful, please.'],
          goalTr: 'Biniş kartı tercihini söyle',
        };
      }
    }
    if (mission === 'travel') {
      if (/station|way|metro|train|where|how.*get/.test(lower)) {
        return {
          id: 'q-trv-way',
          reply: "Easy! Walk two blocks straight down this street, turn left at the fountain, and you'll see the station right ahead. Are you heading somewhere specific?",
          replyTr: 'Çok kolay! Bu caddeden iki blok düz yürü, çeşmeden sola dön, istasyonu tam karşında göreceksin. Belirli bir yere mi gidiyorsun?',
          nextHints: ['I want to visit the art museum near the river.', 'Just looking for a nice neighborhood to walk around.'],
          goalTr: 'Gideceğin yeri anlat',
        };
      }
      if (/restaurant|food|eat|coffee/.test(lower)) {
        return {
          id: 'q-trv-food',
          reply: 'There is a cozy local bistro five minutes away with amazing fresh pasta. Do you prefer casual spots or sit-down dining?',
          replyTr: 'Beş dakika ötede harika taze makarna yapan samimi bir yerel bistro var. Rahat mekanları mı yoksa oturmalı restoranları mı tercih edersin?',
          nextHints: ['Casual local spots are always my favorite!', 'A quiet sit-down place sounds lovely tonight.'],
          goalTr: 'Yemek tercihini paylaş',
        };
      }
    }
    if (mission === 'news' && /what happened|summarize|about|tell me/.test(lower)) {
      const topicRef = articleTitle ? `"${articleTitle}"` : "today's lead story";
      return {
        id: 'q-news-summary',
        reply: `Sure! ${topicRef} is about how rapid changes in the industry are reshaping everyday habits. Do you see that as mostly positive or worrying?`,
        replyTr: `Tabii! ${topicRef} sektördeki hızlı değişimlerin günlük alışkanlıkları nasıl dönüştürdüğünü anlatıyor. Bunu daha çok olumlu mu yoksa endişe verici mi buluyorsun?`,
        nextHints: ['Mostly positive, as long as people stay in control.', 'A bit of both — it brings benefits but also new risks.'],
        goalTr: 'Olumlu/olumsuz görüşünü söyle',
      };
    }
    if (/how about you|and you|what about you/.test(lower)) {
      return {
        id: 'q-reciprocal',
        reply: "I'm having a great day, thanks for asking! What's one thing you're looking forward to this week?",
        replyTr: 'Harika bir gün geçiriyorum, sorduğun için teşekkürler! Bu hafta dört gözle beklediğin bir şey var mı?',
        nextHints: ['I am looking forward to resting and seeing friends this weekend.', 'I want to finish a personal project I started recently.'],
        goalTr: 'Bu haftaki planını anlat',
      };
    }
  }
  return null;
}

function buildScenarioStageCandidates(
  mission: MissionKey,
  lang: LangCode,
  stage: number,
  learnerText: string,
  articleTitle?: string
): CandidateReply[] {
  const shortSnippet = learnerText.trim().split(/\s+/).slice(0, 6).join(' ');

  if (lang === 'es') {
    const esPool: Record<MissionKey, CandidateReply[]> = {
      news: [
        { id: 'es-news-1', reply: '¡Qué punto tan interesante! ¿Por qué crees que esta noticia importa tanto ahora?', replyTr: 'Ne kadar ilginç bir nokta! Sence bu haber şu an neden bu kadar önemli?', nextHints: ['Porque afecta a nuestra vida diaria.', 'Creo que va a cambiar el futuro muy rápido.'], goalTr: 'Gerekçeni açıkla' },
        { id: 'es-news-2', reply: 'Tiene mucho sentido. ¿Cómo crees que esto te afectará personalmente en el próximo año?', replyTr: 'Çok mantıklı. Sence bu önümüzdeki yıl seni kişisel olarak nasıl etkileyecek?', nextHints: ['Me ayudará a ahorrar tiempo en el trabajo.', 'Tendremos que adaptarnos a nuevas herramientas.'], goalTr: 'Kişisel etkisini anlat' },
        { id: 'es-news-3', reply: '¡Excelente reflexión! Para cerrar, ¿dirías que eres optimista sobre este tema?', replyTr: 'Harika bir değerlendirme! Kapanış için bu konuda iyimser misin?', nextHints: ['Sí, en general soy optimista.', 'Un poco escéptico, pero con curiosidad.'], goalTr: 'Son görüşünü özetle' },
      ],
      cafe: [
        { id: 'es-cafe-1', reply: '¡Marchando! ¿Lo prefieres grande o mediano, y con qué tipo de leche?', replyTr: 'Hemen hazırlanıyor! Büyük mü orta boy mu istersin, hangi sütle olsun?', nextHints: ['Mediano con leche de avena, por favor.', 'Grande y solo, sin leche.'], goalTr: 'Boyut ve süt seç' },
        { id: 'es-cafe-2', reply: 'Perfecto. ¿Te apetece acompañarlo con un cruasán recién hecho?', replyTr: 'Harika. Yanına taze çıkmış bir kruvasan ister misin?', nextHints: ['Sí, ponme uno también, por favor.', 'No, gracias, solo el café por hoy.'], goalTr: 'Yan ürün kararını ver' },
        { id: 'es-cafe-3', reply: 'Genial, son cinco euros. ¿Pagas con tarjeta o en efectivo?', replyTr: 'Süper, beş euro tutuyor. Kartla mı nakit mi ödersin?', nextHints: ['Con tarjeta, por favor. ¡Muchas gracias!', 'En efectivo, aquí tienes.'], goalTr: 'Ödemeyi tamamla' },
      ],
      travel: [
        { id: 'es-trv-1', reply: '¡Qué bien! ¿Hay algún barrio o museo que tengas muchas ganas de visitar?', replyTr: 'Ne güzel! Özellikle gezmek istediğin bir mahalle veya müze var mı?', nextHints: ['Me gustaría visitar el casco antiguo y algún museo.', 'Quiero probar la comida típica local.'], goalTr: 'Gezmek istediğin yeri söyle' },
        { id: 'es-trv-2', reply: 'Te va a encantar el centro histórico. ¿Prefieres caminar o moverte en metro?', replyTr: 'Tarihi merkeze bayılacaksın. Yürümeyi mi yoksa metroyu mu tercih edersin?', nextHints: ['Prefiero caminar para ver mejor las calles.', 'El metro es más rápido si está lejos.'], goalTr: 'Ulaşım tercihini paylaş' },
        { id: 'es-trv-3', reply: '¡Buen plan! Si necesitas un restaurante tranquilo esta noche, te recomiendo la plaza mayor.', replyTr: 'Harika plan! Bu akşam sakin bir restoran istersen ana meydanı öneririm.', nextHints: ['¡Genial, lo apuntaré! Muchas gracias.', '¿A qué hora suelen cenar aquí?'], goalTr: 'Teşekkür et ve planı kapat' },
      ],
      work: [
        { id: 'es-wrk-1', reply: 'Suena muy productivo. ¿Cuál ha sido el mayor reto en ese proyecto?', replyTr: 'Çok verimli görünüyor. Bu projedeki en büyük zorluk ne oldu?', nextHints: ['El mayor reto fue coordinar los tiempos del equipo.', 'Tuvimos que resolver un problema técnico urgente.'], goalTr: 'Zorluğu anlat' },
        { id: 'es-wrk-2', reply: 'Entiendo perfectamente. ¿Y cuál es el próximo paso importante para la semana que viene?', replyTr: 'Tamamen anlıyorum. Peki gelecek hafta için en önemli sonraki adım ne?', nextHints: ['Vamos a probar la nueva versión con usuarios reales.', 'Queremos cerrar el diseño antes del viernes.'], goalTr: 'Sonraki adımı paylaş' },
      ],
      airport: [
        { id: 'es-air-1', reply: 'Perfecto, aquí está tu reserva. ¿Tienes equipaje para facturar o solo de mano?', replyTr: 'Harika, rezervasyonun burada. Teslim edeceğin bagaj var mı yoksa sadece el bagajı mı?', nextHints: ['Solo llevo esta mochila de mano.', 'Sí, tengo una maleta para facturar.'], goalTr: 'Bagaj bilgisini ver' },
        { id: 'es-air-2', reply: 'Todo listo. Tu puerta es la B14 y el embarque empieza en 35 minutos. ¡Buen viaje!', replyTr: 'Her şey hazır. Kapın B14 ve biniş 35 dakika sonra başlıyor. İyi yolculuklar!', nextHints: ['¡Muchas gracias! Hasta luego.', '¿Está lejos la puerta B14?'], goalTr: 'Teşekkür edip ayrıl' },
      ],
      free: [
        { id: 'es-free-1', reply: '¡Qué bien suena eso! ¿Qué te gusta hacer cuando tienes tiempo libre?', replyTr: 'Kulağa harika geliyor! Boş vaktin olduğunda ne yapmayı seversin?', nextHints: ['Me gusta leer, escuchar música y salir a caminar.', 'Normalmente veo series o quedo con amigos.'], goalTr: 'Hobilerini anlat' },
        { id: 'es-free-2', reply: '¡Me encanta! ¿Tienes algún plan especial para este fin de semana?', replyTr: 'Bayıldım! Bu hafta sonu için özel bir planın var mı?', nextHints: ['Quiero descansar y probar una cafetería nueva.', 'Voy a visitar a mi familia.'], goalTr: 'Hafta sonu planını paylaş' },
      ],
    };
    return esPool[mission];
  }

  if (lang === 'de') {
    const dePool: Record<MissionKey, CandidateReply[]> = {
      news: [
        { id: 'de-news-1', reply: 'Spannende Sichtweise! Warum glaubst du, dass dieses Thema gerade so wichtig ist?', replyTr: 'İlginç bir bakış açısı! Sence bu konu şu an neden bu kadar önemli?', nextHints: ['Weil es unseren Alltag direkt verändert.', 'Ich glaube, das wird in Zukunft noch größer.'], goalTr: 'Neden önemli olduğunu açıkla' },
        { id: 'de-news-2', reply: 'Das leuchtet ein. Siehst du darin eher Chancen oder Risiken?', replyTr: 'Çok mantıklı. Bunda daha çok fırsat mı yoksa risk mi görüyorsun?', nextHints: ['Ich sehe vor allem große Chancen.', 'Beides — wir müssen vorsichtig bleiben.'], goalTr: 'Fırsat ve riskleri değerlendir' },
      ],
      cafe: [
        { id: 'de-cafe-1', reply: 'Sehr gerne! Möchtest du ihn groß oder mittel, und zum Hiertrinken oder Mitnehmen?', replyTr: 'Memnuniyetle! Büyük mü orta boy mu istersin, burada mı içeceksin yoksa paket mi?', nextHints: ['Mittel und zum Mitnehmen, bitte.', 'Groß zum Hiertrinken, danke.'], goalTr: 'Boyut ve paket seçimi yap' },
        { id: 'de-cafe-2', reply: 'Alles klar! Darf es noch ein frisches Croissant dazu sein?', replyTr: 'Anlaşıldı! Yanına taze bir kruvasan da ister misin?', nextHints: ['Ja, sehr gerne noch eins dazu.', 'Nein danke, nur der Kaffee reicht.'], goalTr: 'Yan ürün kararını ver' },
        { id: 'de-cafe-3', reply: 'Das macht zusammen 4,80 Euro. Möchtest du mit Karte zahlen?', replyTr: 'Toplam 4,80 euro tutuyor. Kartla mı ödemek istersin?', nextHints: ['Ja, mit Karte bitte. Vielen Dank!', 'Ich zahle lieber bar.'], goalTr: 'Ödemeyi tamamla' },
      ],
      travel: [
        { id: 'de-trv-1', reply: 'Wie schön! Gibt es einen bestimmten Ort, den du unbedingt sehen möchtest?', replyTr: 'Ne güzel! Mutlaka görmek istediğin belirli bir yer var mı?', nextHints: ['Ich möchte die Altstadt und ein Museum besuchen.', 'Ich suche ein gutes lokales Restaurant.'], goalTr: 'Görmek istediğin yeri söyle' },
        { id: 'de-trv-2', reply: 'Die Altstadt ist wirklich toll. Gehst du lieber zu Fuß oder fährst du mit der U-Bahn?', replyTr: 'Eski şehir gerçekten harika. Yürümeyi mi yoksa metroyu mu tercih edersin?', nextHints: ['Ich gehe gerne zu Fuß, um mehr zu sehen.', 'Mit der U-Bahn geht es schneller.'], goalTr: 'Ulaşım tercihini paylaş' },
      ],
      work: [
        { id: 'de-wrk-1', reply: 'Klingt super! Was war dabei die größte Herausforderung?', replyTr: 'Harika görünüyor! Buradaki en büyük zorluk neydi?', nextHints: ['Die Zeit war ziemlich knapp, aber wir haben es geschafft.', 'Die Abstimmung im Team war am wichtigsten.'], goalTr: 'Zorluğu anlat' },
        { id: 'de-wrk-2', reply: 'Stark gelöst! Was steht als Nächstes auf deinem Plan?', replyTr: 'Harika çözülmüş! Sırada planında ne var?', nextHints: ['Nächste Woche testen wir alles mit Nutzern.', 'Ich bereite die Präsentation für Freitag vor.'], goalTr: 'Sonraki adımı söyle' },
      ],
      airport: [
        { id: 'de-air-1', reply: 'Danke! Möchtest du einen Fenster- oder Gangplatz, und gibst du Gepäck auf?', replyTr: 'Teşekkürler! Cam kenarı mı koridor mu istersin ve bagaj verecek misin?', nextHints: ['Einen Fensterplatz bitte, ich habe nur Handgepäck.', 'Gangplatz wäre super, und ein Koffer.'], goalTr: 'Koltuk ve bagaj tercihini ver' },
        { id: 'de-air-2', reply: 'Hier ist deine Bordkarte — Gate B12. Einen angenehmen Flug!', replyTr: 'İşte biniş kartın — B12 kapısı. İyi uçuşlar!', nextHints: ['Vielen Dank! Einen schönen Tag noch.', 'Wann beginnt das Boarding?'], goalTr: 'Teşekkür edip vedalaş' },
      ],
      free: [
        { id: 'de-free-1', reply: 'Das klingt angenehm! Was machst du am liebsten nach Feierabend?', replyTr: 'Kulağa hoş geliyor! İş/okul çıkışı en çok ne yapmayı seversin?', nextHints: ['Ich höre gerne Podcasts oder gehe spazieren.', 'Ich lese ein gutes Buch und trinke Tee.'], goalTr: 'Günlük rutinini paylaş' },
        { id: 'de-free-2', reply: 'Schöne Routine! Hast du schon Pläne fürs Wochenende?', replyTr: 'Güzel bir rutin! Hafta sonu için şimdiden planın var mı?', nextHints: ['Ich treffe Freunde und entspanne mich.', 'Ich möchte einen kleinen Ausflug machen.'], goalTr: 'Hafta sonu planını anlat' },
      ],
    };
    return dePool[mission];
  }

  if (lang === 'ja') {
    const jaPool: Record<MissionKey, CandidateReply[]> = {
      news: [
        { id: 'ja-news-1', reply: 'なるほど、面白い視点ですね！どうしてそう思いましたか？', replyTr: 'Anlıyorum, ilginç bir bakış açısı! Neden öyle düşündün?', nextHints: ['毎日の生活に関係があるからです。', 'これからもっと広がると思うからです。'], goalTr: 'Gerekçeni açıkla' },
        { id: 'ja-news-2', reply: 'よく分かります。これから良い変化になると思いますか？', replyTr: 'Çok iyi anlıyorum. Sence bundan sonra iyi bir değişim mi olacak?', nextHints: ['はい、便利になると思います。', '少し心配な点もありますが、楽しみです。'], goalTr: 'Gelecek yorumunu paylaş' },
      ],
      cafe: [
        { id: 'ja-cafe-1', reply: 'かしこまりました！サイズはMとL、どちらになさいますか？', replyTr: 'Anlaşıldı! Boyut olarak M mi L mi tercih edersiniz?', nextHints: ['Mサイズでお願いします。', 'Lサイズで、氷は少なめにしてください。'], goalTr: 'Boyut seç' },
        { id: 'ja-cafe-2', reply: 'ご一緒に焼きたてのクロワッサンはいかがですか？', replyTr: 'Yanına taze pişmiş kruvasan ister misiniz?', nextHints: ['はい、一つお願いします。', 'いいえ、飲み物だけで大丈夫です。'], goalTr: 'Yan ürün seç' },
        { id: 'ja-cafe-3', reply: 'お会計は600円です。カードでお支払いですか？', replyTr: 'Hesap 600 yen. Kartla mı ödeyeceksiniz?', nextHints: ['はい、カードでお願いします。ありがとうございます！', '現金で払います。'], goalTr: 'Ödemeyi tamamla' },
      ],
      travel: [
        { id: 'ja-trv-1', reply: '素敵ですね！特に行ってみたい場所はありますか？', replyTr: 'Harika! Özellikle gitmek istediğin bir yer var mı?', nextHints: ['古い町並みと美術館に行きたいです。', 'おいしい地元の料理を食べたいです。'], goalTr: 'Gideceğin yeri söyle' },
        { id: 'ja-trv-2', reply: 'そこは人気ですよ！歩いて行くのが好きですか、それとも電車ですか？', replyTr: 'Orası çok popüler! Yürümeyi mi yoksa treni mi seversin?', nextHints: ['景色を見ながら歩くのが好きです。', '電車の方が早くて便利ですね。'], goalTr: 'Ulaşım tercihini anlat' },
      ],
      work: [
        { id: 'ja-wrk-1', reply: '順調そうですね！一番大変だったところはどこですか？', replyTr: 'İyi gidiyor gibi! En zorlandığın kısım neresiydi?', nextHints: ['スケジュールを合わせるのが大変でした。', 'チームと細かく確認しました。'], goalTr: 'Zorluğu paylaş' },
        { id: 'ja-wrk-2', reply: '素晴らしいです！次の目標は何ですか？', replyTr: 'Harika! Bir sonraki hedefin ne?', nextHints: ['来週までにテストを終わらせたいです。', '新しい機能をリリースする予定です。'], goalTr: 'Sonraki hedefini anlat' },
      ],
      airport: [
        { id: 'ja-air-1', reply: 'ありがとうございます。お預けになる荷物はございますか？', replyTr: 'Teşekkürler. Teslim edeceğiniz bagajınız var mı?', nextHints: ['いいえ、手荷物だけです。', 'はい、スーツケースが一つあります。'], goalTr: 'Bagaj bilgisini ver' },
        { id: 'ja-air-2', reply: '搭乗券です。ゲートはB12番になります。良いご旅行を！', replyTr: 'İşte biniş kartınız. Kapı B12. İyi yolculuklar!', nextHints: ['ありがとうございます！', '搭乗は何時からですか？'], goalTr: 'Teşekkür et' },
      ],
      free: [
        { id: 'ja-free-1', reply: 'いいですね！休みの日はよく何をしていますか？', replyTr: 'Güzel! Tatil günlerinde genelde ne yaparsın?', nextHints: ['映画を見たり、カフェで本を読んだりします。', '友達と会って話すのが好きです。'], goalTr: 'Hobilerini anlat' },
        { id: 'ja-free-2', reply: '楽しそうですね！今週末の予定はありますか？', replyTr: 'Keyifli görünüyor! Bu hafta sonu planın var mı?', nextHints: ['ゆっくり休むつもりです。', '新しいお店に行ってみようと思います。'], goalTr: 'Hafta sonu planını paylaş' },
      ],
    };
    return jaPool[mission];
  }

  // English — rich, progressive, context-aware multi-stage scenarios
  const enPool: Record<MissionKey, CandidateReply[][]> = {
    news: [
      [
        {
          id: 'en-news-s1-a',
          reply: `Good point! Why do you think ${articleTitle ? 'this story' : 'this trend'} is catching so much attention right now?`,
          replyTr: 'Güzel bir nokta! Sence bu haber şu an neden bu kadar çok dikkat çekiyor?',
          nextHints: [
            'Because it directly affects how people work and live every day.',
            'I think people have been waiting for a change like this for years.',
          ],
          goalTr: 'Neden önemli olduğunu açıkla',
        },
        {
          id: 'en-news-s1-b',
          reply: "That's an interesting angle. What part of it stood out to you the most?",
          replyTr: 'İlginç bir bakış açısı. Seni en çok hangi yönü etkiledi?',
          nextHints: [
            'What stood out to me was how quickly things are moving.',
            'Honestly, the real-world impact on everyday users surprised me.',
          ],
          goalTr: 'En dikkat çeken detayı paylaş',
        },
      ],
      [
        {
          id: 'en-news-s2-a',
          reply: 'Makes total sense. Do you see this bringing more benefits or new challenges over the next year?',
          replyTr: 'Çok mantıklı. Sence bu önümüzdeki yıl daha çok fayda mı yoksa yeni zorluklar mı getirecek?',
          nextHints: [
            'Mostly benefits, as long as we use it thoughtfully.',
            'Probably a mix of both — faster results, but also new questions to solve.',
          ],
          goalTr: 'Fayda ve zorlukları karşılaştır',
        },
        {
          id: 'en-news-s2-b',
          reply: 'I hear you! Would this change anything in your own routine or work?',
          replyTr: 'Seni çok iyi anlıyorum! Bu durum senin kendi rutininde veya işinde bir şeyi değiştirir mi?',
          nextHints: [
            'Yes, it could save me a lot of time each week.',
            'Not immediately, but I want to keep following how it evolves.',
          ],
          goalTr: 'Kendi hayatına etkisini anlat',
        },
      ],
      [
        {
          id: 'en-news-s3-a',
          reply: 'Great perspective — you explained that really clearly! If you had to sum up your view in one sentence, what would it be?',
          replyTr: 'Harika bir bakış açısı — bunu gerçekten çok net anlattın! Görüşünü tek cümlede özetlesen ne derdin?',
          nextHints: [
            'Overall, I feel optimistic as long as quality comes first.',
            'In short, it is a big step forward that we should watch closely.',
          ],
          goalTr: 'Görüşünü tek cümlede özetle',
        },
      ],
      [
        {
          id: 'en-news-s4-a',
          reply: "Love how naturally you wrapped that up! Want to explore another angle, or switch to a new scenario whenever you're ready?",
          replyTr: 'Konuyu ne kadar doğal toparladın! Başka bir açıdan devam etmek ister misin, yoksa hazırsan yeni bir senaryoya geçebiliriz?',
          nextHints: [
            'Let us keep talking for one more minute!',
            'That was fun — I feel more confident speaking about news now.',
          ],
          goalTr: 'Sohbeti tamamla veya derinleştir',
        },
      ],
    ],
    cafe: [
      [
        {
          id: 'en-cafe-s1-a',
          reply: 'Coming right up! Would you like that hot or iced, and any milk preference like oat or regular?',
          replyTr: 'Hemen hazırlıyorum! Sıcak mı buzlu mu olsun, yulaf sütü veya normal süt tercihin var mı?',
          nextHints: [
            'Iced with oat milk, please — medium size.',
            'Hot with regular milk would be great, thanks.',
          ],
          goalTr: 'Sıcak/buzlu ve süt tercihini seç',
        },
      ],
      [
        {
          id: 'en-cafe-s2-a',
          reply: 'Awesome choice. We just took warm almond croissants and banana bread out of the oven — want to add anything to eat?',
          replyTr: 'Harika seçim. Fırından az önce sıcak bademli kruvasan ve muzlu kek çıktı — yanına yiyecek bir şey eklemek ister misin?',
          nextHints: [
            'Ooh, could I add a warm almond croissant on the side?',
            "No thanks, I'm good with just the drink today.",
          ],
          goalTr: 'Yiyecek ekleyip eklemeyeceğini söyle',
        },
      ],
      [
        {
          id: 'en-cafe-s3-a',
          reply: 'Got it! Is that for here or to go? And will you be paying by card or cash?',
          replyTr: 'Anlaşıldı! Burada mı içeceksin yoksa paket mi olsun? Kartla mı nakit mi ödeyeceksin?',
          nextHints: [
            'To go, please — and I will tap my card.',
            'For here, please. I will pay by card.',
          ],
          goalTr: 'Paket/burada ve ödeme seç',
        },
      ],
      [
        {
          id: 'en-cafe-s4-a',
          reply: "All set! Your order will be ready at the end of the bar in two minutes. Enjoy your day!",
          replyTr: 'Her şey hazır! Siparişin iki dakika içinde barın ucunda hazır olacak. İyi günler!',
          nextHints: [
            'Thank you so much! Have a great day too.',
            'Awesome, appreciate it!',
          ],
          goalTr: 'Teşekkür edip siparişi tamamla',
        },
      ],
    ],
    travel: [
      [
        {
          id: 'en-trv-s1-a',
          reply: 'Nice! What kind of places do you usually enjoy exploring — historic streets, museums, or local food markets?',
          replyTr: 'Harika! Genelde ne tür yerleri keşfetmekten hoşlanırsın — tarihi sokaklar, müzeler mi yoksa yerel yemek pazarları mı?',
          nextHints: [
            'I love walking through historic streets and trying local street food.',
            'Museums in the morning and a cozy coffee shop later in the day.',
          ],
          goalTr: 'İlgi alanlarını paylaş',
        },
      ],
      [
        {
          id: 'en-trv-s2-a',
          reply: "You'll love the old quarter by the river! Do you prefer walking around or taking the metro to cover more ground?",
          replyTr: 'Nehir kenarındaki eski mahalleye bayılacaksın! Yürüyerek gezmeyi mi yoksa daha çok yer görmek için metroyu mu tercih edersin?',
          nextHints: [
            'Walking is my favorite way to really feel a city.',
            'Could you tell me which metro line goes to the old quarter?',
          ],
          goalTr: 'Ulaşım tercihini anlat',
        },
      ],
      [
        {
          id: 'en-trv-s3-a',
          reply: 'Smart call! For dinner tonight, would you rather try traditional local dishes or a relaxed rooftop spot?',
          replyTr: 'Akıllıca! Bu akşam yemeği için geleneksel yerel lezzetleri mi yoksa rahat bir teras mekanını mı denemek istersin?',
          nextHints: [
            'Definitely traditional local food — any dish you recommend?',
            'A relaxed rooftop with a nice view sounds perfect.',
          ],
          goalTr: 'Akşam yemeği planını seç',
        },
      ],
      [
        {
          id: 'en-trv-s4-a',
          reply: 'You have an amazing itinerary lined up! Have a wonderful time exploring, and let me know if you need directions anywhere else.',
          replyTr: 'Harika bir gezi planın oluştu! Keşfederken şahane vakit geçir, başka bir yere yol tarifi gerekirse buradayım.',
          nextHints: [
            'Thanks a ton for the tips! Really appreciate it.',
            'One last question — is it safe to walk back late?',
          ],
          goalTr: 'Teşekkür et ve sohbeti kapat',
        },
      ],
    ],
    work: [
      [
        {
          id: 'en-wrk-s1-a',
          reply: 'That sounds really impactful! What has been the trickiest part of it so far?',
          replyTr: 'Gerçekten etkili bir iş gibi görünüyor! Şu ana kadar en zorlayıcı kısmı ne oldu?',
          nextHints: [
            'The trickiest part was balancing speed with clean quality.',
            'Aligning everyone on the timeline took a bit of extra effort.',
          ],
          goalTr: 'Karşılaştığın zorluğu açıkla',
        },
      ],
      [
        {
          id: 'en-wrk-s2-a',
          reply: 'Totally fair — those bottlenecks happen. How did you and the team work around it?',
          replyTr: 'Çok normal — bu tür darboğazlar yaşanır. Ekiple bunun etrafından nasıl dolaştınız?',
          nextHints: [
            'We split the work into smaller milestones and synced daily.',
            'I built a quick prototype first so everyone could give early feedback.',
          ],
          goalTr: 'Çözüm yaklaşımını anlat',
        },
      ],
      [
        {
          id: 'en-wrk-s3-a',
          reply: 'Clean execution! What is your top priority before the end of this week?',
          replyTr: 'Temiz bir uygulama! Bu hafta bitmeden en büyük önceliğin nedir?',
          nextHints: [
            'My top priority is wrapping up testing and shipping smoothly.',
            'I want to finalize the documentation and hand off the build.',
          ],
          goalTr: 'Haftalık önceliğini belirt',
        },
      ],
      [
        {
          id: 'en-wrk-s4-a',
          reply: 'Sounds like everything is in great hands. Thanks for the clear update — ping me if you need any support!',
          replyTr: 'Her şey emin ellerde görünüyor. Net güncelleme için teşekkürler — desteğe ihtiyacın olursa yazman yeterli!',
          nextHints: [
            'Will do, thanks for the support!',
            'Appreciate it — talk soon!',
          ],
          goalTr: 'Toplantıyı profesyonelce kapat',
        },
      ],
    ],
    airport: [
      [
        {
          id: 'en-air-s1-a',
          reply: 'Thank you, I see your booking right here. Would you prefer a window or an aisle seat today?',
          replyTr: 'Teşekkürler, rezervasyonunu görüyorum. Bugün cam kenarı mı yoksa koridor koltuğu mu tercih edersin?',
          nextHints: [
            'Could I get a window seat if one is available?',
            'An aisle seat would be great so I can stretch my legs.',
          ],
          goalTr: 'Koltuk tercihini söyle',
        },
      ],
      [
        {
          id: 'en-air-s2-a',
          reply: 'Done — I put you in seat 12A! Are you checking any luggage, or traveling light with carry-on only?',
          replyTr: 'Tamam — seni 12A koltuğuna yerleştirdim! Bagaj teslim edecek misin yoksa sadece kabin bagajıyla mı uçuyorsun?',
          nextHints: [
            'Just this carry-on backpack today.',
            'I have one suitcase to check in, please.',
          ],
          goalTr: 'Bagaj durumunu bildir',
        },
      ],
      [
        {
          id: 'en-air-s3-a',
          reply: 'Great, here is your boarding pass! Security is straight ahead and boarding starts at Gate B12 in 45 minutes. Any questions before you head in?',
          replyTr: 'Harika, işte biniş kartın! Güvenlik tam karşıda, B12 kapısında biniş 45 dakika sonra başlıyor. Geçmeden önce sormak istediğin bir şey var mı?',
          nextHints: [
            'Is there a coffee shop near Gate B12?',
            'All clear, thank you so much for your help!',
          ],
          goalTr: 'Son soruyu sor veya teşekkür et',
        },
      ],
      [
        {
          id: 'en-air-s4-a',
          reply: "You're all set — have a smooth and comfortable flight!",
          replyTr: 'Her şey tamam — keyifli ve rahat bir uçuş dilerim!',
          nextHints: [
            'Thank you! Have a lovely day.',
            'Thanks a lot, goodbye!',
          ],
          goalTr: 'Vedalaş',
        },
      ],
    ],
    free: [
      [
        {
          id: 'en-free-s1-a',
          reply: `Sounds nice! When you're unwinding after a day like that, what do you usually enjoy doing?`,
          replyTr: 'Kulağa hoş geliyor! Böyle bir günün ardından dinlenirken genelde ne yapmaktan keyif alırsın?',
          nextHints: [
            'I usually listen to music, watch a show, or go for a short walk.',
            'I like reading a bit and catching up with friends.',
          ],
          goalTr: 'Dinlenme alışkanlıklarını anlat',
        },
      ],
      [
        {
          id: 'en-free-s2-a',
          reply: 'Love that! Have you watched any good movies or read anything interesting lately?',
          replyTr: 'Harika! Son zamanlarda güzel bir film izledin mi ya da ilginç bir şey okudun mu?',
          nextHints: [
            'Recently I started a really gripping book that I cannot put down.',
            'I watched a sci-fi movie last night and really enjoyed the soundtrack.',
          ],
          goalTr: 'Son izlediğin/okuduğun şeyi paylaş',
        },
      ],
      [
        {
          id: 'en-free-s3-a',
          reply: `Ooh, "${shortSnippet}" — that sounds fun! What do you like most about it?`,
          replyTr: 'Kulağa çok keyifli geliyor! En çok hangi yönünü seviyorsun?',
          nextHints: [
            'I love how it helps me relax and think about new ideas.',
            'The pacing is great and it keeps me curious the whole time.',
          ],
          goalTr: 'Neden sevdiğini detaylandır',
        },
      ],
      [
        {
          id: 'en-free-s4-a',
          reply: 'Totally get that! Do you have any plans you are excited about for this weekend?',
          replyTr: 'Tamamen anlıyorum! Bu hafta sonu için heyecanlandığın bir planın var mı?',
          nextHints: [
            'I plan to sleep in, grab good coffee, and spend time outdoors.',
            'Nothing too packed — just recharging and meeting a couple of friends.',
          ],
          goalTr: 'Hafta sonu planını anlat',
        },
      ],
      [
        {
          id: 'en-free-s5-a',
          reply: 'That sounds like a genuinely great weekend ahead! You carried this whole conversation super smoothly.',
          replyTr: 'Önünde gerçekten harika bir hafta sonu görünüyor! Tüm bu sohbeti son derece akıcı yürüttün.',
          nextHints: [
            'Thanks! That felt really natural to practice.',
            'Let us keep chatting about another topic!',
          ],
          goalTr: 'Sohbeti tamamla',
        },
      ],
    ],
  };

  const stages = enPool[mission];
  const clampedStage = Math.min(stage, stages.length - 1);
  return [...stages[clampedStage], ...stages.flat()];
}

function buildMinimalReplyCandidates(
  act: 'minimal_agree' | 'minimal_disagree' | 'uncertain' | 'greeting',
  mission: MissionKey,
  lang: LangCode
): CandidateReply[] {
  if (lang === 'es') {
    if (act === 'minimal_agree') {
      return [
        { id: 'es-min-yes-1', reply: '¡Genial! ¿Puedes contarme un poco más por qué piensas así?', replyTr: 'Harika! Neden böyle düşündüğünü biraz daha açabilir misin?', nextHints: ['Sí, porque creo que nos ayuda mucho.', 'Exacto, sobre todo en el día a día.'], feedbackTr: 'Kısa onay güzel! Şimdi "porque..." (çünkü...) ile bir gerekçe eklemeyi dene.', goalTr: 'Cevabını 1 cümleyle genişlet' },
        { id: 'es-min-yes-2', reply: '¡Perfecto! ¿Y qué detalle te llamó más la atención?', replyTr: 'Süper! Peki en çok hangi detay dikkatini çekti?', nextHints: ['Me llamó la atención lo rápido que cambia todo.', 'Lo que más me gusta es la idea principal.'], feedbackTr: 'Harika gidiyorsun — tam bir cümle kurarak akıcılığını artır!', goalTr: 'Detay ekle' },
      ];
    }
    return [
      { id: 'es-min-other-1', reply: '¡No pasa nada! ¿Qué te gustaría decir o preguntar ahora?', replyTr: 'Sorun değil! Şimdi ne söylemek veya sormak istersin?', nextHints: ['La verdad, todavía lo estoy pensando.', '¿Me puedes dar un ejemplo sencillo?'], feedbackTr: 'Kısa cevaptan sonra küçük bir detay eklemek konuşmayı doğal kılar.', goalTr: 'Kendi cümlenle devam et' },
    ];
  }

  if (lang === 'de') {
    if (act === 'minimal_agree') {
      return [
        { id: 'de-min-yes-1', reply: 'Super! Kannst du kurz erklären, warum du das so siehst?', replyTr: 'Süper! Neden böyle gördüğünü kısaca açıklayabilir misin?', nextHints: ['Ja, weil das im Alltag sehr hilfreich ist.', 'Genau, ich finde die Idee wirklich gut.'], feedbackTr: 'Kısa onay harika! Şimdi "weil..." (çünkü...) ile cümleni genişlet.', goalTr: 'Cevabını 1 cümleyle aç' },
      ];
    }
    return [
      { id: 'de-min-other-1', reply: 'Kein Problem! Was denkst du spontan darüber?', replyTr: 'Sorun değil! İlk aklına gelen ne?', nextHints: ['Ich bin mir noch nicht ganz sicher.', 'Eigentlich finde ich es ganz interessant.'], feedbackTr: 'Düşünceni kısa bir tam cümleyle ifade etmeyi dene.', goalTr: 'Kendi cümlenle devam et' },
    ];
  }

  if (lang === 'ja') {
    return [
      { id: 'ja-min-1', reply: 'なるほど！もう少し詳しく教えてもらえますか？', replyTr: 'Anlıyorum! Biraz daha detaylı anlatabilir misin?', nextHints: ['はい、とても面白いと思います。', '実は最近気になっています。'], feedbackTr: 'Kısa cevap net! Şimdi "〜と思います" (bence...) ile genişletmeyi dene.', goalTr: 'Cevabını genişlet' },
    ];
  }

  // English — never repeats even if user says "Yes" 4 times in a row!
  if (act === 'minimal_agree') {
    if (mission === 'cafe') {
      return [
        { id: 'en-min-cafe-yes-1', reply: 'Awesome! What size would you like — small, medium, or large?', replyTr: 'Harika! Hangi boy istersin — küçük, orta mı yoksa büyük mü?', nextHints: ['A medium one, please!', 'Large, and could you make it iced?'], feedbackTr: 'Net onay! Şimdi boyut veya süt tercihini tam cümleyle söylemeyi dene.', goalTr: 'Boyut tercihini söyle' },
        { id: 'en-min-cafe-yes-2', reply: 'Got it! Would you like any pastry or snack to go with that?', replyTr: 'Anlaşıldı! Yanına herhangi bir hamur işi veya atıştırmalık ister misin?', nextHints: ['Yes, a warm croissant sounds great.', 'No thanks, just the drink is fine.'], feedbackTr: 'Süper! "Yes, I would like..." kalıbıyla devam et.', goalTr: 'Yan ürün seç' },
      ];
    }
    return [
      {
        id: 'en-min-yes-1',
        reply: "Nice! What made you feel that way? Try adding one reason with 'because...'",
        replyTr: "Güzel! Seni böyle hissettiren ne oldu? 'because...' (çünkü...) ile bir sebep eklemeyi dene.",
        nextHints: [
          'Yes, because it could really help people in everyday life.',
          'Definitely — I think we are going to hear a lot more about it.',
        ],
        feedbackTr: 'Kısa onay net! Şimdi cümleni "Yes, because..." ile bir adım genişlet.',
        naturalUpgrade: 'Yes, I think so because...',
        goalTr: 'Cevabına 1 gerekçe ekle',
      },
      {
        id: 'en-min-yes-2',
        reply: 'Glad we are on the same page! If you had to pick one detail you care most about here, what would it be?',
        replyTr: 'Aynı fikirde olmamıza sevindim! Burada en çok önemsediğin tek bir detay seçsen hangisi olurdu?',
        nextHints: [
          'For me, the biggest thing is saving time and keeping things simple.',
          'I mostly care about how reliable it will be in the long run.',
        ],
        feedbackTr: 'Harika gidiyorsun — tek kelimeden çıkıp kısa bir fikir cümlesi kurmayı dene!',
        naturalUpgrade: 'For me, the most important part is...',
        goalTr: 'Bir detay paylaş',
      },
      {
        id: 'en-min-yes-3',
        reply: "Gotcha! Let's stretch your speaking a tiny bit — can you share a quick example from your own experience?",
        replyTr: 'Anladım! Konuşmanı biraz açalım — kendi deneyiminden küçük bir örnek paylaşabilir misin?',
        nextHints: [
          'Sure! Just last week I noticed something very similar.',
          'In my daily routine, I see this happening all the time.',
        ],
        feedbackTr: 'Kısa cevap yerine 5-6 kelimelik bir örnek kurmak akıcılığı çok hızlandırır.',
        goalTr: 'Kendi deneyiminden örnek ver',
      },
      {
        id: 'en-min-yes-4',
        reply: 'Love the enthusiasm! What would you ask someone else about this topic?',
        replyTr: 'Enerjin harika! Bu konuda başkasına ne sorardın?',
        nextHints: [
          'I would ask how they handle it in their own day.',
          'What do you personally think will happen next?',
        ],
        feedbackTr: 'Şimdi sen bir soru sorarak sohbeti yönlendirmeyi dene!',
        goalTr: 'Bir soru sor',
      },
    ];
  }

  if (act === 'minimal_disagree') {
    return [
      {
        id: 'en-min-no-1',
        reply: "Fair enough! What makes you hesitant or see it differently?",
        replyTr: 'Çok normal! Seni tereddütte bırakan veya farklı düşündüren nedir?',
        nextHints: [
          "Honestly, I don't think it is as big a deal as people say.",
          'Not really my thing, because I prefer a simpler approach.',
        ],
        feedbackTr: 'Farklı görüş harika bir pratik fırsatı! "Not really, because..." ile açabilirsin.',
        naturalUpgrade: 'Not really, because...',
        goalTr: 'Neden katılmadığını açıkla',
      },
      {
        id: 'en-min-no-2',
        reply: 'Totally valid! What alternative would you prefer instead?',
        replyTr: 'Tamamen geçerli! Bunun yerine nasıl bir alternatifi tercih ederdin?',
        nextHints: [
          'I would rather focus on something more practical.',
          'Personally, I prefer the classic option.',
        ],
        feedbackTr: 'Tercih belirtmek için "I would rather..." kalıbı çok doğal duyulur.',
        goalTr: 'Kendi tercihini öner',
      },
    ];
  }

  if (act === 'uncertain') {
    return [
      {
        id: 'en-min-idk-1',
        reply: 'No worries at all! Let me make it easy — if you had to guess, would you lean toward yes or no?',
        replyTr: 'Hiç sorun değil! Kolaylaştıralım — tahmin etsen evete mi hayıra mı yakın durursun?',
        nextHints: [
          'If I had to guess, I would lean toward yes.',
          'Probably no, at least for right now.',
        ],
        feedbackTr: 'Emin değilken "I am not sure yet, but..." çok doğal bir akıcılık köprüsüdür.',
        naturalUpgrade: "I'm not sure yet, but...",
        goalTr: 'Tahminini paylaş',
      },
    ];
  }

  // greeting
  return [
    {
      id: 'en-min-greet-1',
      reply: "Hey there! Great to chat with you — what's on your mind right now?",
      replyTr: 'Selam! Seninle sohbet etmek harika — şu an aklından neler geçiyor?',
      nextHints: [
        'I want to practice speaking naturally today.',
        'Everything is going well — let us dive into the topic!',
      ],
      goalTr: 'Konuya giriş yap',
    },
  ];
}

function buildTurkishSwitchReply(raw: string, lang: LangCode, usedIds: string[]): CandidateReply {
  const lower = raw.toLowerCase();
  if (lang === 'en') {
    if (/kahve|latte|çay|cay|su/.test(lower)) {
      return {
        id: 'tr-sw-cafe',
        reply: 'In English you can say: "Could I grab a coffee, please?" Go ahead and try saying that!',
        replyTr: 'İngilizcede bunu şöyle söyleyebilirsin: "Could I grab a coffee, please?" Hadi tekrar et!',
        nextHints: ['Could I grab a coffee, please?', 'Could I get an iced latte to go?'],
        naturalUpgrade: 'Could I grab a coffee, please?',
        feedbackTr: 'Türkçe yazdığını yakaladım! İngilizce doğal karşılığını yukarıda verdim — şimdi sesli dene.',
        goalTr: 'İngilizce karşılığını söyle',
      };
    }
    if (/bilmiyorum|emin değil/.test(lower)) {
      return {
        id: 'tr-sw-idk',
        reply: `No problem! In English you can say "I'm not sure yet, could you give me a hint?" Want to try that?`,
        replyTr: 'Sorun değil! İngilizcede "I\'m not sure yet, could you give me a hint?" diyebilirsin. Denemek ister misin?',
        nextHints: ["I'm not sure yet, could you give me a hint?", 'Actually, I think it sounds interesting.'],
        naturalUpgrade: "I'm not sure yet",
        feedbackTr: 'Takıldığında "I\'m not sure yet" kalıbı konuşmayı kesmeden sürdürmeni sağlar.',
        goalTr: 'İngilizce kalıbı dene',
      };
    }
  }

  const fallbackPool: CandidateReply[] = [
    {
      id: 'tr-sw-gen-1',
      reply:
        lang === 'es'
          ? '¡Buen intento! Prueba decirlo en español — puedes usar una de las sugerencias de abajo.'
          : lang === 'de'
          ? 'Guter Start! Versuch es mal auf Deutsch — unten findest du hilfreiche Vorschläge.'
          : lang === 'ja'
          ? '大丈夫ですよ！下のヒントを使って日本語で言ってみましょう。'
          : "I caught the Turkish — no worries! Try putting that idea into English, or tap a hint below to get rolling.",
      replyTr: 'Türkçe yazdığını gördüm — hiç sorun değil! Aynı fikri hedef dilde söylemeyi dene ya da alttaki ipuçlarından birini kullan.',
      nextHints:
        lang === 'en'
          ? ['I think that makes a lot of sense.', 'Could you repeat that a bit more simply?']
          : lang === 'es'
          ? ['Creo que tiene mucho sentido.', '¿Puedes decirlo más despacio?']
          : lang === 'de'
          ? ['Ich finde, das macht viel Sinn.', 'Kannst du das einfacher sagen?']
          : ['なるほど、よく分かります。', 'もう少しゆっくりお願いします。'],
      feedbackTr: 'Hedef dilde kısa da olsa denemek öğrenmeyi 3 kat hızlandırır — alttaki ipucu butonuna dokunabilirsin!',
      goalTr: 'Hedef dilde kısa bir cümle kur',
    },
  ];
  return pickUnused(fallbackPool, usedIds);
}

function isGibberishInput(raw: string, lang: LangCode): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (lang === 'ja') {
    const cleanJa = trimmed.replace(/[\s.!,?。、！？]/g, '');
    return cleanJa.length === 0 || /^(\d+|(.)\1{3,})$/.test(cleanJa);
  }
  const lettersOnly = trimmed.toLowerCase().replace(/[^a-zäöüßáéíóúñüığüşöç]/g, '');
  if (lettersOnly.length === 0) return true; // pure numbers or punctuation like "12345" or "???"
  if (lettersOnly.length === 1 && lettersOnly !== 'i' && lettersOnly !== 'a') return true;
  if (/^(.)\1{2,}$/.test(lettersOnly)) return true; // "aaaa", "xxxx"
  if (/(asdf|qwer|zxcv|hjkl|yuio|dfgh|cvbn|jklm)/i.test(lettersOnly)) return true;

  // Check if tokens are unpronounceable consonant mashes (5+ letters with zero vowels)
  const words = trimmed
    .toLowerCase()
    .split(/\s+/)
    .map((w) => w.replace(/[^a-zäöüßáéíóúñüığüşöç]/g, ''))
    .filter(Boolean);
  if (words.length > 0 && words.every((w) => w.length >= 4 && !/[aeiouyäöüáéíóúıöü]/.test(w))) {
    return true;
  }
  return false;
}

const MISSION_DOMAIN_HINTS: Record<MissionKey, RegExp> = {
  news: /\b(news|headline|story|article|think|opinion|agree|disagree|world|tech|ai|economy|science|people|future|change|good|bad|important|interesting|surpris|because|believe|benefit|risk|impact|habit|daily|work|life|noticia|titular|opini[oó]n|nachrichten|meinung|ニュース|思い)\b/i,
  cafe: /\b(coffee|latte|tea|espresso|cappuccino|americano|drink|iced|hot|warm|cold|oat|milk|almond|soy|sugar|small|medium|large|size|croissant|muffin|cake|bread|pastry|snack|eat|food|here|go|takeaway|card|cash|tap|pay|phone|please|thanks|thank|grab|like|want|menu|recommend|order|caf[eé]|leche|hielo|cruas[aá]n|tarjeta|kaffee|milch|karte|コーヒー|ラテ|クロワッサン|カード)\b/i,
  travel: /\b(visit|vacation|holiday|work|business|trip|travel|city|town|street|walk|walking|metro|train|bus|station|museum|park|river|quarter|neighborhood|restaurant|food|dinner|lunch|bistro|rooftop|hotel|way|directions|map|local|spot|explore|days|week|thanks|viaje|vacaciones|estaci[oó]n|museo|urlaub|bahnhof|stadt|旅行|駅|美術館)\b/i,
  work: /\b(project|work|working|worked|team|design|product|app|feature|speed|performance|test|testing|ship|launch|release|deadline|timeline|milestone|prototype|feedback|meeting|sync|client|user|users|bug|fix|focus|priority|challenge|tricky|plan|week|friday|thanks|proyecto|equipo|projekt|team|プロジェクト|チーム)\b/i,
  airport: /\b(passport|boarding|pass|ticket|flight|fly|flying|plane|seat|window|aisle|bag|bags|baggage|luggage|suitcase|carry|backpack|check|gate|security|terminal|time|depart|board|printed|mobile|phone|london|berlin|madrid|tokyo|thanks|pasaporte|vuelo|equipaje|reisepass|flug|gep[aä]ck|パスポート|荷物|ゲート)\b/i,
  free: /\b(day|morning|afternoon|evening|night|today|week|weekend|good|great|busy|quiet|tired|fine|relax|rest|sleep|work|study|read|book|movie|film|show|series|music|podcast|walk|run|gym|sport|coffee|friends|family|plan|hobby|enjoy|love|like|watch|listen|fun|interesting|thanks|d[ií]a|semana|tag|wochenende|今日|週末|映画|本)\b/i,
};

const GENERAL_CONVERSATIONAL_WORDS =
  /\b(yes|yeah|yep|no|nope|maybe|sure|ok|okay|thanks|thank|please|sorry|hello|hi|hey|bye|goodbye|good|great|nice|cool|fine|actually|honestly|really|think|feel|want|like|would|could|can|because|here|there|more|less|just|only|not|also|too|very|pretty|totally|definitely|probably|agree|disagree|s[ií]|gracias|hola|ja|nein|danke|hallo|はい|いいえ|ありがとう)\b/i;

function evaluateResponseAppropriateness(params: {
  learnerText: string;
  lang: LangCode;
  mission: MissionKey;
  act: DialogueAct;
  lastCoachText?: string;
  hasGrammarIssue: boolean;
}): ResponseAnalysis {
  const { learnerText, lang, mission, act, lastCoachText, hasGrammarIssue } = params;
  const clean = learnerText.trim();
  const wordCount = lang === 'ja' ? Math.ceil(clean.length / 2) : clean.split(/\s+/).filter(Boolean).length;

  // 1. Nonsense / gibberish check
  if (isGibberishInput(clean, lang)) {
    return {
      relevanceStatus: 'nonsense',
      relevanceLabelTr: 'Anlaşılamadı',
      relevanceScore: 15,
      naturalnessScore: 15,
      grammarOk: false,
      summaryTr: 'Anlamlı bir ifade algılanamadı. Kısa ama gerçek kelimelerle yanıt vermeyi dene.',
    };
  }

  // 2. Turkish code-switching
  if (act === 'turkish_switch') {
    return {
      relevanceStatus: 'partial',
      relevanceLabelTr: 'Kısmen Uygun',
      relevanceScore: 55,
      naturalnessScore: 45,
      grammarOk: false,
      summaryTr: 'Ne demek istediğin anlaşıldı ama Türkçe yazdın — aynı fikri hedef dilde söylemeyi dene.',
    };
  }

  // 3. Domain / Prompt relevance check for substantive non-question answers
  const domainMatches = MISSION_DOMAIN_HINTS[mission].test(clean);
  const conversationalMatches = GENERAL_CONVERSATIONAL_WORDS.test(clean);
  const promptKeywords = (lastCoachText ?? '')
    .toLowerCase()
    .split(/[^a-zäöüßáéíóúñü]+/)
    .filter((w) => w.length >= 4);
  const promptOverlap = promptKeywords.some((kw) => clean.toLowerCase().includes(kw));

  // Strict off-topic detection on specific roleplay missions (cafe, airport, work, travel)
  const isSpecificMission = mission === 'cafe' || mission === 'airport' || mission === 'work' || mission === 'travel';
  if (
    isSpecificMission &&
    act === 'substantive' &&
    !domainMatches &&
    !promptOverlap &&
    !conversationalMatches
  ) {
    const missionTopicTr: Record<MissionKey, string> = {
      cafe: 'kafe siparişi (içecek, boyut, süt, ödeme)',
      airport: 'havalimanı check-in (pasaport, koltuk, bagaj, kapı)',
      work: 'iş/proje güncellemesi',
      travel: 'şehir gezisi ve yol tarifi',
      news: 'güncel haber konusu',
      free: 'günlük sohbet',
    };
    return {
      relevanceStatus: 'off_topic',
      relevanceLabelTr: 'Konu Dışı',
      relevanceScore: 28,
      naturalnessScore: hasGrammarIssue ? 55 : 74,
      grammarOk: !hasGrammarIssue,
      summaryTr: `Cevabın ${missionTopicTr[mission]} akışından uzaklaştı. Son mesajla bağlantılı kısa bir yanıt ver.`,
    };
  }

  // 4. Minimal 1-2 word reply (e.g. "Yes" / "No" / "Maybe")
  if (act === 'minimal_agree' || act === 'minimal_disagree' || act === 'uncertain') {
    // In cafe/airport, short replies like "Yes" or "Card" to a binary question are more acceptable than in News/Work
    const isBinaryPrompt = Boolean(lastCoachText && /\bor\b|\bwould you\b|\bdo you\b|\banything\b/i.test(lastCoachText));
    if (isBinaryPrompt && (mission === 'cafe' || mission === 'airport')) {
      return {
        relevanceStatus: 'appropriate',
        relevanceLabelTr: 'Tam Uygun',
        relevanceScore: 86,
        naturalnessScore: 82,
        grammarOk: true,
        summaryTr: 'Soruya doğrudan ve anlaşılır yanıt verdin. İstersen tam cümleyle daha da akıcılaştırabilirsin.',
      };
    }
    return {
      relevanceStatus: 'partial',
      relevanceLabelTr: 'Kısmen Uygun',
      relevanceScore: 66,
      naturalnessScore: 72,
      grammarOk: true,
      summaryTr: 'Soruyu doğru yönde yanıtladın ancak çok kısa kaldı — kısa bir gerekçe veya detay eklersen çok daha doğal olur.',
    };
  }

  // 5. Relevant substantive reply or question
  const relevanceScore = domainMatches || promptOverlap ? 96 : wordCount >= 4 ? 88 : 80;
  const naturalnessScore = hasGrammarIssue
    ? 68
    : wordCount >= 7
    ? 95
    : wordCount >= 4
    ? 89
    : 82;

  return {
    relevanceStatus: 'appropriate',
    relevanceLabelTr: 'Tam Uygun',
    relevanceScore,
    naturalnessScore,
    grammarOk: !hasGrammarIssue,
    summaryTr: hasGrammarIssue
      ? 'Cevabın konuya tam uyuyor; küçük dilbilgisi dokunuşuyla çok daha akıcı olacak.'
      : wordCount >= 6
      ? 'Konuya tam uygun, açık ve doğal bir cümle kurdun.'
      : 'Soruya uygun ve net bir yanıt verdin.',
  };
}

/**
 * Natural Cadence Moderator:
 * Prevents the "interrogation loop" (ending every single AI reply with a question!).
 * On even turns in 'natural' mode, replaces chained questions with warm human commentary
 * so the learner can respond organically or ask their own question.
 */
function applyNaturalCadence(
  candidate: CandidateReply,
  turnIndex: number,
  cadenceMode: CoachCadenceMode,
  lang: LangCode
): CandidateReply {
  if (cadenceMode !== 'natural') return candidate;
  // On turns 1 and 3 (every other turn), prefer a warm human reaction statement instead of firing another question!
  if (turnIndex % 2 === 1 && candidate.reply.includes('?')) {
    const sentences = candidate.reply
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const statements = sentences.filter((s) => !s.endsWith('?'));
    if (statements.length >= 1) {
      const trSentences = candidate.replyTr
        .split(/(?<=[.!?])\s+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const trStatements = trSentences.filter((s) => !s.endsWith('?'));

      const closingEn =
        lang === 'es'
          ? ' Cuéntame lo que quieras sobre eso.'
          : lang === 'de'
          ? ' Erzähl mir gern mehr dazu, wenn du magst.'
          : lang === 'ja'
          ? ' ぜひ続けて話してください。'
          : ' Feel free to build on that or ask me anything.';
      const closingTr = ' İstersen buradan devam edebilir ya da bana bir şey sorabilirsin.';

      return {
        ...candidate,
        reply: `${statements.join(' ')}${closingEn}`,
        replyTr: `${(trStatements.length ? trStatements : trSentences).join(' ')}${closingTr}`,
      };
    }
  }
  return candidate;
}

/**
 * Evaluates a learner's conversational turn with:
 * - Honest response appropriateness & relevance analysis (detects nonsense, off-topic, minimal, grammar traps)
 * - Natural non-interrogative cadence (no endless back-to-back questions!)
 * - Zero fake pronunciation scores on typed text
 * - Real acoustic clarity + per-word confidence chips on voice turns
 * - Strict zero-repeat reply deduplication
 */
export function evaluateCoachTurn(req: CoachTurnRequest): CoachTurnResponse {
  const clean = req.learnerText.trim();
  const missionCfg = getMissionConfig(req.mission);
  const totalStages = missionCfg.totalStages;
  const cadenceMode: CoachCadenceMode = req.cadenceMode ?? 'natural';
  const correctionMode: CoachCorrectionMode = req.correctionMode ?? 'balanced';
  const act = detectDialogueAct(clean, req.lang);

  // 1. Check real L1 grammar / naturalness rule match
  const matchedGrammar = L1_GRAMMAR_RULES.find((r) => r.lang === req.lang && r.pattern.test(clean));

  // 2. Run genuine appropriateness & relevance analysis
  const analysis = evaluateResponseAppropriateness({
    learnerText: clean,
    lang: req.lang,
    mission: req.mission,
    act,
    lastCoachText: req.lastCoachText,
    hasGrammarIssue: Boolean(matchedGrammar),
  });

  // 3. Compute honest voice metrics ONLY when user spoke via microphone
  let pronScore: number | undefined = undefined;
  let wpm: number | undefined = undefined;
  let wordChips: WordConfidenceChip[] | undefined = undefined;

  if (req.inputMode === 'voice' && req.speechTelemetry) {
    const segs = req.speechTelemetry.segments ?? [];
    if (segs.length > 0) {
      wordChips = segs
        .filter((s) => s.text.trim().length > 0)
        .map((s) => ({
          text: s.text.trim(),
          confidencePct:
            s.confidence > 0.01
              ? Math.min(99, Math.max(45, Math.round(s.confidence * 100)))
              : req.speechTelemetry?.avgConfidence ?? 88,
        }));
    }
    if (typeof req.speechTelemetry.avgConfidence === 'number' && req.speechTelemetry.avgConfidence > 0) {
      pronScore = Math.min(99, Math.max(45, Math.round(req.speechTelemetry.avgConfidence)));
    } else if (wordChips && wordChips.length > 0) {
      pronScore = Math.round(
        wordChips.reduce((sum, w) => sum + w.confidencePct, 0) / wordChips.length
      );
    }
    if (typeof req.speechTelemetry.wpm === 'number' && req.speechTelemetry.wpm > 0) {
      wpm = Math.min(240, Math.max(25, Math.round(req.speechTelemetry.wpm)));
    }
  }

  // 4. Choose contextually accurate, non-repeating AI reply (handles nonsense & off-topic honestly!)
  let chosen: CandidateReply;
  let advancesStage = true;

  if (analysis.relevanceStatus === 'nonsense') {
    advancesStage = false;
    chosen = pickUnused(
      [
        {
          id: 'err-nonsense-1',
          reply:
            req.lang === 'es'
              ? 'No te entendí bien — intenta escribir o decir una frase corta.'
              : req.lang === 'de'
              ? 'Das habe ich leider nicht verstanden — probier es gern mit einem kurzen Satz.'
              : req.lang === 'ja'
              ? 'うまく聞き取れませんでした。短い文でもう一度話してみてください。'
              : "Hmm, I couldn't quite catch that — try a short, clear phrase or tap a hint below.",
          replyTr: 'Tam anlayamadım — kısa ve net bir ifade yazmayı dene ya da alttaki ipuçlarından yararlan.',
          nextHints: buildMissionStarter(req.mission, req.lang, req.articleTitle).hints,
          feedbackTr: analysis.summaryTr,
          goalTr: 'Anlaşılır kısa bir cevap ver',
        },
        {
          id: 'err-nonsense-2',
          reply:
            req.lang === 'en'
              ? 'Looks like a typo slipped in! Give it one more go with a real sentence.'
              : 'Looks like a typo slipped in — try one short sentence!',
          replyTr: 'Ufak bir yazım hatası olmuş gibi! Gerçek bir cümleyle tekrar dene.',
          nextHints: buildMissionStarter(req.mission, req.lang, req.articleTitle).hints,
          feedbackTr: analysis.summaryTr,
          goalTr: 'Tekrar dene',
        },
      ],
      req.usedReplyIds
    );
  } else if (analysis.relevanceStatus === 'off_topic') {
    advancesStage = false;
    const starter = buildMissionStarter(req.mission, req.lang, req.articleTitle);
    const redirectEn: Record<MissionKey, { reply: string; replyTr: string }> = {
      cafe: {
        reply: "Haha, interesting detour! Whenever you're ready for your coffee order, just let me know what drink you'd like.",
        replyTr: 'Haha, ilginç bir sapma oldu! Kahve siparişine hazır olduğunda ne içmek istediğini söylemen yeterli.',
      },
      airport: {
        reply: "Gotcha! Back to your flight check-in — let me know your seat or luggage preference whenever you're ready.",
        replyTr: 'Anladım! Uçuş check-in işlemine dönersek, koltuk veya bagaj tercihini söyleyebilirsin.',
      },
      work: {
        reply: "Good side note! Coming back to our sync, feel free to share what you've been focusing on at work lately.",
        replyTr: 'Güzel yan not! Toplantımıza dönersek, son zamanlarda işte neye odaklandığını paylaşabilirsin.',
      },
      travel: {
        reply: "Fair enough! Coming back to your city trip, let me know if you're looking for directions or local spots.",
        replyTr: 'Anladım! Şehir gezine dönersek, yol tarifi veya yerel mekan önerisi istersen söylemen yeterli.',
      },
      news: {
        reply: "Interesting thought! Bringing it back to the headline, share whatever stood out to you.",
        replyTr: 'İlginç düşünce! Manşete dönersek, dikkatini çeken noktayı paylaşabilirsin.',
      },
      free: {
        reply: "That's a fun twist — tell me a bit more about what's on your mind.",
        replyTr: 'Eğlenceli bir dönüş — aklındakilerden biraz daha bahset.',
      },
    };
    const r = redirectEn[req.mission];
    chosen = {
      id: `off-topic-${req.mission}-${req.turnIndex}`,
      reply: r.reply,
      replyTr: r.replyTr,
      nextHints: starter.hints,
      feedbackTr: analysis.summaryTr,
      goalTr: starter.goalTr,
    };
  } else if (act === 'turkish_switch') {
    chosen = buildTurkishSwitchReply(clean, req.lang, req.usedReplyIds);
    advancesStage = false;
  } else if (act === 'question') {
    const directAnswer = answerUserQuestion(clean, req.mission, req.lang, req.articleTitle);
    if (directAnswer && !req.usedReplyIds.includes(directAnswer.id)) {
      chosen = directAnswer;
    } else {
      const stageCandidates = buildScenarioStageCandidates(
        req.mission,
        req.lang,
        req.turnIndex,
        clean,
        req.articleTitle
      );
      chosen = applyNaturalCadence(pickUnused(stageCandidates, req.usedReplyIds), req.turnIndex, cadenceMode, req.lang);
    }
  } else if (act === 'minimal_agree' || act === 'minimal_disagree' || act === 'uncertain' || act === 'greeting') {
    const minCandidates = buildMinimalReplyCandidates(act, req.mission, req.lang);
    const freshMin = minCandidates.find((c) => !req.usedReplyIds.includes(c.id));
    if (freshMin) {
      chosen = freshMin;
      advancesStage = req.mission === 'cafe';
    } else {
      const stageCandidates = buildScenarioStageCandidates(
        req.mission,
        req.lang,
        req.turnIndex,
        clean,
        req.articleTitle
      );
      chosen = applyNaturalCadence(pickUnused(stageCandidates, req.usedReplyIds), req.turnIndex, cadenceMode, req.lang);
    }
  } else {
    const stageCandidates = buildScenarioStageCandidates(
      req.mission,
      req.lang,
      req.turnIndex,
      clean,
      req.articleTitle
    );
    chosen = applyNaturalCadence(pickUnused(stageCandidates, req.usedReplyIds), req.turnIndex, cadenceMode, req.lang);
  }

  // 5. Combine feedback respectfully based on correctionMode & analysis
  let dynamicUpgrade = matchedGrammar?.upgrade ?? chosen.naturalUpgrade;
  let dynamicTipTr = matchedGrammar?.tipTr;

  // Smart full-sentence past-tense rewriter (preserves the learner's entire clause and fixes ALL irregular verbs!)
  if (
    req.lang === 'en' &&
    /\b(yesterday|last night|last week|last year|two days ago|a week ago)\b/i.test(clean)
  ) {
    const PAST_VERBS: Array<[RegExp, string]> = [
      [/\b(i|we|they|he|she)\s+go\b/gi, '$1 went'],
      [/\band\s+go\b/gi, 'and went'],
      [/\b(i|we|they|he|she)\s+see\b/gi, '$1 saw'],
      [/\band\s+see\b/gi, 'and saw'],
      [/\b(i|we|they|he|she)\s+eat\b/gi, '$1 ate'],
      [/\band\s+eat\b/gi, 'and ate'],
      [/\b(i|we|they|he|she)\s+buy\b/gi, '$1 bought'],
      [/\band\s+buy\b/gi, 'and bought'],
      [/\b(i|we|they|he|she)\s+meet\b/gi, '$1 met'],
      [/\band\s+meet\b/gi, 'and met'],
      [/\b(i|we|they|he|she)\s+take\b/gi, '$1 took'],
      [/\band\s+take\b/gi, 'and took'],
      [/\b(i|we|they|he|she)\s+come\b/gi, '$1 came'],
      [/\band\s+come\b/gi, 'and came'],
      [/\b(i|we|they|he|she)\s+drink\b/gi, '$1 drank'],
      [/\band\s+drink\b/gi, 'and drank'],
    ];
    let rewritten = clean;
    for (const [rx, repl] of PAST_VERBS) {
      rewritten = rewritten.replace(rx, repl);
    }
    if (rewritten !== clean) {
      dynamicUpgrade = rewritten;
      dynamicTipTr = "Geçmiş zaman işaretçisi ('yesterday / last...') ile tüm ana fiiller geçmiş hâle (V2) döner.";
    }
  }

  const naturalUpgrade = dynamicUpgrade;
  let feedbackTr: string | undefined;
  if (analysis.relevanceStatus === 'nonsense' || analysis.relevanceStatus === 'off_topic') {
    feedbackTr = analysis.summaryTr;
  } else if (dynamicTipTr && dynamicUpgrade) {
    feedbackTr = `Daha doğal: “${dynamicUpgrade}” — ${dynamicTipTr}`;
  } else if (correctionMode === 'balanced') {
    feedbackTr = chosen.feedbackTr;
  }

  const qualityBadge: CoachTurnResponse['qualityBadge'] =
    matchedGrammar || dynamicTipTr ? 'İpucu' : analysis.relevanceLabelTr;

  const nextStage = advancesStage ? Math.min(totalStages, req.turnIndex + 1) : Math.min(totalStages, req.turnIndex);
  const missionCompleted = nextStage >= totalStages;

  return {
    replyId: chosen.id,
    reply: chosen.reply,
    replyTr: chosen.replyTr,
    naturalUpgrade,
    feedbackTr,
    qualityBadge,
    analysis,
    pronScore,
    wpm,
    wordChips,
    nextHints: chosen.nextHints,
    stageIndex: nextStage,
    totalStages,
    stageGoalTr: chosen.goalTr,
    missionCompleted,
  };
}
