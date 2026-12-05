import type { BilingualPodcast, PodcastCategory, PodcastSegment } from '../shared/podcasts.js';
import { REAL_PHOTOS } from '../shared/podcasts.js';
import {
  isUntranslatedEcho,
  parseGoogleTranslateJson,
  parseMyMemoryJson,
} from '../shared/translationUtils.js';

interface NewsDeskConfig {
  id: string;
  url: string;
  sourceLabel: string;
  category: PodcastCategory;
  level: 'B1' | 'B2';
  maxArticles: number;
  fallbackPhoto: string;
}

/**
 * Legal public RSS feeds from top global newsrooms, all providing real editorial photography
 * and authentic journalism excerpts with transparent source attribution links.
 */
const NEWS_DESKS: NewsDeskConfig[] = [
  {
    id: 'guardian-tech',
    url: 'https://www.theguardian.com/technology/rss',
    sourceLabel: 'The Guardian · Teknoloji',
    category: 'tech',
    level: 'B2',
    maxArticles: 4,
    fallbackPhoto: REAL_PHOTOS.city,
  },
  {
    id: 'bbc-tech',
    url: 'https://feeds.bbci.co.uk/news/technology/rss.xml',
    sourceLabel: 'BBC Technology',
    category: 'tech',
    level: 'B1',
    maxArticles: 4,
    fallbackPhoto: REAL_PHOTOS.city,
  },
  {
    id: 'bbc-world',
    url: 'https://feeds.bbci.co.uk/news/world/rss.xml',
    sourceLabel: 'BBC World',
    category: 'world',
    level: 'B1',
    maxArticles: 4,
    fallbackPhoto: REAL_PHOTOS.city,
  },
  {
    id: 'bbc-science',
    url: 'https://feeds.bbci.co.uk/news/science_and_environment/rss.xml',
    sourceLabel: 'BBC Science',
    category: 'science',
    level: 'B1',
    maxArticles: 4,
    fallbackPhoto: REAL_PHOTOS.space,
  },
  {
    id: 'bbc-business',
    url: 'https://feeds.bbci.co.uk/news/business/rss.xml',
    sourceLabel: 'BBC Business',
    category: 'business',
    level: 'B2',
    maxArticles: 3,
    fallbackPhoto: REAL_PHOTOS.city,
  },
  {
    id: 'guardian-culture',
    url: 'https://www.theguardian.com/culture/rss',
    sourceLabel: 'The Guardian · Kültür',
    category: 'culture',
    level: 'B2',
    maxArticles: 3,
    fallbackPhoto: REAL_PHOTOS.library,
  },
  {
    id: 'guardian-sport',
    url: 'https://www.theguardian.com/sport/rss',
    sourceLabel: 'The Guardian · Spor',
    category: 'sport',
    level: 'B1',
    maxArticles: 3,
    fallbackPhoto: REAL_PHOTOS.city,
  },
];

let cachedLiveNews: { fetchedAt: number; articles: BilingualPodcast[] } | null = null;
let refreshInFlight: Promise<BilingualPodcast[]> | null = null;
const CACHE_TTL_MS = 20 * 60 * 1000;
const wordTranslationCache = new Map<string, string>();

