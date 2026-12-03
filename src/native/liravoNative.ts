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

interface LiravoHttpPluginInterface {
  fetchText(options: { url: string }): Promise<{ text: string; status: number }>;
}

const LiravoAudio = registerPlugin<LiravoAudioPluginInterface>('LiravoAudio');
const LiravoHttp = registerPlugin<LiravoHttpPluginInterface>('LiravoHttp');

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

const NATIVE_RSS_CACHE_KEY = 'liravo_native_rss_v1';
const NATIVE_RSS_TTL_MS = 20 * 60_000;

const NATIVE_RSS_FEEDS: Array<{
  url: string;
  category: 'tech' | 'world' | 'science';
  sourceLabel: string;
  fallbackImg: string;
  level: CefrLevel;
}> = [
  {
    url: 'https://feeds.bbci.co.uk/news/technology/rss.xml',
    category: 'tech',
    sourceLabel: 'BBC Tech',
    fallbackImg: REAL_PHOTOS.city,
    level: 'B1',
  },
  {
    url: 'https://feeds.bbci.co.uk/news/world/rss.xml',
    category: 'world',
    sourceLabel: 'BBC World',
    fallbackImg: REAL_PHOTOS.kyoto,
    level: 'B1',
  },
  {
    url: 'https://feeds.bbci.co.uk/news/science_and_environment/rss.xml',
    category: 'science',
    sourceLabel: 'BBC Science',
    fallbackImg: REAL_PHOTOS.space,
    level: 'B2',
  },
];

function stripXmlTags(s: string): string {
  return s.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * Fetches live BBC RSS feeds directly from iOS via native URLSession (`LiravoHttp`)
 * with zero CORS errors, translates headlines & lead sentences to Turkish,
 * and caches results for 20 minutes. Always returns [] gracefully if offline.
 */
export async function fetchLiveRssNewsNative(forceRefresh = false): Promise<BilingualPodcast[]> {
  if (!isNativeApp()) return [];

  if (!forceRefresh) {
    try {
      const raw = localStorage.getItem(NATIVE_RSS_CACHE_KEY);
      if (raw) {
        const cached = JSON.parse(raw) as { ts: number; items: BilingualPodcast[] };
        if (Date.now() - cached.ts < NATIVE_RSS_TTL_MS && Array.isArray(cached.items) && cached.items.length > 0) {
          return cached.items;
        }
      }
    } catch {
      // ignore storage errors
    }
  }

  const rawEntries: Array<{
    titleEn: string;
    descEn: string;
    link: string;
    img: string;
    category: 'tech' | 'world' | 'science';
    sourceLabel: string;
    level: CefrLevel;
  }> = [];

  await Promise.all(
    NATIVE_RSS_FEEDS.map(async (feed) => {
      try {
        const res = await LiravoHttp.fetchText({ url: feed.url });
        if (!res?.text || res.status >= 400) return;
        const doc = new DOMParser().parseFromString(res.text, 'text/xml');
        const items = Array.from(doc.querySelectorAll('item')).slice(0, 3);
        for (const item of items) {
          const titleEn = stripXmlTags(item.querySelector('title')?.textContent || '');
          const descEn = stripXmlTags(item.querySelector('description')?.textContent || '');
          const link = (item.querySelector('link')?.textContent || '').trim();
          const thumb =
            item.getElementsByTagName('media:thumbnail')[0]?.getAttribute('url') ||
            item.getElementsByTagName('media:content')[0]?.getAttribute('url') ||
            feed.fallbackImg;
          if (titleEn.length >= 12 && descEn.length >= 18) {
            rawEntries.push({
              titleEn,
              descEn,
              link,
              img: thumb.startsWith('http') ? thumb : feed.fallbackImg,
              category: feed.category,
              sourceLabel: feed.sourceLabel,
              level: feed.level,
            });
          }
        }
      } catch {
        // ignore single feed error
      }
    })
  );

  if (rawEntries.length === 0) return [];

  // Batch translate all titles + descriptions in 1 fast HTTPS call
  const batchLines: string[] = [];
  for (const e of rawEntries) {
    batchLines.push(e.titleEn);
    batchLines.push(e.descEn);
  }

  let translated: string[] = [];
  try {
    const url = new URL('https://translate.googleapis.com/translate_a/single');
    url.searchParams.set('client', 'gtx');
    url.searchParams.set('sl', 'en');
    url.searchParams.set('tl', 'tr');
    url.searchParams.set('dt', 't');
    url.searchParams.set('q', batchLines.join('\n'));
    const res = await fetch(url.toString(), { signal: AbortSignal.timeout(5500) });
    if (res.ok) {
      const data = (await res.json()) as Array<Array<[string, string]>>;
      const lines = data[0]
        .map((p) => p[0])
        .join('')
        .split('\n')
        .map((s) => s.trim());
      if (lines.length === batchLines.length) translated = lines;
    }
  } catch {
    // fallback to English text if translate unavailable
  }

  const podcasts: BilingualPodcast[] = rawEntries.map((entry, idx) => {
    const titleTr = translated[idx * 2] || entry.titleEn;
    const descTr = translated[idx * 2 + 1] || entry.descEn;
    const kp1 = extractKeyPhraseLocal(entry.titleEn);
    const kp2 = extractKeyPhraseLocal(entry.descEn);

    return {
      id: `native-rss-${entry.category}-${idx}-${entry.titleEn.slice(0, 18).replace(/\W+/g, '').toLowerCase()}`,
      lang: 'en',
      level: entry.level,
      title: titleTr,
      titleTarget: entry.titleEn,
      subtitle: `${entry.sourceLabel} · Canlı`,
      durationMin: 2,
      category: entry.category,
      isLiveNews: true,
      sourceLabel: entry.sourceLabel,
      sourceUrl: entry.link || undefined,
      publishedAt: 'Bugün',
      coverImage: entry.img,
      introTr: '',
      segments: [
        {
          id: `nrss-${idx}-1`,
          chapter: 'Manşet',
          targetText: entry.titleEn.endsWith('.') ? entry.titleEn : `${entry.titleEn}.`,
          turkishText: titleTr,
          keyPhrase: kp1,
          keyPhraseTr: titleTr.split(' ').slice(0, 4).join(' '),
          noteTr: `${entry.sourceLabel} canlı manşet.`,
        },
        {
          id: `nrss-${idx}-2`,
          chapter: 'Özet',
          targetText: entry.descEn,
          turkishText: descTr,
          keyPhrase: kp2,
          keyPhraseTr: descTr.split(' ').slice(0, 4).join(' '),
          noteTr: 'Güncel haber özeti.',
        },
      ],
    };
  });

  try {
    localStorage.setItem(NATIVE_RSS_CACHE_KEY, JSON.stringify({ ts: Date.now(), items: podcasts }));
  } catch {
    // ignore quota
  }

  return podcasts;
}
