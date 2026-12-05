/**
 * Pure, cross-platform RSS & translation parsing helpers shared between
 * browser/iOS Capacitor client (`src/native/liravoNative.ts`) and Express server (`server/newsService.ts`).
 */

export function decodeHtmlEntities(raw: string): string {
  return String(raw ?? '')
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
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/\s+/g, ' ')
    .trim();
}

export function stripHtmlToSentences(rawHtml: string, maxSentences = 6): string[] {
  const decoded = decodeHtmlEntities(rawHtml)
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
    if (clean.length < 16) continue;
    const parts = clean.split(/(?<=[.!?。！？])\s*/);
    for (const part of parts) {
      const s = part.trim();
      if (s.length >= 16 && out.length < maxSentences) {
        const hasEndPunct = /[.!?。！？]$/.test(s);
        out.push(hasEndPunct ? s : `${s}.`);
      }
    }
  }
  return out;
}

export function extractBestPhotoUrl(itemBlock: string, fallback: string): string {
  // Prefer widest Guardian media:content or HD BBC 800px thumbnail
  const mediaMatches = [...itemBlock.matchAll(/media:content[^>]+url=["']([^"']+)["']/gi)].map((m) =>
    m[1].replace(/&amp;/g, '&')
  );
  if (mediaMatches.length > 0) {
    return mediaMatches[mediaMatches.length - 1];
  }
  const thumbMatch = itemBlock.match(/media:thumbnail[^>]+url=["']([^"']+)["']/i);
  if (thumbMatch) {
    return thumbMatch[1].replace(/&amp;/g, '&').replace('/240/', '/800/');
  }
  const enclosureMatch = itemBlock.match(/<enclosure[^>]+url=["']([^"']+)["']/i);
  if (enclosureMatch && /\.(jpe?g|png|webp)(\?|$)/i.test(enclosureMatch[1])) {
    return enclosureMatch[1].replace(/&amp;/g, '&');
  }
  const imgMatch = itemBlock.match(/<img[^>]+src=["']([^"']+)["']/i);
  if (imgMatch && imgMatch[1].startsWith('http')) {
    return imgMatch[1].replace(/&amp;/g, '&');
  }
  return fallback;
}

export function formatRelativeTimeTr(pubDateStr: string): string {
  const ts = Date.parse(pubDateStr);
  if (!Number.isFinite(ts)) return 'Bugün';
  const diffMin = Math.max(1, Math.round((Date.now() - ts) / 60_000));
  if (diffMin < 60) return `${diffMin} dk önce`;
  const diffHours = Math.round(diffMin / 60);
  if (diffHours < 24) return `${diffHours} sa önce`;
  const diffDays = Math.round(diffHours / 24);
  return `${diffDays} gün önce`;
}

function normalizeCompare(s: string): string {
  return s
    .toLowerCase()
    .replace(/[.,!?;:'"“”‘’()[\]{}—–\-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isUntranslatedEcho(
  source: string,
  translated: string,
  sl: string,
  tl: string
): boolean {
  if (!translated || !translated.trim()) return true;
  if (sl.toLowerCase() === tl.toLowerCase()) return false;
  const normSrc = normalizeCompare(source);
  const normTr = normalizeCompare(translated);
  if (!normSrc || !normTr) return true;
  // Pure digits / symbols aren't expected to change across languages
  if (!/[a-zA-Z\u00C0-\u024F\u3040-\u9FAF]/.test(normSrc)) return false;
  return normSrc === normTr;
}

export function parseGoogleTranslateJson(
  rawJson: string,
  source: string,
  sl: string,
  tl: string,
  singleWord: boolean
): string | null {
  let data: unknown;
  try {
    data = JSON.parse(rawJson);
  } catch {
    return null;
  }
  if (!Array.isArray(data)) return null;

  const sentencesPart = Array.isArray(data[0]) ? data[0] : [];
  const primary = sentencesPart
    .map((part) => (Array.isArray(part) && typeof part[0] === 'string' ? part[0] : ''))
    .join('')
    .trim();

  const dictEntries: string[] = [];
  if (singleWord && Array.isArray(data[1])) {
    for (const posGroup of data[1]) {
      if (!Array.isArray(posGroup)) continue;
      const terms = Array.isArray(posGroup[1]) ? posGroup[1] : [];
      for (const term of terms) {
        if (typeof term === 'string') {
          const clean = term.trim();
          if (clean && !isUntranslatedEcho(source, clean, sl, tl)) {
            dictEntries.push(clean);
          }
        }
      }
    }
  }

  const primaryValid = Boolean(primary) && !isUntranslatedEcho(source, primary, sl, tl);

  if (!singleWord) {
    return primaryValid ? primary : null;
  }

  const seenLower = new Set<string>();
  const uniqueExtras: string[] = [];
  if (primaryValid) {
    seenLower.add(primary.toLowerCase());
  }
  for (const term of dictEntries) {
    const low = term.toLowerCase();
    if (!seenLower.has(low)) {
      seenLower.add(low);
      uniqueExtras.push(term);
      if (uniqueExtras.length >= 2) break;
    }
  }

  if (primaryValid) {
    if (uniqueExtras.length > 0) {
      return `${primary} · ${uniqueExtras.join(', ')}`;
    }
    return primary;
  }

  // Primary echoed source (common for capitalized words like "Watch") -> recover from dt=bd
  if (uniqueExtras.length > 0) {
    return uniqueExtras.join(', ');
  }

  return null;
}

export function parseMyMemoryJson(
  rawJson: string,
  source: string,
  sl: string,
  tl: string
): string | null {
  let data: {
    responseStatus?: number;
    responseData?: { translatedText?: string };
    matches?: Array<{ translation?: string }>;
  };
  try {
    data = JSON.parse(rawJson);
  } catch {
    return null;
  }

  const candidates: string[] = [];
  if (typeof data?.responseData?.translatedText === 'string') {
    candidates.push(data.responseData.translatedText);
  }
  if (Array.isArray(data?.matches)) {
    for (const m of data.matches) {
      if (typeof m?.translation === 'string') candidates.push(m.translation);
    }
  }

  for (const rawCand of candidates) {
    const clean = rawCand.trim();
    if (!clean) continue;
    if (/MYMEMORY WARNING/i.test(clean)) continue;
    if (!isUntranslatedEcho(source, clean, sl, tl)) {
      return clean;
    }
  }
  return null;
}
