import { Capacitor, registerPlugin } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import type { BilingualPodcast, PodcastCategory, PodcastSegment } from '../../shared/podcasts.js';
import { REAL_PHOTOS } from '../../shared/podcasts.js';
import {
  decodeHtmlEntities,
  extractBestPhotoUrl,
  formatRelativeTimeTr,
  isUntranslatedEcho,
  parseGoogleTranslateJson,
  parseMyMemoryJson,
  stripHtmlToSentences,
} from '../../shared/translationUtils.js';
import type { CefrLevel, LangCode } from '../../shared/types.js';

import type { PluginListenerHandle } from '@capacitor/core';

export interface NativeSpeechStep {
  text: string;
  lang: string;
  pauseAfterMs?: number;
}

export interface SpeechSegmentTelemetry {
  text: string;
  confidence: number; // 0.0 .. 1.0
  timestampSec: number;
  durationSec: number;
}

export interface SpeechFinalResult {
  transcript: string;
  segments: SpeechSegmentTelemetry[];
  durationSec: number;
  avgConfidence: number; // 0 .. 100
  wpm: number;
  pauseCount: number;
  source: 'native-ios' | 'web-speech';
}

export type NativeAudioEngine = 'studio-cloud' | 'studio-device' | 'system-fallback';

export interface NativeAudioStepEvent {
  stepIndex: number;
  totalSteps: number;
  lang: string;
  durationSec: number;
  engine?: NativeAudioEngine;
}

interface LiravoAudioPluginInterface {
  speakSteps(options: {
    steps: NativeSpeechStep[];
    voice: string;
    rate: number;
  }): Promise<{ completed: boolean }>;
  stop(): Promise<void>;
  clearCache(): Promise<{ clearedMb: number }>;
  addListener(
    eventName: 'audioStepStart',
    listenerFunc: (data: NativeAudioStepEvent) => void
  ): Promise<PluginListenerHandle>;
}

interface LiravoHttpPluginInterface {
  fetchText(options: { url: string }): Promise<{ text: string; status: number }>;
  postJson(options: {
    url: string;
    body: string;
    headers?: Record<string, string>;
    timeoutSec?: number;
  }): Promise<{ text: string; status: number }>;
}

interface LiravoSpeechPluginInterface {
  isAvailable(): Promise<{ available: boolean; authorized: boolean }>;
  startListening(options: {
    lang: string;
    contextualStrings?: string[];
    autoStopSilenceMs?: number;
  }): Promise<{ started: boolean; error?: string }>;
  stopListening(): Promise<void>;
  cancelListening(): Promise<void>;
  addListener(
    eventName: 'speechPartial',
    listenerFunc: (data: { transcript: string; segments?: SpeechSegmentTelemetry[] }) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'speechLevel',
    listenerFunc: (data: { level: number }) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'speechFinal',
    listenerFunc: (data: SpeechFinalResult) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'speechError',
    listenerFunc: (data: { message: string }) => void
  ): Promise<PluginListenerHandle>;
}

const LiravoAudio = registerPlugin<LiravoAudioPluginInterface>('LiravoAudio');
const LiravoHttp = registerPlugin<LiravoHttpPluginInterface>('LiravoHttp');
const LiravoSpeech = registerPlugin<LiravoSpeechPluginInterface>('LiravoSpeech');

export async function nativeStartSpeech(options: {
  lang: string;
  contextualStrings?: string[];
  autoStopSilenceMs?: number;
}): Promise<{ started: boolean; error?: string }> {
  if (!isNativeApp()) return { started: false, error: 'not-native' };
  try {
    return await LiravoSpeech.startListening(options);
  } catch (err) {
    return { started: false, error: String(err) };
  }
}

export function nativeStopSpeech(): void {
  if (!isNativeApp()) return;
  LiravoSpeech.stopListening().catch(() => undefined);
}

export function nativeCancelSpeech(): void {
  if (!isNativeApp()) return;
  LiravoSpeech.cancelListening().catch(() => undefined);
}

