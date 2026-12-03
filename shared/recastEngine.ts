import type { LangCode, RecastEvent } from './types.js';

interface RecastRule {
  lang: LangCode;
  pattern: RegExp;
  recastPhrase: string;
  replyTemplate: string;
  whyTr: string;
  uptakePromptTr: string;
  chunkText: string;
}

const RECAST_RULES: RecastRule[] = [
  // English natural recasts (never says "wrong"!)
  {
    lang: 'en',
    pattern: /\bi\s+(am\s+)?wanting\b|\bi\s+want\s+one\s+croissant\b/i,
    recastPhrase: 'you want a croissant',
    replyTemplate: 'Got it, you want a croissant too — fresh out of the oven! Anything else?',
    whyTr: "İngilizcede 'want' durum fiilidir; şimdiki zamanda '-ing' almaz. Kafede 'could I grab a croissant' çok daha doğal tınlar.",
    uptakePromptTr: 'Şimdi "could I grab a croissant" kalıbıyla tekrar söylemeyi dene:',
    chunkText: 'could I grab',
  },
  {
    lang: 'en',
    pattern: /\byesterday\s+i\s+go\b|\bi\s+go\s+yesterday\b/i,
    recastPhrase: 'you went there yesterday',
    replyTemplate: 'Oh nice, you went there yesterday! How was the atmosphere?',
    whyTr: "Geçmiş zaman işaretçisi ('yesterday') ile 'go' fiili düzensiz olarak 'went' biçimine döner.",
    uptakePromptTr: 'Şimdi "I went there yesterday" şeklinde akıcı bir cümle kur:',
    chunkText: 'went there yesterday',
  },
  {
    lang: 'en',
    pattern: /\bwhere\s+is\s+go\b|\bwhere\s+platform\b|\bhow\s+go\s+platform\b/i,
    recastPhrase: 'which way to platform four',
    replyTemplate: 'Sure! Which way to platform four? Just head straight past the bakery and turn left.',
    whyTr: "Yol sorarken tek tek kelime çevirmek yerine doğrudan 'which way to + yer' öbeği kullanılır.",
    uptakePromptTr: 'Şimdi "which way to platform four" kalıbını yankıla:',
    chunkText: 'which way to',
  },
  {
    lang: 'en',
    pattern: /\bi\s+am\s+agree\b|\bi\s+agreeing\b/i,
    recastPhrase: 'you totally agree',
    replyTemplate: 'Awesome, glad you totally agree! Should we simplify the header next?',
    whyTr: "İngilizcede 'agree' bir fiildir, önüne 'am' gelmez — 'I agree' veya 'I totally agree' denir.",
    uptakePromptTr: 'Kısa tekrar: "I totally agree with that layout."',
    chunkText: 'totally agree',
  },
  {
    lang: 'en',
    pattern: /\bmore\s+better\b|\bvery\s+busy\s+design\b/i,
    recastPhrase: "can't help feeling it's a bit too busy",
    replyTemplate: "Fair point — you can't help feeling it's a bit too busy. Let's give the cards more breathing room!",
    whyTr: "'Better' zaten karşılaştırmadır ('more' almaz). Eleştiriyi yumuşatmak için 'I can't help feeling it's a bit too busy' kalıbı harikadır.",
    uptakePromptTr: 'Doğal yumuşatma: "I can\'t help feeling it\'s a bit too busy."',
    chunkText: "can't help feeling",
  },
  {
    lang: 'en',
    pattern: /\bdepend\s+of\b|\bdepends\s+from\b/i,
    recastPhrase: 'it hinges on the timeline',
    replyTemplate: 'True, it really hinges on the timeline! Do we have enough buffer before launch?',
    whyTr: "İngilizcede 'depend on' veya B2 düzeyinde daha güçlü etki için 'hinges on' edatı ('on') ile kullanılır.",
    uptakePromptTr: 'B2 kalıbıyla söyle: "It all hinges on the timeline."',
    chunkText: 'hinges on',
  },
  // Spanish recasts
  {
    lang: 'es',
    pattern: /\byo\s+quiero\s+un\s+café\b|\bdame\s+un\s+café\b/i,
    recastPhrase: '¿me pones un café con leche de avena?',
    replyTemplate: '¡Claro! ¿Me pones un café con leche de avena para llevar? Ahora mismo te lo preparo.',
    whyTr: "İspanya'da kafede 'dame' sert kaçabilir; '¿Me pones...?' çok daha sıcak ve yerel bir kalıptır.",
    uptakePromptTr: 'Şimdi yerel tonla dene: "¿Me pones un café para llevar?"',
    chunkText: '¿me pones',
  },
  {
    lang: 'es',
    pattern: /\bsoy\s+de\s+acuerdo\b/i,
    recastPhrase: 'estás totalmente de acuerdo',
    replyTemplate: '¡Genial que estés totalmente de acuerdo! Así avanzamos más rápido.',
    whyTr: "'De acuerdo' her zaman 'estar' fiiliyle kullanılır: 'Estoy totalmente de acuerdo'.",
    uptakePromptTr: 'Tekrar et: "Estoy totalmente de acuerdo."',
    chunkText: 'estoy totalmente de acuerdo',
  },
  // German recasts
  {
    lang: 'de',
    pattern: /\bich\s+will\s+kaffee\b|\bgib\s+mir\s+kaffee\b/i,
    recastPhrase: 'ich hätte gerne einen Kaffee zum Mitnehmen',
    replyTemplate: 'Sehr gern! Du hättest gerne einen Kaffee zum Mitnehmen — kommt sofort!',
    whyTr: "Almancada 'ich will' doğrudan ve serttir; 'ich hätte gerne...' kafelerde en kibar ve doğal standarttır.",
    uptakePromptTr: 'Kibar formda tekrar et: "Ich hätte gerne einen Kaffee zum Mitnehmen."',
    chunkText: 'ich hätte gerne',
  },
  // Japanese recasts
  {
    lang: 'ja',
    pattern: /コーヒー\s*ほしい|コーヒー\s*ください/i,
    recastPhrase: 'アイスラテをお願いします',
    replyTemplate: 'かしこまりました！アイスラテをお願いしますですね。テイクアウトですか？',
    whyTr: "Kafede 'ほしい' yerine '〜をお願いします (o-negai shimasu)' çok daha kibar ve doğal bir sipariş kalıbıdır.",
    uptakePromptTr: 'Doğal tonla dene: "アイスラテをお願いします。"',
    chunkText: 'をお願いします',
  },
];

