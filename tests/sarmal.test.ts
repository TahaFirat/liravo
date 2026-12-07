import { describe, expect, it } from 'vitest';
import {
  classifyVaultStatus,
  createInitialVaultItem,
  reviewVaultItemNatural,
  selectChunksForNextEpisode,
} from '../shared/fsrsEngine.js';
import {
  evaluateComprehensibleCoverage,
  generateTomorrowStoryEpisode,
} from '../shared/coverageEngine.js';
import { analyzeFluencyMetrics, evaluateConversationalRecast } from '../shared/recastEngine.js';
import { scorePronunciation } from '../shared/pronunciationEngine.js';
import { exportVaultToAnkiTsv, exportVaultToCsv } from '../shared/exportUtils.js';
import { SEED_CHUNKS } from '../shared/curriculum.js';
import { BILINGUAL_PODCASTS, getPodcastsForLang } from '../shared/podcasts.js';
import { createSarmalServer } from '../server/index.js';
import { shutdownTtsWorkers } from '../server/ttsService.js';

describe('Sarmal FSRS-7 Engine (ts-fsrs v6)', () => {
  it('computes dual-timescale retrievability and updates stability on natural review', async () => {
    const seed = SEED_CHUNKS[0];
    const item = await createInitialVaultItem(seed.chunk, { daysAgo: 2, reps: 2, pinned: false });
    expect(item.retrievability).toBeGreaterThan(50);
    expect(item.retrievability).toBeLessThanOrEqual(100);

    const fluentReview = await reviewVaultItemNatural(item, { usedWhisper: false, fluent: true });
    expect(fluentReview.reps).toBeGreaterThan(item.reps);
    expect(fluentReview.stabilityDays).toBeGreaterThan(0);

    const whisperReview = await reviewVaultItemNatural(fluentReview, {
      usedWhisper: true,
      fluent: false,
    });
    expect(whisperReview.lapses).toBeGreaterThanOrEqual(fluentReview.lapses);
  });

  it('classifies leeches (lapses >= 4) and prioritizes pinned + due chunks for tomorrow', async () => {
    const now = new Date();
    expect(classifyVaultStatus(78, 4, now.toISOString(), now)).toBe('leech');
    expect(classifyVaultStatus(95, 0, new Date(now.getTime() + 86400000).toISOString(), now)).toBe(
      'strong'
    );

    const vault = await Promise.all(
      SEED_CHUNKS.filter((s) => s.chunk.lang === 'en').map((s) =>
        createInitialVaultItem(s.chunk, s.seed)
      )
    );
    const { pinned, injectChunks } = selectChunksForNextEpisode(vault, now);
    expect(pinned.length).toBeLessThanOrEqual(2);
    expect(injectChunks.length).toBeGreaterThan(0);
    expect(injectChunks.length).toBeLessThanOrEqual(6);
  });
});

describe('95–98% i+1 Comprehensible Input Coverage & Tomorrow Story Generator', () => {
  it('validates coverage and simplifies difficult peripheral words when below 95%', () => {
    const highCov = evaluateComprehensibleCoverage(
      'Hi, could I grab an iced oat latte, to go?',
      'en',
      ['could I grab', 'to go']
    );
    expect(highCov.coveragePct).toBeGreaterThanOrEqual(95);

    const hardText =
      'The convoluted layout has a superfluous discrepancy that we should ameliorate immediately.';
    const lowCov = evaluateComprehensibleCoverage(hardText, 'en', []);
    expect(lowCov.coveragePct).toBeLessThan(95);
    expect(lowCov.simplifications.length).toBeGreaterThan(0);
    expect(lowCov.simplifiedText).toContain('too busy');
  });

  it('generates personalized tomorrow episodes across all 4 languages', async () => {
    for (const lang of ['en', 'es', 'de', 'ja'] as const) {
      const langVault = await Promise.all(
        SEED_CHUNKS.filter((s) => s.chunk.lang === lang).map((s) =>
          createInitialVaultItem(s.chunk, s.seed)
        )
      );
      const { episode, coverage } = generateTomorrowStoryEpisode(lang, langVault);
      expect(episode.isPersonalizedTomorrow).toBe(true);
      expect(episode.lang).toBe(lang);
      expect(episode.turns.length).toBeGreaterThanOrEqual(3);
      expect(coverage.totalTokens).toBeGreaterThan(0);
    }
  });
});