export async function subscribeNativeSpeech(handlers: {
  onPartial?: (transcript: string, segments: SpeechSegmentTelemetry[]) => void;
  onLevel?: (level: number) => void;
  onFinal?: (result: SpeechFinalResult) => void;
  onError?: (message: string) => void;
}): Promise<() => void> {
  if (!isNativeApp()) return () => undefined;
  const handles: PluginListenerHandle[] = [];
  try {
    if (handlers.onPartial) {
      handles.push(
        await LiravoSpeech.addListener('speechPartial', (d) =>
          handlers.onPartial?.(String(d?.transcript ?? ''), Array.isArray(d?.segments) ? d.segments : [])
        )
      );
    }
    if (handlers.onLevel) {
      handles.push(
        await LiravoSpeech.addListener('speechLevel', (d) =>
          handlers.onLevel?.(Number(d?.level ?? 0))
        )
      );
    }
    if (handlers.onFinal) {
      handles.push(
        await LiravoSpeech.addListener('speechFinal', (d) => handlers.onFinal?.(d))
      );
    }
    if (handlers.onError) {
      handles.push(
        await LiravoSpeech.addListener('speechError', (d) =>
          handlers.onError?.(String(d?.message ?? 'Konuşma tanıma hatası'))
        )
      );
    }
  } catch {
    // ignore listener errors
  }
  return () => {
    for (const h of handles) {
      h.remove().catch(() => undefined);
    }
  };
}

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

export async function nativeClearAudioCache(): Promise<number> {
  if (!isNativeApp()) return 0;
  try {
    const res = await LiravoAudio.clearCache();
    return Number(res?.clearedMb ?? 0);
  } catch {
    return 0;
  }
}

export async function subscribeNativeAudioStep(
  onStep: (ev: NativeAudioStepEvent) => void
): Promise<() => void> {
  if (!isNativeApp()) return () => undefined;
  try {
    const handle = await LiravoAudio.addListener('audioStepStart', (d) => onStep(d));
    return () => {
      handle.remove().catch(() => undefined);
    };
  } catch {
    return () => undefined;
  }
}

export function triggerLightHaptic(enabled = true): void {
  if (!enabled || !isNativeApp()) return;
  Haptics.impact({ style: ImpactStyle.Light }).catch(() => undefined);
}

/**
 * Speaks a sequence of bilingual steps natively via iOS AVSpeechSynthesizer / SherpaOnnx
 * (with background AVAudioSession support and offline neural Turkish voice).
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
 * CORS-free GET text helper:
 * - On native iOS/Android: uses Swift `LiravoHttp.fetchText` (`URLSession`, zero CORS issues).
 * - On desktop web: uses standard `fetch` with timeout.
 */
async function httpGetText(
  url: string,
  timeoutMs = 9000
): Promise<{ ok: boolean; status: number; text: string }> {
  if (isNativeApp()) {
    let timerId: number | undefined;
    try {
      const res = await Promise.race([
        LiravoHttp.fetchText({ url }),
        new Promise<never>((_, reject) => {
          timerId = window.setTimeout(() => reject(new Error('Native HTTP timeout')), timeoutMs);
        }),
      ]);
      const status = Number(res?.status ?? 0);
      const text = String(res?.text ?? '');
      return { ok: status >= 200 && status < 300 && text.length > 0, status, text };
    } catch {
      return { ok: false, status: 0, text: '' };
    } finally {
      if (timerId !== undefined) window.clearTimeout(timerId);
    }
  }

  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
    const text = await res.text();
    return { ok: res.ok && text.length > 0, status: res.status, text };
  } catch {
    return { ok: false, status: 0, text: '' };
  }
}

/**
 * Expanded built-in offline dictionary for instant Airplane Mode word lookup
 * across bundled stories, curated news, daily phrases, and classic literature.
 */