function decodeEntities(raw: string): string {
  return raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#8217;|&#039;|&apos;/g, "'")
    .replace(/&#8216;/g, "'")
    .replace(/&#8220;|&#8221;/g, '"')
    .replace(/&#8211;|&#8212;/g, '—')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripHtmlToSentences(rawHtml: string): string[] {
  const decoded = decodeEntities(rawHtml)
    .replace(/Continue reading\.\.\./gi, '')
    .replace(/<\/p>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+\n/g, '\n')
    .replace(/\n+/g, '\n')
    .trim();

  const out: string[] = [];
  for (const para of decoded.split('\n')) {
    const clean = para.replace(/\s+/g, ' ').trim();
    if (clean.length < 24) continue;
    // Split long paragraphs into crisp, listenable sentences
    const parts = clean.split(/(?<=[.!?])\s+(?=[A-Z"“'])/);
    for (const part of parts) {
      const s = part.trim();
      if (s.length >= 20 && out.length < 7) {
        out.push(s.endsWith('.') || s.endsWith('?') || s.endsWith('!') ? s : `${s}.`);
      }
    }
  }
  return out;
}

function extractBestPhotoUrl(itemBlock: string, fallback: string): string {
  // Prefer highest-width Guardian media:content or HD BBC 800px thumbnail
  const mediaMatches = [...itemBlock.matchAll(/media:content[^>]+url=["']([^"']+)["']/gi)].map((m) =>
    m[1].replace(/&amp;/g, '&')
  );
  if (mediaMatches.length > 0) {
    // Guardian puts widest (700px) last
    return mediaMatches[mediaMatches.length - 1];
  }
  const thumbMatch = itemBlock.match(/media:thumbnail[^>]+url=["']([^"']+)["']/i);
  if (thumbMatch) {
    return thumbMatch[1].replace(/&amp;/g, '&').replace('/240/', '/800/');
  }
  return fallback;
}

function formatRelativeTimeTr(pubDateStr: string): string {
  const ts = Date.parse(pubDateStr);
  if (!Number.isFinite(ts)) return 'Bugün';
  const diffMin = Math.max(1, Math.round((Date.now() - ts) / 60_000));
  if (diffMin < 60) return `${diffMin} dk önce`;
  const diffHours = Math.round(diffMin / 60);
  if (diffHours < 24) return `${diffHours} sa önce`;
  const diffDays = Math.round(diffHours / 24);
  return `${diffDays} gün önce`;
}

function extractKeyPhrase(sentence: string): string {
  const words = sentence
    .replace(/[^a-zA-Z0-9\s'-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2);
  if (words.length <= 3) return words.join(' ') || sentence.slice(0, 28);
  const start = Math.min(words.length - 3, Math.max(0, Math.floor(words.length / 3)));
  return words.slice(start, start + 3).join(' ');
}

export async function translateText(
  text: string,
  sl = 'en',
  tl = 'tr'
): Promise<string> {
  const clean = text.trim();
  if (!clean) return '';
  if (sl.toLowerCase() === tl.toLowerCase()) return clean;

  const cacheKey = `${sl.toLowerCase()}:${tl.toLowerCase()}:${clean.toLowerCase()}`;
  const cached = wordTranslationCache.get(cacheKey);
  if (cached) return cached;

  const singleWord = !/\s/.test(clean);
  const isAllCapsAcronym = clean.length >= 2 && clean === clean.toUpperCase() && /[A-Z]/.test(clean);
  const query = singleWord && !isAllCapsAcronym ? clean.toLowerCase() : clean;

  try {
    const url = new URL('https://translate.googleapis.com/translate_a/single');
    url.searchParams.set('client', 'gtx');
    url.searchParams.set('sl', sl);
    url.searchParams.set('tl', tl);
    url.searchParams.set('dt', 't');
    if (singleWord) url.searchParams.append('dt', 'bd');
    url.searchParams.set('q', query);

    const res = await fetch(url, { signal: AbortSignal.timeout(5500) });
    if (res.ok) {
      const raw = await res.text();
      const parsed = parseGoogleTranslateJson(raw, clean, sl, tl, singleWord);
      if (parsed) {
        wordTranslationCache.set(cacheKey, parsed);
        return parsed;
      }
    }
  } catch {
    // try MyMemory fallback
  }

  try {
    const mmUrl = new URL('https://api.mymemory.translated.net/get');
    mmUrl.searchParams.set('q', query);
    mmUrl.searchParams.set('langpair', `${sl}|${tl}`);
    const res = await fetch(mmUrl, { signal: AbortSignal.timeout(5500) });
    if (res.ok) {
      const raw = await res.text();
      const parsed = parseMyMemoryJson(raw, clean, sl, tl);
      if (parsed) {
        wordTranslationCache.set(cacheKey, parsed);
        return parsed;
      }
    }
  } catch {
    // ignore transient failures
  }

  return '';
}

async function translateBatch(lines: string[], sl = 'en', tl = 'tr'): Promise<string[]> {
  if (lines.length === 0) return [];
  const sep = ' ||| ';
  try {
    const joined = lines.join('\n');
    const url = new URL('https://translate.googleapis.com/translate_a/single');
    url.searchParams.set('client', 'gtx');
    url.searchParams.set('sl', sl);
    url.searchParams.set('tl', tl);
    url.searchParams.set('dt', 't');
    url.searchParams.set('q', joined);

    const res = await fetch(url, { signal: AbortSignal.timeout(7000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as Array<Array<[string, string]>>;
    const fullTr = data[0].map((part) => part[0]).join('');
    const split = fullTr.split('\n').map((s) => s.trim());
    if (split.length === lines.length) {
      return split;
    }
    // Fallback separator attempt if newline count shifted
    const joinedSep = lines.join(sep);
    url.searchParams.set('q', joinedSep);
    const res2 = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (res2.ok) {
      const data2 = (await res2.json()) as Array<Array<[string, string]>>;
      const split2 = data2[0].map((p) => p[0]).join('').split(/\s*\|\|\|\s*/);
      if (split2.length === lines.length) return split2.map((s) => s.trim());
    }
  } catch {
    // fall through
  }
  return Promise.all(lines.map((l) => translateText(l, sl, tl)));
}

async function fetchDeskArticles(desk: NewsDeskConfig): Promise<BilingualPodcast[]> {
  try {
    const res = await fetch(desk.url, {
      headers: { 'User-Agent': 'SarmalNews/3.0' },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return [];
    const xml = await res.text();
    const rawBlocks = [...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)]
      .slice(0, desk.maxArticles)
      .map((m) => m[1]);

    const parsed = rawBlocks
      .map((block, idx) => {
        const titleM = block.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
        const descM = block.match(/<description[^>]*>([\s\S]*?)<\/description>/i);
        const linkM = block.match(/<link[^>]*>([\s\S]*?)<\/link>/i);
        const dateM = block.match(/<pubDate[^>]*>([\s\S]*?)<\/pubDate>/i);

        const rawTitle = titleM ? decodeEntities(titleM[1]) : '';
        if (!rawTitle || rawTitle.length < 15) return null;

        const titleEn = rawTitle.endsWith('.') || rawTitle.endsWith('?') ? rawTitle : `${rawTitle}.`;
        const bodySentences = descM ? stripHtmlToSentences(descM[1]) : [];
        const allEn = [titleEn, ...bodySentences.filter((s) => s !== titleEn)].slice(0, 6);

        return {
          idx,
          rawTitle,
          allEn,
          photo: extractBestPhotoUrl(block, desk.fallbackPhoto),
          link: linkM ? decodeEntities(linkM[1]) : undefined,
          publishedAt: dateM ? formatRelativeTimeTr(dateM[1]) : 'Bugün',
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    if (parsed.length === 0) return [];

    // Translate all sentences of this desk in a single fast batch!
    const flatEn: string[] = [];
    const offsets: Array<{ start: number; count: number }> = [];
    for (const p of parsed) {
      offsets.push({ start: flatEn.length, count: p.allEn.length });
      flatEn.push(...p.allEn);
    }

    const flatTr = await translateBatch(flatEn, 'en', 'tr');

    return parsed.map((item, i) => {
      const { start, count } = offsets[i];
      const trSlice = flatTr.slice(start, start + count);
      const titleTr = (trSlice[0] || item.rawTitle).replace(/\.$/, '');
      const segments: PodcastSegment[] = item.allEn.map((enText, sIdx) => ({
        id: `${desk.id}-${item.idx}-s${sIdx}`,
        chapter: sIdx === 0 ? 'Manşet' : `Paragraf ${sIdx}`,
        targetText: enText,
        turkishText: trSlice[sIdx] || enText,
        keyPhrase: extractKeyPhrase(enText),
        keyPhraseTr: trSlice[sIdx] ? trSlice[sIdx].slice(0, 64) : '',
        noteTr: `${desk.sourceLabel} gerçek haber metninden kesit.`,
      }));

      return {
        id: `news-${desk.id}-${item.idx}`,
        lang: 'en',
        level: desk.level,
        title: titleTr,
        titleTarget: item.rawTitle,
        subtitle: trSlice[1] || `${desk.sourceLabel} · ${item.publishedAt}`,
        durationMin: Math.max(2, Math.round(segments.length * 0.9)),
        category: desk.category,
        isLiveNews: true,
        sourceLabel: desk.sourceLabel,
        sourceUrl: item.link,
        publishedAt: item.publishedAt,
        coverImage: item.photo,
        introTr: `${desk.sourceLabel} güncel haber metni.`,
        segments,
      };
    });
  } catch {
    return [];
  }
}

/**
 * Builds an automatic daily continuous audio briefing (14+ sentences) stitching top headlines
 * from Tech, World & Science into a long hands-free podcast like NYT The Daily / Economist Espresso!
 */
function buildDailyBriefing(articles: BilingualPodcast[]): BilingualPodcast | null {
  const picks = articles.filter((a) => ['tech', 'world', 'science'].includes(a.category)).slice(0, 8);
  if (picks.length < 3) return null;

  const segments: PodcastSegment[] = [];
  picks.forEach((art, idx) => {
    const headline = art.segments[0];
    const lead = art.segments[1];
    if (headline) {
      segments.push({
        ...headline,
        id: `brief-${idx}-h`,
        chapter: `${idx + 1}. ${art.sourceLabel}`,
      });
    }
    if (lead) {
      segments.push({
        ...lead,
        id: `brief-${idx}-b`,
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
    durationMin: Math.max(10, Math.round(segments.length * 0.85)),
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

async function refreshNewsCache(): Promise<BilingualPodcast[]> {
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = (async () => {
    try {
      const settled = await Promise.all(NEWS_DESKS.map((d) => fetchDeskArticles(d)));
      const interleaved: BilingualPodcast[] = [];
      const maxLen = Math.max(0, ...settled.map((list) => list.length));
      for (let i = 0; i < maxLen; i++) {
        for (const list of settled) {
          if (list[i]) interleaved.push(list[i]);
        }
      }

      const briefing = buildDailyBriefing(interleaved);
      const result = briefing ? [briefing, ...interleaved] : interleaved;

      if (result.length > 0) {
        cachedLiveNews = { fetchedAt: Date.now(), articles: result };
      }
      return result;
    } finally {
      refreshInFlight = null;
    }
  })();
  return refreshInFlight;
}

/**
 * Stale-While-Revalidate live news fetcher:
 * - Returns cached articles instantaneously (< 2ms!) if available.
 * - Triggers silent background refresh when stale so the UI NEVER hangs!
 */
export async function getLiveNewsPodcasts(forceRefresh = false): Promise<BilingualPodcast[]> {
  if (cachedLiveNews && !forceRefresh) {
    const isStale = Date.now() - cachedLiveNews.fetchedAt >= CACHE_TTL_MS;
    if (isStale) {
      refreshNewsCache().catch(() => undefined);
    }
    return cachedLiveNews.articles;
  }
  return refreshNewsCache();
}

export function prewarmLiveNewsInBackground() {
  refreshNewsCache().catch(() => undefined);
}

/**
 * LingQ / Readlang-style Instant Custom Text Importer:
 * Splits any user-pasted article, story, or YouTube transcript into crisp bilingual segments
 * with automatic Turkish sentence & key-phrase translation, ready for studio GPU audio playback.
 */
export async function buildImportedBilingualPodcast(params: {
  title?: string;
  text: string;
  lang?: 'en' | 'es' | 'de' | 'ja';
  level?: 'A1' | 'A2' | 'B1' | 'B2';
}): Promise<BilingualPodcast> {
  const lang = params.lang ?? 'en';
  const level = params.level ?? 'B1';
  const raw = params.text.replace(/\r\n/g, '\n').trim().slice(0, 4000);
  if (raw.length < 10) {
    throw new Error('Metin çok kısa.');
  }

  const sentences: string[] = [];
  for (const para of raw.split(/\n+/)) {
    const clean = para.replace(/\s+/g, ' ').trim();
    if (!clean) continue;
    const parts = clean.split(/(?<=[.!?。！？])\s+/);
    for (const part of parts) {
      const s = part.trim();
      if (s.length >= 6 && sentences.length < 14) {
        sentences.push(s);
      }
    }
  }
  if (sentences.length === 0) {
    sentences.push(raw.slice(0, 260));
  }

  const rawTitle = (params.title || '').trim() || sentences[0].slice(0, 56).replace(/[.!?]+$/, '');
  const keyPhrases = sentences.map((s) => extractKeyPhrase(s));

  // Batch all lines in a single request to avoid rate-limiting and ensure every sentence translates cleanly
  const allToTranslate = [rawTitle, ...sentences, ...keyPhrases];
  const translatedAll = await translateBatch(allToTranslate, lang, 'tr');

  const titleTr = translatedAll[0] || rawTitle;
  const translatedSentences = translatedAll.slice(1, 1 + sentences.length);
  const translatedPhrases = translatedAll.slice(1 + sentences.length);

    // Retry any sentence that accidentally echoed back untranslated
  const finalSentencesTr = await Promise.all(
    sentences.map(async (sentence, idx) => {
      const candidate = (translatedSentences[idx] || '').trim();
      if (candidate && !isUntranslatedEcho(sentence, candidate, lang, 'tr')) {
        return candidate;
      }
      return translateText(sentence, lang, 'tr');
    })
  );

  const segments: PodcastSegment[] = sentences.map((sentence, idx) => ({
    id: `imp-${Date.now()}-${idx}`,
    chapter: `Bölüm ${idx + 1}`,
    targetText: sentence,
    turkishText: finalSentencesTr[idx] || sentence,
    keyPhrase: keyPhrases[idx],
    keyPhraseTr: translatedPhrases[idx] || keyPhrases[idx],
    noteTr: '',
  }));

  return {
    id: `imported-${Date.now()}`,
    lang,
    level,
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
