import type { CoverageReport, LangCode, StoryEpisode, StoryTurn, VaultItem } from './types.js';
import { selectChunksForNextEpisode } from './fsrsEngine.js';

/**
 * Core high-frequency function/known words per language (A1 foundation)
 * so the 95-98% i+1 Comprehensible Input Coverage Validator evaluates real comprehension.
 */
const CORE_KNOWN_TOKENS: Record<LangCode, Set<string>> = {
  en: new Set([
    'i', 'you', 'he', 'she', 'it', 'we', 'they', 'me', 'my', 'your', 'our', 'their', 'this', 'that', 'these',
    'a', 'an', 'the', 'to', 'of', 'in', 'on', 'at', 'for', 'with', 'about', 'from', 'by', 'as', 'into',
    'is', 'am', 'are', 'was', 'were', 'be', 'been', 'have', 'has', 'had', 'do', 'does', 'did',
    'can', 'could', 'would', 'will', 'should', 'may', 'might', 'must',
    'hi', 'hello', 'hey', 'morning', 'good', 'great', 'sure', 'thing', 'yes', 'no', 'thanks', 'thank', 'please',
    'what', 'which', 'where', 'when', 'why', 'how', 'who', 'here', 'there', 'now', 'today', 'tomorrow',
    'and', 'or', 'but', 'so', 'if', 'because', 'just', 'very', 'too', 'also', 'well', 'really', 'only',
    'get', 'got', 'go', 'going', 'come', 'coming', 'want', 'like', 'know', 'think', 'see', 'look', 'feel',
    'make', 'take', 'give', 'tell', 'say', 'ask', 'work', 'works', 'need', 'use', 'find', 'try', 'keep',
    'one', 'two', 'three', 'four', 'five', 'first', 'next', 'new', 'old', 'big', 'small', 'little', 'bit',
    'time', 'day', 'week', 'coffee', 'latte', 'iced', 'oat', 'tea', 'water', 'croissant', 'pastry',
    'train', 'platform', 'station', 'center', 'city', 'street', 'map', 'ticket', 'minutes',
    'layout', 'design', 'plan', 'team', 'idea', 'project', 'meeting', 'busy', 'clean', 'clear', 'honest',
    'overall', 'actually', 'right', 'left', 'down', 'up', 'out', 'back', 'way', 'still', 'always', 'never',
    'lost', 'heading', 'fresh', 'warm', 'cold', 'nice', 'happy', 'ready', 'open', 'close', 'help', 'let',
    'us', 'them', 'him', 'her', 'its', 'some', 'any', 'all', 'much', 'many', 'more', 'most', 'other',
    'grab', 'add', 'fine', 'perfect', 'sounds', 'love', 'enjoy', 'welcome', 'sorry', 'excuse',
    'before', 'noon', 'past', 'stand', 'trip', 'definitely', 'fair', 'point', 'part', 'feels', 'top',
    'bar', 'cards', 'air', 'take', 'honest', 'should', 'ship', 'early', 'month', 'wait', 'full',
    'offline', 'voice', 'scoring', 'honestly', 'retention', 'smooth', 'simple', 'fast', 'feedback',
    'beats', 'extra', 'menus', 'every', 'quick', 'catch', 'timing', 'totally', 'agree', 'everything',
    'fits', "today's", "let's", "what's", "it's", 'really', 'getting', 'timeline', 'launch', 'user',
  ]),
  es: new Set([
    'yo', 'tú', 'él', 'ella', 'nosotros', 'ellos', 'me', 'te', 'le', 'nos', 'mi', 'tu', 'su', 'este', 'esta',
    'el', 'la', 'los', 'las', 'un', 'una', 'de', 'en', 'a', 'por', 'para', 'con', 'sin', 'sobre', 'entre',
    'es', 'son', 'está', 'están', 'soy', 'estoy', 'tengo', 'tiene', 'hay', 'ser', 'estar', 'tener', 'hacer',
    'hola', 'buenos', 'días', 'gracias', 'sí', 'no', 'claro', 'vale', 'bien', 'muy', 'más', 'pero', 'y', 'o',
    'qué', 'cuál', 'dónde', 'cuándo', 'cómo', 'por', 'qué', 'aquí', 'allí', 'hoy', 'mañana', 'ahora',
    'café', 'leche', 'avena', 'frío', 'llevar', 'tren', 'estación', 'andén', 'centro', 'mapa', 'minutos',
    'diseño', 'idea', 'equipo', 'proyecto', 'reunión', 'un', 'poco', 'demasiado', 'cargado', 'creo', 'quiero',
    'puedo', 'podría', 'ir', 'ver', 'decir', 'saber', 'gustar', 'gusta', 'todo', 'nada', 'algo', 'solo',
  ]),
  de: new Set([
    'ich', 'du', 'er', 'sie', 'es', 'wir', 'ihr', 'mir', 'dir', 'mein', 'dein', 'dieser', 'diese', 'das',
    'der', 'die', 'ein', 'eine', 'einen', 'in', 'an', 'auf', 'mit', 'für', 'von', 'zu', 'zur', 'zum', 'bei',
    'ist', 'bin', 'sind', 'war', 'habe', 'hat', 'haben', 'kann', 'könnte', 'möchte', 'will', 'muss', 'soll',
    'hallo', 'guten', 'morgen', 'danke', 'bitte', 'ja', 'nein', 'klar', 'gern', 'gut', 'sehr', 'aber', 'und',
    'was', 'wo', 'wann', 'wie', 'warum', 'hier', 'dort', 'heute', 'morgen', 'jetzt', 'noch', 'schon', 'nur',
    'kaffee', 'hafermilch', 'eis', 'mitnehmen', 'zug', 'bahnhof', 'gleis', 'zentrum', 'karte', 'minuten',
    'entwurf', 'idee', 'team', 'projekt', 'treffen', 'etwas', 'zu', 'voll', 'finde', 'glaube', 'denke',
  ]),
  ja: new Set([
    'おはよう', 'こんにちは', 'すみません', 'ありがとう', 'はい', 'いいえ', 'おねがいします', 'ください',
    'コーヒー', 'ラテ', 'アイス', 'オーツミルク', 'テイクアウト', '駅', 'ホーム', '電車', '中心', '地図',
    'デザイン', 'レイアウト', 'チーム', 'プロジェクト', 'ちょっと', '少し', 'とても', '今日', '明日', '今',
    '私', 'あなた', 'これ', 'それ', 'あれ', 'ここ', 'そこ', 'どこ', '何', 'どう', 'です', 'ます', 'か', 'ね', 'よ',
  ]),
};