const OFFLINE_WORD_DICT: Record<string, string> = {
  young: 'genç',
  shepherd: 'çoban',
  boy: 'çocuk',
  watch: 'izlemek · kol saati, nöbet',
  watched: 'gözetledi, izledi',
  village: 'köy',
  villagers: 'köylüler',
  sheep: 'koyun',
  quiet: 'sessiz',
  green: 'yeşil',
  hill: 'tepe',
  every: 'her',
  day: 'gün',
  afternoon: 'öğleden sonra',
  grew: 'oldu, büyüdü',
  bored: 'sıkılmış',
  decided: 'karar verdi',
  play: 'oynamak',
  trick: 'oyun, şaka',
  ran: 'koştu',
  toward: 'doğru',
  shouted: 'bağırdı',
  shouting: 'bağırarak',
  wolf: 'kurt',
  help: 'yardım',
  farmers: 'çiftçiler',
  dropped: 'bıraktı, düşürdü',
  tools: 'aletler',
  rushed: 'koştu, acele etti',
  save: 'kurtarmak',
  flock: 'sürü',
  laughed: 'güldü',
  laughing: 'gülerek',
  real: 'gerçek',
  shadow: 'gölge',
  nobody: 'hiç kimse',
  believed: 'inandı',
  trust: 'güven',
  truth: 'gerçek, doğru',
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
  artificial: 'yapay',
  intelligence: 'zekâ',
  device: 'cihaz',
  phone: 'telefon',
  private: 'özel, gizli',
  data: 'veri',
  server: 'sunucu',
  servers: 'sunucular',
  planet: 'gezegen',
  atmosphere: 'atmosfer',
  star: 'yıldız',
  scientists: 'bilim insanları',
  astronomers: 'gökbilimciler',
  confirmed: 'doğruladı',
  retention: 'bağlılık, elde tutma',
  company: 'şirket',
  companies: 'şirketler',
  employee: 'çalışan',
  employees: 'çalışanlar',
  travel: 'seyahat',
  travelers: 'yolcular',
  train: 'tren',
  trains: 'trenler',
  city: 'şehir',
  cities: 'şehirler',
  alternative: 'alternatif',
  energy: 'enerji',
  solar: 'güneş enerjisi',
  battery: 'batarya, pil',
  climate: 'iklim',
  global: 'küresel',
  economy: 'ekonomi',
  market: 'piyasa, pazar',
  growth: 'büyüme',
  research: 'araştırma',
  study: 'çalışma, araştırma',
  report: 'rapor',
  reported: 'bildirdi',
  announced: 'duyurdu',
  launch: 'başlatmak, fırlatmak',
  launched: 'başlattı, piyasaya sürdü',
  build: 'inşa etmek, kurmak',
  create: 'oluşturmak',
  change: 'değişim, değiştirmek',
  faster: 'daha hızlı',
  higher: 'daha yüksek',
  lower: 'daha düşük',
  better: 'daha iyi',
  new: 'yeni',
  years: 'yıllar',
  people: 'insanlar',
  person: 'kişi',
  country: 'ülke',
  countries: 'ülkeler',
  government: 'hükûmet',
  public: 'kamu, halk',
  health: 'sağlık',
  food: 'yiyecek, gıda',
  house: 'ev',
  home: 'ev, yuva',
  friend: 'arkadaş',
  friends: 'arkadaşlar',
  family: 'aile',
  book: 'kitap',
  books: 'kitaplar',
  read: 'okumak',
  reading: 'okuma',
  write: 'yazmak',
  listen: 'dinlemek',
  speak: 'konuşmak',
  learn: 'öğrenmek',
  learning: 'öğrenme',
  language: 'dil',
  word: 'kelime',
  words: 'kelimeler',
  sentence: 'cümle',
  meaning: 'anlam',
  answer: 'cevap',
  problem: 'sorun',
  solution: 'çözüm',
  decision: 'karar',
  success: 'başarı',
  effort: 'çaba',
  memory: 'hafıza',
  journey: 'yolculuk',
  ocean: 'okyanus',
  river: 'nehir',
  island: 'ada',
  garden: 'bahçe',
  window: 'pencere',
  door: 'kapı',
  bridge: 'köprü',
  road: 'yol',
  station: 'istasyon',
  platform: 'peron',
  weather: 'hava durumu',
  summer: 'yaz',
  winter: 'kış',
  spring: 'ilkbahar',
  autumn: 'sonbahar',
  always: 'her zaman',
  never: 'asla',
  together: 'birlikte',
  alone: 'yalnız',
  suddenly: 'aniden',
  finally: 'sonunda',
  quickly: 'hızlıca',
  slowly: 'yavaşça',
  quietly: 'sessizce',
  carefully: 'dikkatlice',
  honest: 'dürüst',
  honesty: 'dürüstlük',
  brave: 'cesur',
  kind: 'nazik, tür',
  patient: 'sabırlı',
  wise: 'bilge',
  hope: 'umut',
  fear: 'korku',
  joy: 'neşe',
  peace: 'huzur, barış',
  danger: 'tehlike',
  safe: 'güvenli',
  strong: 'güçlü',
  weak: 'zayıf',
  bright: 'parlak',
  dark: 'karanlık',
  warm: 'sıcak, ılık',
  cold: 'soğuk',
  fresh: 'taze',
  clean: 'temiz',
  simple: 'basit',
  modern: 'modern',
  ancient: 'antik, kadim',
  secret: 'sır, gizli',
  reason: 'neden, sebep',
  result: 'sonuç',
  experience: 'deneyim',
  attention: 'dikkat',
  advice: 'tavsiye',
  remember: 'hatırlamak',
  forget: 'unutmak',
  understand: 'anlamak',
  believe: 'inanmak',
  discover: 'keşfetmek',
  explore: 'keşfetmek',
  improve: 'geliştirmek',
  protect: 'korumak',
  share: 'paylaşmak',
  return: 'dönmek',
  continue: 'devam etmek',
};

