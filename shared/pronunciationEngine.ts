import type { LangCode, PhonemeScore, PronunciationReport, WordPronunciationScore } from './types.js';

/**
 * Lightweight client-side IPA dictionary + phonetic GOP-style scoring engine.
 * Gives ELSA-style gentle percentage bars (NEVER red X marks) and phoneme stress feedback
 * even 100% offline in the browser/PWA.
 */
const WORD_IPA_MAP: Record<string, string> = {
  could: '/kʊd/',
  i: '/aɪ/',
  grab: '/ɡræb/',
  an: '/ən/',
  iced: '/aɪst/',
  oat: '/oʊt/',
  latte: '/ˈlɑː.teɪ/',
  to: '/tuː/',
  go: '/ɡoʊ/',
  actually: '/ˈæk.tʃu.ə.li/',
  add: '/æd/',
  a: '/ə/',
  croissant: '/kwɑːˈsɒ̃/',
  which: '/wɪtʃ/',
  way: '/weɪ/',
  platform: '/ˈplæt.fɔːrm/',
  four: '/fɔːr/',
  "can't": '/kænt/',
  help: '/hɛlp/',
  feeling: '/ˈfiː.lɪŋ/',
  "it's": '/ɪts/',
  bit: '/bɪt/',
  too: '/tuː/',
  busy: '/ˈbɪz.i/',
  hinges: '/ˈhɪn.dʒɪz/',
  on: '/ɒn/',
  no: '/noʊ/',
  thanks: '/θæŋks/',
  "i'm": '/aɪm/',
  good: '/ɡʊd/',
  for: '/fɔːr/',
  now: '/naʊ/',
  me: '/me/',
  pones: '/ˈpo.nes/',
  café: '/kaˈfe/',
  llevar: '/ʝeˈβaɾ/',
  hätte: '/ˈhɛtə/',
  gerne: '/ˈɡɛʁnə/',
  mitnehmen: '/ˈmɪtˌneːmən/',
};

const PHONEME_TIPS: Record<string, string> = {
  θ: 'Dil ucunu üst dişlerin hafifçe arasına getir ("th").',
  ð: 'Titreyen "th" sesi — dil ucunu yumuşakça dişlere dokundur.',
  æ: 'Ağzı "e" ve "a" arasında biraz daha geniş aç.',
  r: 'Dili damağa değdirmeden hafifçe geriye kıvır.',
  w: 'Dudakları yuvarlayarak "v" değil yumuşak "w" çıkar.',
  ŋ: 'Kelime sonunda "g" sesini sertleştirme, genizden bitir.',
  ʁ: 'Almanca yumuşak gırtlak "r" sesi.',
};

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

function normalizeWord(w: string): string {
  return w.toLowerCase().replace(/[^a-zäöüßáéíóúñü'\u3040-\u30ff\u4e00-\u9faf]/g, '');
}

function approximateIpa(word: string): string {
  const norm = normalizeWord(word);
  if (WORD_IPA_MAP[norm]) return WORD_IPA_MAP[norm];
  return `/${norm}/`;
}

function splitPhonemes(ipa: string, wordScore: number): PhonemeScore[] {
  const core = ipa.replace(/[/ˈˌ.]/g, '');
  const chars = Array.from(core).slice(0, 6);
  return chars.map((ch, idx) => {
    // Deterministic slight variance per phoneme position for realistic GOP breakdown
    const offset = ((idx * 7 + ch.charCodeAt(0)) % 9) - 4;
    const score = Math.max(68, Math.min(99, Math.round(wordScore + offset)));
    return {
      symbol: ch,
      score,
      tipTr: score < 88 ? PHONEME_TIPS[ch] : undefined,
    };
  });
}

/**
 * Evaluates pronunciation similarity (GOP-style soft percentage scoring) between target phrase
 * and recognized/spoken transcript.
 */
export function scorePronunciation(
  targetText: string,
  spokenText: string,
  lang: LangCode = 'en'
): PronunciationReport {
  const targetRaw =
    lang === 'ja'
      ? targetText.trim().split(/\s+/).filter(Boolean)
      : targetText.trim().split(/\s+/).filter(Boolean);
  const spokenNorm =
    lang === 'ja'
      ? spokenText.trim().split(/\s+/).map(normalizeWord).filter(Boolean)
      : spokenText.trim().split(/\s+/).map(normalizeWord).filter(Boolean);

  const words: WordPronunciationScore[] = targetRaw.map((origWord, i) => {
    const tNorm = normalizeWord(origWord);
    const ipa = approximateIpa(origWord);

    if (spokenNorm.length === 0) {
      const base = 76;
      return { word: origWord, ipa, score: base, phonemes: splitPhonemes(ipa, base) };
    }

    // Best match in a small alignment window (handles minor insertions/omissions like Viterbi alignment)
    let bestSim = 0;
    const start = Math.max(0, i - 2);
    const end = Math.min(spokenNorm.length - 1, i + 2);
    for (let j = start; j <= end; j++) {
      const cand = spokenNorm[j];
      const maxLen = Math.max(tNorm.length, cand.length, 1);
      const dist = levenshtein(tNorm, cand);
      const sim = 1 - dist / maxLen;
      if (sim > bestSim) bestSim = sim;
    }

    // Gentle non-punitive scaling (68% - 98%)
    const score = Math.max(68, Math.min(98, Math.round(68 + bestSim * 30)));
    return {
      word: origWord,
      ipa,
      score,
      phonemes: splitPhonemes(ipa, score),
    };
  });

  const overallScore =
    words.length > 0
      ? Math.round(words.reduce((acc, w) => acc + w.score, 0) / words.length)
      : 85;

  const lengthRatio =
    targetRaw.length > 0
      ? Math.min(spokenNorm.length, targetRaw.length) / Math.max(spokenNorm.length, targetRaw.length, 1)
      : 1;
  const rhythmScore = Math.max(70, Math.min(99, Math.round(overallScore * 0.65 + lengthRatio * 35)));

  const fluencyLabelTr =
    overallScore >= 92
      ? 'Doğal & Akıcı'
      : overallScore >= 84
      ? 'Çok İyi Ritim'
      : 'Anlaşılır · Yumuşak Pratik';

  return {
    overallScore,
    rhythmScore,
    fluencyLabelTr,
    words,
    spokenText,
    targetText,
  };
}
