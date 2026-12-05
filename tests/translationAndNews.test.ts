import { describe, expect, it } from 'vitest';
import {
  decodeHtmlEntities,
  extractBestPhotoUrl,
  formatRelativeTimeTr,
  isUntranslatedEcho,
  parseGoogleTranslateJson,
  parseMyMemoryJson,
  stripHtmlToSentences,
} from '../shared/translationUtils.js';

describe('Translation anti-echo, dictionary parsing & RSS utilities', () => {
  it('extracts multi-sense Turkish meanings from Google Translate dt=t + dt=bd', () => {
    const raw = JSON.stringify([
      [['kol saati', 'watch', null, null, 10]],
      [
        ['verb', ['izlemek', 'seyretmek', 'bakmak']],
        ['noun', ['saat', 'nöbet', 'kol saati']],
      ],
    ]);

    const parsed = parseGoogleTranslateJson(raw, 'Watch', 'en', 'tr', true);
    expect(parsed).toBe('kol saati · izlemek, seyretmek');
  });

  it('recovers from dt=t English-to-English echo using dt=bd dictionary entries', () => {
    const raw = JSON.stringify([
      [['Watch', 'Watch', null, null, 1]],
      [['verb', ['izlemek', 'nöbet tutmak']]],
    ]);

    const parsed = parseGoogleTranslateJson(raw, 'Watch', 'en', 'tr', true);
    expect(parsed).toBe('izlemek, nöbet tutmak');
  });

  it('rejects untranslated sentence echo from Google Translate', () => {
    const raw = JSON.stringify([[['Breaking news today.', 'Breaking news today.', null, null, 1]]]);
    expect(parseGoogleTranslateJson(raw, 'Breaking news today.', 'en', 'tr', false)).toBeNull();
    expect(isUntranslatedEcho('Hello!', 'hello', 'en', 'tr')).toBe(true);
    expect(isUntranslatedEcho('Merhaba', 'Merhaba', 'tr', 'tr')).toBe(false);
    expect(isUntranslatedEcho('2026', '2026', 'en', 'tr')).toBe(false);
  });

  it('parses MyMemory fallback cleanly while rejecting warnings and echoes', () => {
    const okRaw = JSON.stringify({
      responseStatus: 200,
      responseData: { translatedText: 'çoban' },
    });
    expect(parseMyMemoryJson(okRaw, 'shepherd', 'en', 'tr')).toBe('çoban');

    const warnRaw = JSON.stringify({
      responseStatus: 429,
      responseData: { translatedText: 'MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS' },
    });
    expect(parseMyMemoryJson(warnRaw, 'shepherd', 'en', 'tr')).toBeNull();

    const echoRaw = JSON.stringify({
      responseStatus: 200,
      responseData: { translatedText: 'shepherd' },
    });
    expect(parseMyMemoryJson(echoRaw, 'shepherd', 'en', 'tr')).toBeNull();
  });

  it('decodes RSS CDATA/HTML entities, extracts HD photos, and splits sentences', () => {
    const rawHtml =
      '<![CDATA[<p>Apple&#8217;s new chip runs faster &amp; cooler.</p><p>Engineers shared early test results today!</p>]]>';
    const sentences = stripHtmlToSentences(rawHtml, 5);
    expect(sentences).toEqual([
      "Apple's new chip runs faster & cooler.",
      'Engineers shared early test results today!',
    ]);

    expect(decodeHtmlEntities('A&#39;s &quot;test&quot; &#8212; ok')).toBe('A\'s "test" — ok');

    const bbcBlock =
      '<media:thumbnail width="240" height="135" url="https://ichef.bbci.co.uk/news/240/cpsprodpb/abc.jpg" />';
    expect(extractBestPhotoUrl(bbcBlock, 'fallback.jpg')).toBe(
      'https://ichef.bbci.co.uk/news/800/cpsprodpb/abc.jpg'
    );

    const guardianBlock =
      '<media:content width="140" url="https://i.guim.co.uk/small.jpg"/><media:content width="700" url="https://i.guim.co.uk/wide.jpg"/>';
    expect(extractBestPhotoUrl(guardianBlock, 'fallback.jpg')).toBe(
      'https://i.guim.co.uk/wide.jpg'
    );

    expect(formatRelativeTimeTr('not-a-date')).toBe('Bugün');
  });
});