const clientTransCache = new Map<string, string>();

function normalizeQueryForTranslation(clean: string): { query: string; singleWord: boolean } {
  const singleWord = !/\s/.test(clean);
  if (!singleWord) return { query: clean, singleWord: false };
  const isAllCapsAcronym = clean.length >= 2 && clean === clean.toUpperCase() && /[A-Z]/.test(clean);
  return {
    query: isAllCapsAcronym ? clean : clean.toLowerCase(),
    singleWord: true,
  };
}

/**
 * Translates a word or phrase cleanly on both desktop server and standalone iOS:
 * 1. Desktop web: tries local `/api/translate-word` first (rejecting untranslated echoes).
 * 2. Native iOS / fallback: CORS-free `LiravoHttp` -> Google Translate (`dt=t&dt=bd`) -> MyMemory API.
 * 3. Airplane Mode fallback: expanded built-in offline dictionary.
 * Never caches or returns an untranslated English-to-English echo (returns '' when unavailable).
 */
export async function translateTextSmart(
  text: string,
  sl: string,
  tl = 'tr'
): Promise<string> {
  const clean = text.trim();
  if (!clean) return '';
  if (sl.toLowerCase() === tl.toLowerCase()) return clean;

  const key = `${sl.toLowerCase()}:${tl.toLowerCase()}:${clean.toLowerCase()}`;
  const cached = clientTransCache.get(key);
  if (cached) return cached;

  const { query, singleWord } = normalizeQueryForTranslation(clean);

  if (!isNativeApp()) {
    try {
      const res = await fetch(
        `/api/translate-word?sl=${encodeURIComponent(sl)}&tl=${encodeURIComponent(tl)}&q=${encodeURIComponent(query)}`,
        { signal: AbortSignal.timeout(5000) }
      );
      if (res.ok) {
        const data = (await res.json()) as { translation?: string };
        const candidate = (data.translation ?? '').trim();
        if (candidate && !isUntranslatedEcho(clean, candidate, sl, tl)) {
          clientTransCache.set(key, candidate);
          return candidate;
        }
      }
    } catch {
      // fall through to direct CORS-free / fallback translators
    }
  }

  // 1. Primary online: Google Translate with dt=t + dt=bd (bilingual dictionary for single words)
  try {
    const url = new URL('https://translate.googleapis.com/translate_a/single');
    url.searchParams.set('client', 'gtx');
    url.searchParams.set('sl', sl);
    url.searchParams.set('tl', tl);
    url.searchParams.set('dt', 't');
    if (singleWord) url.searchParams.append('dt', 'bd');
    url.searchParams.set('q', query);

    const res = await httpGetText(url.toString(), 6000);
    if (res.ok) {
      const parsed = parseGoogleTranslateJson(res.text, clean, sl, tl, singleWord);
      if (parsed) {
        clientTransCache.set(key, parsed);
        return parsed;
      }
    }
  } catch {
    // try MyMemory fallback
  }

  // 2. Secondary online fallback: MyMemory free translation API
  try {
    const mmUrl = new URL('https://api.mymemory.translated.net/get');
    mmUrl.searchParams.set('q', query);
    mmUrl.searchParams.set('langpair', `${sl}|${tl}`);
    const res = await httpGetText(mmUrl.toString(), 6000);
    if (res.ok) {
      const parsed = parseMyMemoryJson(res.text, clean, sl, tl);
      if (parsed) {
        clientTransCache.set(key, parsed);
        return parsed;
      }
    }
  } catch {
    // offline fallback
  }

  // 3. Offline Airplane Mode dictionary
  if (sl.toLowerCase() === 'en' && tl.toLowerCase() === 'tr') {
    const dictHit = OFFLINE_WORD_DICT[clean.toLowerCase()];
    if (dictHit) return dictHit;
  }

  return '';
}