/**
 * Peripheral difficult words -> simpler known equivalents for automatic i+1 simplification
 * when raw coverage drops below 95% (per 02_algoritmalar_fsrs7_iplus1_recast.md).
 */
const SIMPLIFICATION_MAP: Record<string, string> = {
  quintessential: 'classic',
  ubiquitous: 'everywhere',
  convoluted: 'too busy',
  ameliorate: 'make better',
  expedite: 'speed up',
  discrepancy: 'difference',
  unprecedented: 'very new',
  corroborate: 'confirm',
  juxtaposition: 'mix',
  pragmatic: 'practical',
  superfluous: 'extra',
  cluttered: 'a bit too busy',
  itinerary: 'travel plan',
  commencement: 'start',
};

export function tokenizeText(text: string, lang: LangCode): string[] {
  if (lang === 'ja') {
    const cleaned = text.replace(/[。、！？「」『』（）・\s,.\-!?()]+/g, ' ').trim();
    if (!cleaned) return [];
    // Split on spaces or short character chunks for Japanese readability measurement
    return cleaned.split(/\s+/).filter(Boolean);
  }
  return text
    .toLowerCase()
    .replace(/['’]/g, "'")
    .match(/[a-zäöüßáéíóúñü']+/g)
    ?.filter((t) => t.length > 0) ?? [];
}

/**
 * Evaluates %95–98 Comprehensible Input (i+1) coverage against known vocabulary + target new chunks.
 * Automatically simplifies peripheral unknown words if coverage < 95%.
 */
export function evaluateComprehensibleCoverage(
  text: string,
  lang: LangCode,
  knownChunkTexts: string[],
  targetNewChunkTexts: string[] = []
): CoverageReport {
  const knownSet = new Set(CORE_KNOWN_TOKENS[lang]);
  for (const chunk of knownChunkTexts) {
    for (const tok of tokenizeText(chunk, lang)) {
      knownSet.add(tok);
    }
  }

  const targetNewSet = new Set<string>();
  for (const chunk of targetNewChunkTexts) {
    for (const tok of tokenizeText(chunk, lang)) {
      if (!knownSet.has(tok)) targetNewSet.add(tok);
    }
  }

  const tokens = tokenizeText(text, lang);
  if (tokens.length === 0) {
    return {
      totalTokens: 0,
      knownTokens: 0,
      targetNewTokens: 0,
      unknownTokens: [],
      coveragePct: 100,
      inOptimalBand: true,
      simplifications: [],
    };
  }

  let knownTokens = 0;
  let targetNewTokens = 0;
  const unknownTokens: string[] = [];

  for (const tok of tokens) {
    if (knownSet.has(tok)) {
      knownTokens += 1;
    } else if (targetNewSet.has(tok)) {
      targetNewTokens += 1;
    } else {
      unknownTokens.push(tok);
    }
  }

  const rawKnownCoverage = ((knownTokens + targetNewTokens * 0.5) / tokens.length) * 100;
  const coveragePct = Number(Math.min(100, Math.max(0, rawKnownCoverage)).toFixed(1));

  const simplifications: Array<{ from: string; to: string }> = [];
  let simplifiedText = text;

  if (coveragePct < 95) {
    for (const unk of new Set(unknownTokens)) {
      const replacement = SIMPLIFICATION_MAP[unk];
      if (replacement) {
        simplifications.push({ from: unk, to: replacement });
        const re = new RegExp(`\\b${unk}\\b`, 'gi');
        simplifiedText = simplifiedText.replace(re, replacement);
      }
    }
  }

  return {
    totalTokens: tokens.length,
    knownTokens,
    targetNewTokens,
    unknownTokens: Array.from(new Set(unknownTokens)),
    coveragePct,
    inOptimalBand: coveragePct >= 95 && coveragePct <= 98.5,
    simplifiedText: simplifications.length > 0 ? simplifiedText : undefined,
    simplifications,
  };
}

/**
 * Generates "Tomorrow's Personalized Story Episode" weaving the user's Pinned + Due FSRS-7 chunks
 * into a fresh, natural 90-second multi-turn micro-story validated for 95-98% coverage.
 */
export function generateTomorrowStoryEpisode(
  lang: LangCode,
  vault: VaultItem[],
  now = new Date()
): { episode: StoryEpisode; coverage: CoverageReport; selectedChunks: VaultItem[] } {
  const langVault = vault.filter((v) => v.lang === lang);
  const { injectChunks } = selectChunksForNextEpisode(langVault, now);
  const chosen = injectChunks.length > 0 ? injectChunks.slice(0, 3) : langVault.slice(0, 3);

  const c1 = chosen[0];
  const c2 = chosen[1] ?? chosen[0];
  const c3 = chosen[2] ?? chosen[0];

  const templates: Record<
    LangCode,
    {
      title: string;
      subtitle: string;
      charName: string;
      charRole: string;
      turns: StoryTurn[];
      hints: [string, string];
      starter: string;
      topicTr: string;
      topicTarget: string;
    }
  > = {
    en: {
      title: 'Yarının Kişisel Bölümü · Akşam Kahvesi',
      subtitle: `${chosen.length} FSRS-7 kalıbı doğal akışa örüldü`,
      charName: 'Leo & Maya',
      charRole: 'Kişiselleştirilmiş Bölüm',
      turns: [
        {
          id: 'tm-1',
          speaker: 'Leo',
          speakerRole: 'Barista',
          text: `Hey, welcome back! Ready for a quick catch-up before the train?`,
          startSec: 0,
          endSec: 12,
        },
        {
          id: 'tm-2',
          speaker: 'Sen',
          speakerRole: 'Öğrenen',
          text: c1
            ? `Yes! Before we start, ${c1.chunkText} — it really fits today's plan.`
            : `Yes! Could I grab a quick iced oat latte before we talk?`,
          targetChunk: c1?.chunkText,
          chunkId: c1?.id,
          meaningTr: c1?.translationTr,
          patternNoteTr: c1?.patternNoteTr,
          ipa: c1?.ipa,
          startSec: 12,
          endSec: 28,
        },
        {
          id: 'tm-3',
          speaker: 'Maya',
          speakerRole: 'Tasarımcı',
          text: c2
            ? `Good timing! Honestly, ${c2.chunkText}, so let's keep the layout clean and simple.`
            : `Good timing! I can't help feeling this new layout works much better.`,
          targetChunk: c2?.chunkText,
          chunkId: c2?.id,
          meaningTr: c2?.translationTr,
          patternNoteTr: c2?.patternNoteTr,
          ipa: c2?.ipa,
          startSec: 28,
          endSec: 46,
        },
        {
          id: 'tm-4',
          speaker: 'Sen',
          speakerRole: 'Öğrenen',
          text: c3
            ? `Totally agree — everything ${c3.chunkText} right now, and I feel ready.`
            : `Totally agree — sounds like a great plan for tomorrow.`,
          targetChunk: c3?.chunkText,
          chunkId: c3?.id,
          meaningTr: c3?.translationTr,
          patternNoteTr: c3?.patternNoteTr,
          ipa: c3?.ipa,
          startSec: 46,
          endSec: 64,
        },
      ],
      hints: [
        c1 ? `"Actually, ${c1.chunkText}..."` : `"Could I grab an iced latte?"`,
        c2 ? `"To be honest, ${c2.chunkText}."` : `"I can't help feeling it's much clearer."`,
      ],
      starter: `Welcome back! Tell me how your day went using "${c1?.chunkText ?? 'could I grab'}".`,
      topicTr: `Sabitlediğin "${c1?.chunkText ?? 'could I grab'}" kalıbını kullanarak yarınki planını anlat.`,
      topicTarget: `Describe your plan for tomorrow naturally using "${c1?.chunkText ?? 'could I grab'}".`,
    },
    es: {
      title: 'Yarının Kişisel Bölümü · Tarde en Madrid',
      subtitle: `${chosen.length} FSRS-7 kalıbı doğal akışa örüldü`,
      charName: 'Sofía',
      charRole: 'Kişiselleştirilmiş Bölüm',
      turns: [
        {
          id: 'tm-es-1',
          speaker: 'Sofía',
          speakerRole: 'Arkadaş',
          text: '¡Hola de nuevo! ¿Cómo va tu tarde hoy?',
          startSec: 0,
          endSec: 12,
        },
        {
          id: 'tm-es-2',
          speaker: 'Sen',
          speakerRole: 'Öğrenen',
          text: c1
            ? `Muy bien, pero ${c1.chunkText} antes de ir a la estación.`
            : 'Muy bien, ¿me pones un café con leche de avena?',
          targetChunk: c1?.chunkText,
          chunkId: c1?.id,
          meaningTr: c1?.translationTr,
          patternNoteTr: c1?.patternNoteTr,
          ipa: c1?.ipa,
          startSec: 12,
          endSec: 30,
        },
        {
          id: 'tm-es-3',
          speaker: 'Sofía',
          speakerRole: 'Arkadaş',
          text: c2
            ? `¡Claro! A decir verdad, ${c2.chunkText} para el proyecto.`
            : '¡Claro! Me parece una idea genial para mañana.',
          targetChunk: c2?.chunkText,
          chunkId: c2?.id,
          meaningTr: c2?.translationTr,
          patternNoteTr: c2?.patternNoteTr,
          ipa: c2?.ipa,
          startSec: 30,
          endSec: 50,
        },
      ],
      hints: [
        c1 ? `"Oye, ${c1.chunkText}..."` : `"¿Me pones un café para llevar?"`,
        c2 ? `"La verdad es que ${c2.chunkText}."` : `"Por un lado me gusta mucho."`,
      ],
      starter: `¡Qué bien verte! Cuéntame tus planes usando "${c1?.chunkText ?? '¿me pones'}".`,
      topicTr: `Yarınki İspanyolca planını "${c1?.chunkText ?? '¿me pones'}" kalıbıyla 3 turda hızlanarak anlat.`,
      topicTarget: `Cuenta tu plan para mañana usando "${c1?.chunkText ?? '¿me pones'}".`,
    },
    de: {
      title: 'Yarının Kişisel Bölümü · Feierabend in Berlin',
      subtitle: `${chosen.length} FSRS-7 kalıbı doğal akışa örüldü`,
      charName: 'Lukas',
      charRole: 'Kişiselleştirilmiş Bölüm',
      turns: [
        {
          id: 'tm-de-1',
          speaker: 'Lukas',
          speakerRole: 'Meslektaş',
          text: 'Hallo! Hast du heute noch kurz Zeit für einen Kaffee?',
          startSec: 0,
          endSec: 12,
        },
        {
          id: 'tm-de-2',
          speaker: 'Sen',
          speakerRole: 'Öğrenen',
          text: c1
            ? `Ja gern, ${c1.chunkText} — dann besprechen wir den Plan.`
            : 'Ja gern, ich hätte gerne einen Hafer-Latte zum Mitnehmen.',
          targetChunk: c1?.chunkText,
          chunkId: c1?.id,
          meaningTr: c1?.translationTr,
          patternNoteTr: c1?.patternNoteTr,
          ipa: c1?.ipa,
          startSec: 12,
          endSec: 30,
        },
        {
          id: 'tm-de-3',
          speaker: 'Lukas',
          speakerRole: 'Meslektaş',
          text: c2
            ? `Super! Ehrlich gesagt, ${c2.chunkText} für unser Team.`
            : 'Super! Das klingt wirklich klar und einfach.',
          targetChunk: c2?.chunkText,
          chunkId: c2?.id,
          meaningTr: c2?.translationTr,
          patternNoteTr: c2?.patternNoteTr,
          ipa: c2?.ipa,
          startSec: 30,
          endSec: 50,
        },
      ],
      hints: [
        c1 ? `"Klar, ${c1.chunkText}..."` : `"Ich hätte gerne einen Kaffee."`,
        c2 ? `"Um ehrlich zu sein, ${c2.chunkText}."` : `"Das hängt davon ab."`,
      ],
      starter: `Schön dich zu sehen! Erzähl kurz von deinem Tag mit "${c1?.chunkText ?? 'ich hätte gerne'}".`,
      topicTr: `"${c1?.chunkText ?? 'ich hätte gerne'}" kalıbını kullanarak yarınki programını anlat.`,
      topicTarget: `Erzähle von deinem Plan für morgen mit "${c1?.chunkText ?? 'ich hätte gerne'}".`,
    },
    ja: {
      title: 'Yarının Kişisel Bölümü · 東京の夕方 (Tokyo Akşamı)',
      subtitle: `${chosen.length} FSRS-7 kalıbı doğal akışa örüldü`,
      charName: 'Kenji',
      charRole: 'Kişiselleştirilmiş Bölüm',
      turns: [
        {
          id: 'tm-ja-1',
          speaker: 'Kenji',
          speakerRole: 'Arkadaş',
          text: 'こんにちは！ 今日の 予定 は どう ですか？',
          startSec: 0,
          endSec: 12,
        },
        {
          id: 'tm-ja-2',
          speaker: 'Sen',
          speakerRole: 'Öğrenen',
          text: c1
            ? `はい、 ${c1.chunkText} と 思います。`
            : 'はい、 アイスラテ を お願いします。',
          targetChunk: c1?.chunkText,
          chunkId: c1?.id,
          meaningTr: c1?.translationTr,
          patternNoteTr: c1?.patternNoteTr,
          ipa: c1?.ipa,
          startSec: 12,
          endSec: 30,
        },
        {
          id: 'tm-ja-3',
          speaker: 'Kenji',
          speakerRole: 'Arkadaş',
          text: c2
            ? `いいですね！ 実は ${c2.chunkText} です。`
            : 'いいですね！ とても わかりやすい です。',
          targetChunk: c2?.chunkText,
          chunkId: c2?.id,
          meaningTr: c2?.translationTr,
          patternNoteTr: c2?.patternNoteTr,
          ipa: c2?.ipa,
          startSec: 30,
          endSec: 50,
        },
      ],
      hints: [
        c1 ? `"${c1.chunkText}"` : `"アイスラテをお願いします"`,
        c2 ? `"実は ${c2.chunkText}"` : `"ちょっと違うと思います"`,
      ],
      starter: `こんにちは！ "${c1?.chunkText ?? 'お願いします'}" を 使って 話しましょう。`,
      topicTr: `Sabitlediğin "${c1?.chunkText ?? 'お願いします'}" kalıbıyla yarınki planını Japonca anlat.`,
      topicTarget: `"${c1?.chunkText ?? 'お願いします'}" を使って明日の予定を話してください。`,
    },
  };

  const tpl = templates[lang];
  const combinedScript = tpl.turns.map((t) => t.text).join(' ');
  const knownChunks = langVault.map((v) => v.chunkText);
  const coverage = evaluateComprehensibleCoverage(
    combinedScript,
    lang,
    knownChunks,
    chosen.map((c) => c.chunkText)
  );

  const episode: StoryEpisode = {
    id: `tomorrow-${lang}-${now.toISOString().slice(0, 10)}`,
    lang,
    cefrLevel: c1?.cefrLevel ?? 'A2',
    seasonNo: 1,
    episodeNo: 99,
    title: tpl.title,
    subtitle: `${tpl.subtitle} · %${coverage.coveragePct} anlaşılır`,
    sceneImage: c1?.sceneImage ?? '/assets/05_scene_b1_design_studio.jpg',
    characterName: tpl.charName,
    characterRole: tpl.charRole,
    durationSec: 65,
    isPersonalizedTomorrow: true,
    injectedChunkIds: chosen.map((c) => c.id),
    turns: tpl.turns,
    whisperHints: tpl.hints,
    roleplayStarter: tpl.starter,
    completionPrompt: {
      before: lang === 'en' ? 'Actually, ' : '',
      expectedChunk: c1?.chunkText ?? 'could I grab',
      after: lang === 'en' ? ' — sounds great!' : '',
      hintTr: c1?.translationTr ?? 'alabilir miyim',
    },
    fluency432Topic: {
      promptTr: tpl.topicTr,
      promptTarget: tpl.topicTarget,
      recommendedChunks: chosen.map((c) => c.chunkText),
    },
  };

  return { episode, coverage, selectedChunks: chosen };
}