const FILLERS: Record<LangCode, string[]> = {
  en: ['um', 'uh', 'umm', 'uhh', 'like', 'you know', 'erm', 'şey', 'yani'],
  es: ['eh', 'este', 'pues', 'o sea', 'mmm', 'şey'],
  de: ['äh', 'ähm', 'also', 'halt', 'sozusagen', 'şey'],
  ja: ['えーと', 'あの', 'まあ', 'うーん'],
};

export function analyzeFluencyMetrics(text: string, durationSec: number, lang: LangCode) {
  const cleaned = text.trim();
  const words =
    lang === 'ja'
      ? cleaned.replace(/\s+/g, '').length > 0
        ? Math.max(1, Math.round(cleaned.replace(/\s+/g, '').length / 2.2))
        : 0
      : cleaned.split(/\s+/).filter(Boolean).length;

  const minutes = Math.max(durationSec / 60, 0.08);
  const wpm = Math.round(words / minutes);

  const lower = cleaned.toLowerCase();
  const fillerWordsFound = FILLERS[lang].filter((f) => {
    const escaped = f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(^|\\s)${escaped}(\\s|[,.!?]|$)`, 'i').test(lower);
  });

  return { wordCount: words, wpm: Math.min(240, Math.max(0, wpm)), fillerWordsFound };
}

/**
 * Processes a learner's conversational turn using Michael Long's Conversational Recast principle:
 * - Never outputs harsh red errors or "wrong" messages.
 * - Weaves the corrected form naturally into the AI character's first sentence.
 * - Emits structured RecastEvent telemetry (including WPM, filler detection & FSRS grade).
 */
export function evaluateConversationalRecast(params: {
  learnerText: string;
  lang: LangCode;
  targetChunk: string;
  characterName: string;
  durationSec?: number;
  usedWhisper?: boolean;
}): RecastEvent {
  const { learnerText, lang, targetChunk, characterName, durationSec = 5, usedWhisper = false } = params;
  const trimmed = learnerText.trim();
  const metrics = analyzeFluencyMetrics(trimmed, durationSec, lang);

  const matchedRule = RECAST_RULES.find((r) => r.lang === lang && r.pattern.test(trimmed));

  if (matchedRule) {
    return {
      id: `rc-${Date.now()}`,
      original: trimmed,
      recastPhrase: matchedRule.recastPhrase,
      fullAiReply: matchedRule.replyTemplate,
      whyTr: matchedRule.whyTr,
      uptakePromptTr: matchedRule.uptakePromptTr,
      chunkText: matchedRule.chunkText,
      autoFsrsGrade: usedWhisper ? 'Again' : 'Hard',
      wpm: metrics.wpm,
      fillerWordsFound: metrics.fillerWordsFound,
      timestamp: new Date().toISOString(),
    };
  }

  const usedTarget = targetChunk
    ? trimmed.toLowerCase().includes(targetChunk.toLowerCase())
    : false;

  const positiveReplies: Record<LangCode, { withTarget: string; smooth: string; whyWith: string; whySmooth: string }> = {
    en: {
      withTarget: `Love how naturally you used "${targetChunk}"! Let's keep going — what would you add next?`,
      smooth: `Got it, that makes total sense! You could also say "${targetChunk}" here for an even more natural flow. What do you think?`,
      whyWith: `Harika! "${targetChunk}" kalıbını tam yerinde kullandın.`,
      whySmooth: `Anlam net. "${targetChunk}" kalıbı daha doğal bir alternatif.`,
    },
    es: {
      withTarget: `¡Qué natural sonó "${targetChunk}"! Seguimos: ¿qué más añadirías?`,
      smooth: `¡Entendido perfectamente! También podrías usar "${targetChunk}" aquí para sonar aún más natural.`,
      whyWith: `Süper! "${targetChunk}" öbeğini akıcı kullandın.`,
      whySmooth: `Anlam net. "${targetChunk}" kalıbı daha doğal bir alternatif.`,
    },
    de: {
      withTarget: `Super natürlich mit "${targetChunk}"! Und was würdest du als Nächstes sagen?`,
      smooth: `Alles klar, das verstehe ich gut! Hier passt auch "${targetChunk}" richtig gut.`,
      whyWith: `Harika! "${targetChunk}" kalıbı çok doğal tınladı.`,
      whySmooth: `Anlam net. "${targetChunk}" kalıbı daha doğal bir alternatif.`,
    },
    ja: {
      withTarget: `「${targetChunk}」がとても自然ですね！次はどんなことを話したいですか？`,
      smooth: `なるほど、よくわかりました！ここでは「${targetChunk}」と言うとさらに自然ですよ。`,
      whyWith: `Harika! "${targetChunk}" ifadesi çok doğal tınladı.`,
      whySmooth: `Anlam net. "${targetChunk}" kalıbı daha doğal bir alternatif.`,
    },
  };

  const p = positiveReplies[lang];
  return {
    id: `rc-${Date.now()}`,
    original: trimmed,
    recastPhrase: targetChunk,
    fullAiReply: usedTarget ? p.withTarget : p.smooth,
    whyTr: usedTarget ? p.whyWith : p.whySmooth,
    uptakePromptTr: usedTarget
      ? 'Akıcılık harika! Bir sonraki tura hazırsın.'
      : `İstersen "${targetChunk}" kalıbıyla bir kez daha söyleyebilirsin.`,
    chunkText: targetChunk,
    autoFsrsGrade: usedWhisper ? 'Again' : usedTarget ? 'Good' : 'Hard',
    wpm: metrics.wpm,
    fillerWordsFound: metrics.fillerWordsFound,
    timestamp: new Date().toISOString(),
  };
}