/**
 * Translates an array of lines reliably in chunks via CORS-free `httpGetText` on iOS,
 * recovering shifted line counts via ` ||| ` separator and per-line fallback.
 */
async function translateBatchSmart(lines: string[], sl: string, tl = 'tr'): Promise<string[]> {
  if (lines.length === 0) return [];
  const results = new Array<string>(lines.length).fill('');
  const CHUNK_SIZE = 14;

  for (let offset = 0; offset < lines.length; offset += CHUNK_SIZE) {
    const chunk = lines.slice(offset, offset + CHUNK_SIZE);

    let chunkTranslated: string[] | null = null;
    try {
      const url = new URL('https://translate.googleapis.com/translate_a/single');
      url.searchParams.set('client', 'gtx');
      url.searchParams.set('sl', sl);
      url.searchParams.set('tl', tl);
      url.searchParams.set('dt', 't');
      url.searchParams.set('q', chunk.join('\n'));
      const res = await httpGetText(url.toString(), 8000);
      if (res.ok) {
        const parsed = JSON.parse(res.text) as Array<Array<[string, string]>>;
        const split = (parsed[0] ?? [])
          .map((p) => p[0])
          .join('')
          .split('\n')
          .map((s) => s.trim());
        if (split.length === chunk.length) {
          chunkTranslated = split;
        }
      }
    } catch {
      // try delimiter fallback
    }

    if (!chunkTranslated) {
      try {
        const url = new URL('https://translate.googleapis.com/translate_a/single');
        url.searchParams.set('client', 'gtx');
        url.searchParams.set('sl', sl);
        url.searchParams.set('tl', tl);
        url.searchParams.set('dt', 't');
        url.searchParams.set('q', chunk.join(' ||| '));
        const res = await httpGetText(url.toString(), 8000);
        if (res.ok) {
          const parsed = JSON.parse(res.text) as Array<Array<[string, string]>>;
          const split = (parsed[0] ?? [])
            .map((p) => p[0])
            .join('')
            .split(/\s*\|\|\|\s*/)
            .map((s) => s.trim());
          if (split.length === chunk.length) {
            chunkTranslated = split;
          }
        }
      } catch {
        // fall through to individual lines
      }
    }

    const missingIndices: number[] = [];
    for (let i = 0; i < chunk.length; i++) {
      const candidate = chunkTranslated?.[i] ?? '';
      if (candidate && !isUntranslatedEcho(chunk[i], candidate, sl, tl)) {
        results[offset + i] = candidate;
      } else {
        missingIndices.push(i);
      }
    }

    // Retry missing/echoed lines individually with capped concurrency
    if (missingIndices.length > 0) {
      const CONCURRENCY = 4;
      let cursor = 0;
      await Promise.all(
        Array.from({ length: Math.min(CONCURRENCY, missingIndices.length) }, async () => {
          while (cursor < missingIndices.length) {
            const idx = missingIndices[cursor++];
            const tr = await translateTextSmart(chunk[idx], sl, tl);
            if (tr && !isUntranslatedEcho(chunk[idx], tr, sl, tl)) {
              results[offset + idx] = tr;
            }
          }
        })
      );
    }
  }

  return results;
}