describe('Conversational Recast, Fluency WPM & Pronunciation GOP Engines', () => {
  it('performs warm conversational recast without harsh error language', () => {
    const event = evaluateConversationalRecast({
      learnerText: 'Um, I wanting one croissant please',
      lang: 'en',
      targetChunk: 'could I grab',
      characterName: 'Leo',
      durationSec: 4,
    });
    expect(event.recastPhrase).toBe('you want a croissant');
    expect(event.fullAiReply.toLowerCase()).not.toContain('wrong');
    expect(event.fillerWordsFound).toContain('um');
    expect(event.wpm).toBeGreaterThan(0);
    expect(event.autoFsrsGrade).toBe('Hard');
  });

  it('computes WPM and soft GOP pronunciation scores with phoneme breakdowns', () => {
    const metrics = analyzeFluencyMetrics('Actually could I grab an iced oat latte to go', 5, 'en');
    expect(metrics.wordCount).toBe(10);
    expect(metrics.wpm).toBeGreaterThan(80);

    const pron = scorePronunciation(
      'Actually, could I add a croissant?',
      'Actually could I add a croissant',
      'en'
    );
    expect(pron.overallScore).toBeGreaterThanOrEqual(90);
    expect(pron.words.length).toBe(6);
    expect(pron.words[0].phonemes.length).toBeGreaterThan(0);
  });

  it('exports Vault items to CSV and Anki TSV formats', async () => {
    const item = await createInitialVaultItem(SEED_CHUNKS[0].chunk, SEED_CHUNKS[0].seed);
    const csv = exportVaultToCsv([item]);
    expect(csv).toContain('could I grab');
    expect(csv).toContain('Chunk,IPA,TurkishMeaning');

    const anki = exportVaultToAnkiTsv([item]);
    expect(anki).toContain('#separator:tab');
    expect(anki).toContain('could I grab');
  });
});

