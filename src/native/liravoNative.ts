import { Capacitor, registerPlugin } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import type { BilingualPodcast, PodcastSegment } from '../../shared/podcasts.js';
import { REAL_PHOTOS } from '../../shared/podcasts.js';
import type { CefrLevel, LangCode } from '../../shared/types.js';

export interface NativeSpeechStep {
  text: string;
  lang: string;
  pauseAfterMs?: number;
}

interface LiravoAudioPluginInterface {
  speakSteps(options: {
    steps: NativeSpeechStep[];
    voice: string;
    rate: number;
  }): Promise<{ completed: boolean }>;
  stop(): Promise<void>;
}

const LiravoAudio = registerPlugin<LiravoAudioPluginInterface>('LiravoAudio');

export function isNativeApp(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export async function syncNativeStatusBar(isDark: boolean): Promise<void> {
  if (!isNativeApp()) return;
  try {
    await StatusBar.setStyle({ style: isDark ? Style.Dark : Style.Light });
  } catch {
    // ignore on simulators or web
  }
}

export function triggerLightHaptic(): void {
  if (!isNativeApp()) return;
  Haptics.impact({ style: ImpactStyle.Light }).catch(() => undefined);
}

/**
 * Speaks a sequence of bilingual steps natively via iOS AVSpeechSynthesizer
 * (with background AVAudioSession support and Apple Enhanced voices).
 */
export async function nativeSpeakSteps(
  steps: NativeSpeechStep[],
  voice: string,
  rate: number
): Promise<boolean> {
  if (isNativeApp()) {
    try {
      const res = await LiravoAudio.speakSteps({ steps, voice, rate });
      return Boolean(res?.completed);
    } catch {
      // Fall through to Web Speech API if plugin unavailable
    }
  }
  return webSpeakSteps(steps, rate);
}

export function nativeStopAudio(): void {
  if (isNativeApp()) {
    LiravoAudio.stop().catch(() => undefined);
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

const LOCALE_MAP: Record<string, string> = {
  en: 'en-US',
  tr: 'tr-TR',
  es: 'es-ES',
  de: 'de-DE',
  ja: 'ja-JP',
};

let webSpeechToken = 0;

export function cancelWebSpeech(): void {
  webSpeechToken += 1;
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

export async function webSpeakSteps(steps: NativeSpeechStep[], rate: number): Promise<boolean> {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
  const myToken = ++webSpeechToken;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }

  for (const step of steps) {
    if (myToken !== webSpeechToken) return false;
    const text = step.text.trim();
    if (!text) continue;

    const ok = await new Promise<boolean>((resolve) => {
      try {
        const u = new SpeechSynthesisUtterance(text);
        u.lang = LOCALE_MAP[step.lang] ?? 'en-US';
        u.rate = Math.max(0.75, Math.min(1.25, rate));
        u.onend = () => resolve(myToken === webSpeechToken);
        u.onerror = () => resolve(false);
        window.speechSynthesis.speak(u);
      } catch {
        resolve(false);
      }
    });
    if (!ok || myToken !== webSpeechToken) return false;

    const pauseMs = step.pauseAfterMs ?? 0;
    if (pauseMs > 0) {
      await new Promise((r) => window.setTimeout(r, Math.min(800, pauseMs)));
    }
  }
  return myToken === webSpeechToken;
}

/**
 * Compact built-in offline dictionary for instant Airplane Mode word lookup
 * on bundled classic stories and everyday vocabulary.
 */
const OFFLINE_WORD_DICT: Record<string, string> = {
  young: 'genç',
  shepherd: 'çoban',
  boy: 'çocuk',
  watched: 'gözetledi',
  village: 'köy',
  sheep: 'koyun',
  quiet: 'sessiz',
  green: 'yeşil',
  hill: 'tepe',
  every: 'her',
  day: 'gün',
  afternoon: 'öğleden sonra',
  grew: 'oldu / büyüdü',
  bored: 'sıkılmış',
  decided: 'karar verdi',
  play: 'oynamak',
  trick: 'oyun / şaka',
  ran: 'koştu',
  toward: 'doğru',
  shouted: 'bağırdı',
  wolf: 'kurt',
  help: 'yardım',
  farmers: 'çiftçiler',
  dropped: 'bıraktı',
  tools: 'aletler',
  rushed: 'koştu',
  save: 'kurtarmak',
  flock: 'sürü',
  laughed: 'güldü',
  real: 'gerçek',
  shadow: 'gölge',
  nobody: 'hiç kimse',
  believed: 'inandı',
  trust: 'güven',
  truth: 'gerçek / doğru',
  once: 'bir kez',
  broken: 'kırılmış',
  hard: 'zor',
  rebuild: 'yeniden kurmak',
  stone: 'taş',
  mountain: 'dağ',
  wind: 'rüzgâr',
  sun: 'güneş',
  cloud: 'bulut',
  king: 'kral',
  emperor: 'imparator',
  clothes: 'kıyafetler',
  crowd: 'kalabalık',
  child: 'çocuk',
  turtle: 'kaplumbağa',
  hare: 'tavşan',
  race: 'yarış',
  slow: 'yavaş',
  steady: 'istikrarlı',
  morning: 'sabah',
  coffee: 'kahve',
  work: 'iş',
  time: 'zaman',
  world: 'dünya',
  story: 'hikâye',
  rocket: 'roket',
  sky: 'gökyüzü',
  feels: 'hissediyor',
  wisdom: 'bilgelik',
  neighbor: 'komşu',
  cauldron: 'kazan',
  silver: 'gümüş',
  gift: 'hediye',
  love: 'sevgi',
  question: 'soru',
  present: 'şimdiki an',
  moment: 'an',
  forest: 'orman',
  water: 'su',
  light: 'ışık',
  voice: 'ses',
  dream: 'rüya',
  night: 'gece',
  sleep: 'uyku',
  calm: 'sakin',
  future: 'gelecek',
};

const clientTransCache = new Map<string, string>();

/**
 * Translates a word or phrase cleanly on both desktop server and standalone iOS:
 * 1. Desktop web: tries local `/api/translate-word` first.
 * 2. Native iOS / fallback: uses HTTPS Google Translate endpoint directly.
 * 3. Airplane Mode fallback: instant built-in offline dictionary.
 */
export async function translateTextSmart(
  text: string,
  sl: string,
  tl = 'tr'
): Promise<string> {
  const clean = text.trim();
  if (!clean) return '';
  const key = `${sl}:${tl}:${clean.toLowerCase()}`;
  const cached = clientTransCache.get(key);
  if (cached) return cached;

  if (!isNativeApp()) {
    try {
      const res = await fetch(
        `/api/translate-word?sl=${encodeURIComponent(sl)}&tl=${encodeURIComponent(tl)}&q=${encodeURIComponent(clean)}`
      );
      if (res.ok) {
        const data = (await res.json()) as { translation: string };
        if (data.translation) {
          clientTransCache.set(key, data.translation);
          return data.translation;
        }
      }
    } catch {
      // fall through to direct HTTPS or offline dictionary
    }
  }

  try {
    const url = new URL('https://translate.googleapis.com/translate_a/single');
    url.searchParams.set('client', 'gtx');
    url.searchParams.set('sl', sl);
    url.searchParams.set('tl', tl);
    url.searchParams.set('dt', 't');
    url.searchParams.set('q', clean);
    const res = await fetch(url.toString(), { signal: AbortSignal.timeout(4500) });
    if (res.ok) {
      const data = (await res.json()) as Array<Array<[string, string]>>;
      const translated = data[0].map((part) => part[0]).join('').trim();
      if (translated) {
        clientTransCache.set(key, translated);
        return translated;
      }
    }
  } catch {
    // offline fallback
  }

  return OFFLINE_WORD_DICT[clean.toLowerCase()] ?? clean;
}

function extractKeyPhraseLocal(sentence: string): string {
  const words = sentence
    .replace(/[^a-zA-Z0-9\s'-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2);
  if (words.length <= 3) return words.join(' ') || sentence.slice(0, 28);
  const start = Math.min(words.length - 3, Math.max(0, Math.floor(words.length / 3)));
  return words.slice(start, start + 3).join(' ');
}

/**
 * Imports any user-pasted text into a bilingual podcast episode on BOTH
 * desktop server (`/api/import-text`) and standalone iOS (100% client-side + HTTPS translate).
 */
export async function importCustomTextSmart(params: {
  title: string;
  text: string;
  lang: LangCode;
  level: CefrLevel;
}): Promise<BilingualPodcast | null> {
  if (!isNativeApp()) {
    try {
      const res = await fetch('/api/import-text', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
      });
      if (res.ok) {
        const json = (await res.json()) as { podcast: BilingualPodcast };
        return json.podcast;
      }
    } catch {
      // fall through to local importer
    }
  }

  const raw = params.text.replace(/\r\n/g, '\n').trim().slice(0, 4000);
  if (raw.length < 10) return null;

  const sentences: string[] = [];
  for (const para of raw.split(/\n+/)) {
    const clean = para.replace(/\s+/g, ' ').trim();
    if (!clean) continue;
    const parts = clean.split(/(?<=[.!?。！？])\s+/);
    for (const part of parts) {
      const s = part.trim();
      if (s.length >= 6 && sentences.length < 14) sentences.push(s);
    }
  }
  if (sentences.length === 0) sentences.push(raw.slice(0, 260));

  const rawTitle = params.title.trim() || sentences[0].slice(0, 56).replace(/[.!?]+$/, '');
  const keyPhrases = sentences.map((s) => extractKeyPhraseLocal(s));

  const batchLines = [rawTitle, ...sentences, ...keyPhrases];
  let translatedLines: string[] = [];
  try {
    const url = new URL('https://translate.googleapis.com/translate_a/single');
    url.searchParams.set('client', 'gtx');
    url.searchParams.set('sl', params.lang);
    url.searchParams.set('tl', 'tr');
    url.searchParams.set('dt', 't');
    url.searchParams.set('q', batchLines.join('\n'));
    const res = await fetch(url.toString(), { signal: AbortSignal.timeout(6500) });
    if (res.ok) {
      const data = (await res.json()) as Array<Array<[string, string]>>;
      const split = data[0]
        .map((p) => p[0])
        .join('')
        .split('\n')
        .map((s) => s.trim());
      if (split.length === batchLines.length) translatedLines = split;
    }
  } catch {
    // offline fallback
  }

  const titleTr = translatedLines[0] || (await translateTextSmart(rawTitle, params.lang, 'tr'));
  const segments: PodcastSegment[] = sentences.map((sentence, idx) => ({
    id: `imp-${Date.now()}-${idx}`,
    chapter: `Bölüm ${idx + 1}`,
    targetText: sentence,
    turkishText: translatedLines[1 + idx] || sentence,
    keyPhrase: keyPhrases[idx],
    keyPhraseTr: translatedLines[1 + sentences.length + idx] || keyPhrases[idx],
    noteTr: '',
  }));

  return {
    id: `imported-${Date.now()}`,
    lang: params.lang,
    level: params.level,
    title: titleTr || rawTitle,
    titleTarget: rawTitle,
    subtitle: 'Kendi Metnin',
    durationMin: Math.max(1, Math.round((sentences.length * 14) / 60)),
    category: 'daily',
    sourceLabel: 'Kendi Metnin',
    publishedAt: 'Az önce',
    coverImage: REAL_PHOTOS.library,
    introTr: '',
    segments,
  };
}