function extractKeyPhraseLocal(sentence: string): string {
  const words = sentence
    .replace(/[^a-zA-Z0-9\u00C0-\u024F\s'-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2);
  if (words.length <= 3) return words.join(' ') || sentence.slice(0, 28);
  const start = Math.min(words.length - 3, Math.max(0, Math.floor(words.length / 3)));
  return words.slice(start, start + 3).join(' ');
}

/**
 * Imports any user-pasted text into a bilingual podcast episode on BOTH
 * desktop server (`/api/import-text`) and standalone iOS (100% client-side + CORS-free translate).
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
  const translatedLines = await translateBatchSmart(batchLines, params.lang, 'tr');

  const titleTr = translatedLines[0] || (await translateTextSmart(rawTitle, params.lang, 'tr')) || rawTitle;
  const segments: PodcastSegment[] = sentences.map((sentence, idx) => ({
    id: `imp-${Date.now()}-${idx}`,
    chapter: `Bölüm ${idx + 1}`,
    targetText: sentence,
    turkishText: translatedLines[1 + idx] || 'Çeviri çevrimdışı modda hazır değil.',
    keyPhrase: keyPhrases[idx],
    keyPhraseTr: translatedLines[1 + sentences.length + idx] || '',
    noteTr: '',
  }));

  return {
    id: `imported-${Date.now()}`,
    lang: params.lang,
    level: params.level,
    title: titleTr,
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

const LEGACY_NATIVE_RSS_CACHE_KEY = 'liravo_native_rss_v1';
const NATIVE_RSS_CACHE_PREFIX = 'liravo_native_rss_v2_';
const NATIVE_RSS_TTL_MS = 15 * 60_000;

interface NativeFeedConfig {
  id: string;
  url: string;
  category: PodcastCategory;
  sourceLabel: string;
  fallbackImg: string;
  level: CefrLevel;
  maxArticles: number;
}

const NATIVE_RSS_FEEDS_BY_LANG: Record<LangCode, NativeFeedConfig[]> = {
  en: [
    {
      id: 'guardian-tech',
      url: 'https://www.theguardian.com/technology/rss',
      category: 'tech',
      sourceLabel: 'The Guardian · Teknoloji',
      fallbackImg: REAL_PHOTOS.city,
      level: 'B2',
      maxArticles: 3,
    },
    {
      id: 'bbc-tech',
      url: 'https://feeds.bbci.co.uk/news/technology/rss.xml',
      category: 'tech',
      sourceLabel: 'BBC Technology',
      fallbackImg: REAL_PHOTOS.city,
      level: 'B1',
      maxArticles: 3,
    },
    {
      id: 'bbc-world',
      url: 'https://feeds.bbci.co.uk/news/world/rss.xml',
      category: 'world',
      sourceLabel: 'BBC World',
      fallbackImg: REAL_PHOTOS.kyoto,
      level: 'B1',
      maxArticles: 3,
    },
    {
      id: 'bbc-science',
      url: 'https://feeds.bbci.co.uk/news/science_and_environment/rss.xml',
      category: 'science',
      sourceLabel: 'BBC Science',
      fallbackImg: REAL_PHOTOS.space,
      level: 'B1',
      maxArticles: 3,
    },
    {
      id: 'bbc-business',
      url: 'https://feeds.bbci.co.uk/news/business/rss.xml',
      category: 'business',
      sourceLabel: 'BBC Business',
      fallbackImg: REAL_PHOTOS.city,
      level: 'B2',
      maxArticles: 2,
    },
    {
      id: 'guardian-culture',
      url: 'https://www.theguardian.com/culture/rss',
      category: 'culture',
      sourceLabel: 'The Guardian · Kültür',
      fallbackImg: REAL_PHOTOS.library,
      level: 'B2',
      maxArticles: 2,
    },
    {
      id: 'guardian-sport',
      url: 'https://www.theguardian.com/sport/rss',
      category: 'sport',
      sourceLabel: 'The Guardian · Spor',
      fallbackImg: REAL_PHOTOS.city,
      level: 'B1',
      maxArticles: 2,
    },
  ],
  es: [
    {
      id: 'bbc-mundo',
      url: 'https://feeds.bbci.co.uk/mundo/rss.xml',
      category: 'world',
      sourceLabel: 'BBC Mundo',
      fallbackImg: REAL_PHOTOS.city,
      level: 'B1',
      maxArticles: 6,
    },
  ],
  de: [
    {
      id: 'dw-deutsch',
      url: 'https://rss.dw.com/xml/rss-de-all',
      category: 'world',
      sourceLabel: 'DW Deutsch',
      fallbackImg: REAL_PHOTOS.city,
      level: 'B1',
      maxArticles: 6,
    },
  ],
  ja: [
    {
      id: 'nhk-news',
      url: 'https://www3.nhk.or.jp/rss/news/cat0.xml',
      category: 'world',
      sourceLabel: 'NHK News',
      fallbackImg: REAL_PHOTOS.kyoto,
      level: 'B1',
      maxArticles: 6,
    },
  ],
};

function buildLiveDailyBriefingNative(articles: BilingualPodcast[]): BilingualPodcast | null {
  const picks = articles.filter((a) => ['tech', 'world', 'science'].includes(a.category)).slice(0, 8);
  if (picks.length < 3) return null;

  const segments: PodcastSegment[] = [];
  picks.forEach((art, idx) => {
    const headline = art.segments[0];
    const lead = art.segments[1];
    if (headline) {
      segments.push({
        ...headline,
        id: `live-brief-${idx}-h`,
        chapter: `${idx + 1}. ${art.sourceLabel}`,
      });
    }
    if (lead) {
      segments.push({
        ...lead,
        id: `live-brief-${idx}-b`,
        chapter: `${idx + 1}. ${art.sourceLabel} · Detay`,
      });
    }
  });

  return {
    id: 'live-daily-audio-briefing',
    lang: 'en',
    level: 'B1',
    title: 'Günün Sesli Teknoloji & Dünya Bülteni',
    titleTarget: 'Today’s Global & Tech Briefing',
    subtitle: `${picks.length} güncel BBC ve The Guardian haberinden kesintisiz çevirili sesli bülten`,
    durationMin: Math.max(8, Math.round(segments.length * 0.85)),
    category: 'tech',
    isLiveNews: true,
    isBriefing: true,
    sourceLabel: 'BBC & The Guardian',
    publishedAt: 'Canlı Bülten',
    coverImage: picks[0].coverImage,
    introTr: 'Bugünün öne çıkan teknoloji, bilim ve dünya haberleri.',
    segments,
  };
}

/**
 * Fetches live multi-desk RSS feeds directly from iOS via native URLSession (`LiravoHttp`)
 * with zero CORS errors, translates headlines, paragraphs & key phrases cleanly to Turkish,
 * builds a live Daily Audio Briefing (for EN), and caches results for 15 minutes.
 */
export async function fetchLiveRssNewsNative(
  lang: LangCode = 'en',
  forceRefresh = false
): Promise<BilingualPodcast[]> {
  if (!isNativeApp()) return [];

  try {
    localStorage.removeItem(LEGACY_NATIVE_RSS_CACHE_KEY);
  } catch {
    // ignore
  }

  const cacheKey = `${NATIVE_RSS_CACHE_PREFIX}${lang}`;
  if (!forceRefresh) {
    try {
      const raw = localStorage.getItem(cacheKey);
      if (raw) {
        const cached = JSON.parse(raw) as { ts: number; items: BilingualPodcast[] };
        if (
          Date.now() - cached.ts < NATIVE_RSS_TTL_MS &&
          Array.isArray(cached.items) &&
          cached.items.length > 0
        ) {
          return cached.items;
        }
      }
    } catch {
      // ignore storage errors
    }
  }

  const feeds = NATIVE_RSS_FEEDS_BY_LANG[lang] ?? [];
  if (feeds.length === 0) return [];

  interface ParsedFeedItem {
    desk: NativeFeedConfig;
    idx: number;
    rawTitle: string;
    sentences: string[];
    keyPhrases: string[];
    link: string;
    img: string;
    publishedAt: string;
  }

  const perDeskLists = await Promise.all(
    feeds.map(async (desk): Promise<ParsedFeedItem[]> => {
      try {
        const res = await httpGetText(desk.url, 9000);
        if (!res.ok) return [];

        const rawBlocks = [...res.text.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)]
          .slice(0, desk.maxArticles)
          .map((m) => m[1]);

        const out: ParsedFeedItem[] = [];
        for (let idx = 0; idx < rawBlocks.length; idx++) {
          const block = rawBlocks[idx];
          const titleM = block.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
          const descM = block.match(/<description[^>]*>([\s\S]*?)<\/description>/i);
          const linkM = block.match(/<link[^>]*>([\s\S]*?)<\/link>/i);
          const dateM = block.match(/<pubDate[^>]*>([\s\S]*?)<\/pubDate>/i);

          const rawTitle = titleM ? decodeHtmlEntities(titleM[1]) : '';
          if (!rawTitle || rawTitle.length < 6) continue;

          const titleSentence = /[.!?。！？]$/.test(rawTitle) ? rawTitle : `${rawTitle}.`;
          const bodySentences = descM ? stripHtmlToSentences(descM[1], 5) : [];
          const sentences = [titleSentence, ...bodySentences.filter((s) => s !== titleSentence)].slice(
            0,
            6
          );
          if (sentences.length === 0) continue;

          const keyPhrases = sentences.map((s) => extractKeyPhraseLocal(s));
          out.push({
            desk,
            idx,
            rawTitle,
            sentences,
            keyPhrases,
            link: linkM ? decodeHtmlEntities(linkM[1]) : '',
            img: extractBestPhotoUrl(block, desk.fallbackImg),
            publishedAt: dateM ? formatRelativeTimeTr(decodeHtmlEntities(dateM[1])) : 'Bugün',
          });
        }
        return out;
      } catch {
        return [];
      }
    })
  );

  // Interleave items across desks so categories stay diverse in "Tümü"
  const interleaved: ParsedFeedItem[] = [];
  const maxLen = Math.max(0, ...perDeskLists.map((list) => list.length));
  for (let i = 0; i < maxLen; i++) {
    for (const list of perDeskLists) {
      if (list[i]) interleaved.push(list[i]);
    }
  }

  if (interleaved.length === 0) return [];

  // Flatten sentences + key phrases for chunked CORS-free translation
  const allLines: string[] = [];
  const offsets: Array<{ sentStart: number; sentCount: number; kpStart: number }> = [];
  for (const item of interleaved) {
    const sentStart = allLines.length;
    allLines.push(...item.sentences);
    const kpStart = allLines.length;
    allLines.push(...item.keyPhrases);
    offsets.push({ sentStart, sentCount: item.sentences.length, kpStart });
  }

  const translatedAll = await translateBatchSmart(allLines, lang, 'tr');

  const podcasts: BilingualPodcast[] = [];
  for (let i = 0; i < interleaved.length; i++) {
    const item = interleaved[i];
    const { sentStart, sentCount, kpStart } = offsets[i];
    const sentTr = translatedAll.slice(sentStart, sentStart + sentCount);
    const kpTr = translatedAll.slice(kpStart, kpStart + sentCount);

    const rawTitleTr = (sentTr[0] ?? '').replace(/\.$/, '').trim();
    // Skip articles whose headline completely failed to translate (avoid English-to-English cards)
    if (!rawTitleTr || isUntranslatedEcho(item.rawTitle, rawTitleTr, lang, 'tr')) {
      continue;
    }

    const segments: PodcastSegment[] = item.sentences.map((targetText, sIdx) => {
      const trText = (sentTr[sIdx] ?? '').trim();
      const kpTextTr = (kpTr[sIdx] ?? '').trim();
      return {
        id: `nrss-${item.desk.id}-${item.idx}-s${sIdx}`,
        chapter: sIdx === 0 ? 'Manşet' : `Paragraf ${sIdx}`,
        targetText,
        turkishText: trText || rawTitleTr,
        keyPhrase: item.keyPhrases[sIdx],
        keyPhraseTr: kpTextTr || (trText ? trText.split(' ').slice(0, 4).join(' ') : ''),
        noteTr: `${item.desk.sourceLabel} güncel haber metni.`,
      };
    });

    podcasts.push({
      id: `native-rss-${item.desk.id}-${item.idx}-${item.rawTitle
        .slice(0, 18)
        .replace(/\W+/g, '')
        .toLowerCase()}`,
      lang,
      level: item.desk.level,
      title: rawTitleTr,
      titleTarget: item.rawTitle,
      subtitle: (sentTr[1] || '').trim() || `${item.desk.sourceLabel} · ${item.publishedAt}`,
      durationMin: Math.max(2, Math.round(segments.length * 0.9)),
      category: item.desk.category,
      isLiveNews: true,
      sourceLabel: item.desk.sourceLabel,
      sourceUrl: item.link || undefined,
      publishedAt: item.publishedAt,
      coverImage: item.img,
      introTr: `${item.desk.sourceLabel} güncel haber metni.`,
      segments,
    });
  }

  if (podcasts.length === 0) return [];

  const finalItems =
    lang === 'en'
      ? (() => {
          const briefing = buildLiveDailyBriefingNative(podcasts);
          return briefing ? [briefing, ...podcasts] : podcasts;
        })()
      : podcasts;

  try {
    localStorage.setItem(cacheKey, JSON.stringify({ ts: Date.now(), items: finalItems }));
  } catch {
    // ignore quota
  }

  return finalItems;
}