describe('Full-Stack SQLite + Express API Integration', () => {
  it('serves state, pins chunks, runs FSRS-7 review, generates tomorrow story & logs recast', async () => {
    const { app, db } = await createSarmalServer(':memory:');
    const server = app.listen(0);
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    const base = `http://127.0.0.1:${port}`;

    try {
      const health = await fetch(`${base}/api/health`).then((r) => r.json());
      expect(health.ok).toBe(true);
      expect(health.fsrsVersion).toBe('FSRS-7');

      const state = await fetch(`${base}/api/state?lang=en`).then((r) => r.json());
      expect(state.episodes.length).toBe(4);
      expect(state.vault.length).toBeGreaterThanOrEqual(8);
      expect(state.tomorrowEpisode).toBeTruthy();

      const targetId = state.vault[0].id;
      const pinned = await fetch(`${base}/api/vault/${targetId}/pin`, { method: 'PATCH' }).then(
        (r) => r.json()
      );
      expect(pinned.item.pinnedForStory).toBe(!state.vault[0].pinnedForStory);

      const reviewed = await fetch(`${base}/api/vault/${targetId}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fluent: true, usedWhisper: false }),
      }).then((r) => r.json());
      expect(reviewed.item.reps).toBeGreaterThan(state.vault[0].reps);

      const recastHttp = await fetch(`${base}/api/voice/recast`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          learnerText: 'I wanting one croissant',
          lang: 'en',
          targetChunk: 'could I grab',
          characterName: 'Leo',
          durationSec: 4,
          usedWhisper: false,
        }),
      });
      const recastRes = await recastHttp.json();
      expect(recastHttp.status, JSON.stringify(recastRes)).toBe(200);
      expect(recastRes.recast.recastPhrase).toBe('you want a croissant');
      expect(recastRes.pronunciation.overallScore).toBeGreaterThanOrEqual(68);

      // Verify international world stories (graded easyText + targetText), 8 voices (4 Kokoro + 4 HD),
      // full Vocabulary Studio CRUD (Add/Edit/Delete), tap-to-translate & smooth Turkish HD TTS
      expect(getPodcastsForLang('en').length).toBeGreaterThanOrEqual(14);
      const worldStories = getPodcastsForLang('en').filter((p) => p.category === 'stories');
      expect(worldStories.length).toBe(8);
      expect(worldStories[0].segments[0].easyText).toBeTruthy();

      const voicesRes = await fetch(`${base}/api/voices`).then((r) => r.json());
      expect(voicesRes.voices.length).toBe(4);
      const genders = new Set(voicesRes.voices.map((v: { gender: string }) => v.gender));
      expect(genders.has('male') && genders.has('female')).toBe(true);

      // Vocabulary Studio CRUD: Add -> Edit -> Delete
      const addedRes = await fetch(`${base}/api/vault`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chunk: {
            id: 'custom-test-word',
            lang: 'en',
            cefrLevel: 'B1',
            chunkText: 'breakthrough',
            ipa: '',
            translationTr: 'atılım',
            patternNoteTr: 'test',
            sceneId: 'custom',
            sceneTitle: 'Kişisel Defter',
            sceneImage: '',
            exampleSentence: 'A major breakthrough.',
            frequencyRank: 500,
          },
        }),
      }).then((r) => r.json());
      expect(addedRes.item.chunkText).toBe('breakthrough');

      const editedRes = await fetch(`${base}/api/vault/${addedRes.item.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ translationTr: 'çığır açan gelişme', cefrLevel: 'B2' }),
      }).then((r) => r.json());
      expect(editedRes.item.translationTr).toBe('çığır açan gelişme');
      expect(editedRes.item.cefrLevel).toBe('B2');

      const deletedRes = await fetch(`${base}/api/vault/${addedRes.item.id}`, {
        method: 'DELETE',
      }).then((r) => r.json());
      expect(deletedRes.deleted).toBe(true);

      const wordTr = await fetch(`${base}/api/translate-word?sl=en&tl=tr&q=encryption`).then((r) =>
        r.json()
      );
      expect(wordTr.translation.toLowerCase()).toContain('şifre');

      const importedRes = await fetch(`${base}/api/import-text`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: 'Morning Walk',
          text: 'The sun rose over the quiet city. People walked slowly to their favorite cafe.',
          lang: 'en',
          level: 'A2',
        }),
      }).then((r) => r.json());
      expect(importedRes.podcast.segments.length).toBe(2);
      expect(importedRes.podcast.segments[0].turkishText.length).toBeGreaterThan(3);

      const ttsSeg = await fetch(`${base}/api/tts/segment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          voice: 'andrew',
          rate: 0.98,
          steps: [
            { text: 'Good morning.', lang: 'en', pauseAfterMs: 360 },
            { text: 'Günaydın, teknoloji haberlerini dinliyoruz.', lang: 'tr', pauseAfterMs: 360 },
          ],
        }),
      });
      expect(ttsSeg.status).toBe(200);
      expect(ttsSeg.headers.get('content-type')).toContain('audio/mpeg');
      const engineHeader = ttsSeg.headers.get('x-sarmal-tts-engine') || '';
      expect(engineHeader).toMatch(/neural-hd|anka|kokoro/);
      const buf = await ttsSeg.arrayBuffer();
      expect(buf.byteLength).toBeGreaterThan(8000);
    } finally {
      shutdownTtsWorkers();
      server.close();
      db.close();
    }
  }, 90_000);
});
