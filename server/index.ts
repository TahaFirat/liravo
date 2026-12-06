import express from 'express';
import cors from 'cors';
import path from 'node:path';
import fs from 'node:fs';
import { SarmalDatabase } from './db.js';
import {
  prewarmTurkishTtsInBackground,
  seslenDaemon,
  shutdownTtsWorkers,
  synthesizeNaturalSpeech,
  synthesizeStitchedSegment,
  VOICE_CATALOG,
  type StitchedStepInput,
  type TtsPriority,
  type VoicePreset,
} from './ttsService.js';
import {
  buildImportedBilingualPodcast,
  getLiveNewsPodcasts,
  prewarmLiveNewsInBackground,
  translateText,
} from './newsService.js';
import { getEpisodesForLang } from '../shared/curriculum.js';
import { getPodcastsForLang } from '../shared/podcasts.js';
import { reviewVaultItemNatural } from '../shared/fsrsEngine.js';
import { evaluateComprehensibleCoverage, generateTomorrowStoryEpisode } from '../shared/coverageEngine.js';
import { evaluateConversationalRecast } from '../shared/recastEngine.js';
import { scorePronunciation } from '../shared/pronunciationEngine.js';
import type {
  CefrLevel,
  Fluency432SessionResult,
  LangCode,
  LexicalChunk,
  ThemeId,
} from '../shared/types.js';

export async function createSarmalServer(dbPath?: string) {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '1mb' }));

  const db = new SarmalDatabase(dbPath);
  await db.ensureSeeded();

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'sarmal-api',
      fsrsVersion: 'FSRS-7',
      tts: 'anka-f5-tr-gpu+kokoro-82m-gpu',
      turkishEngine: seslenDaemon.getStatus(),
      voicesCount: VOICE_CATALOG.length,
    });
  });

  app.get('/api/voices', (_req, res) => {
    res.json({ voices: VOICE_CATALOG });
  });

  app.get('/api/tts', async (req, res) => {
    try {
      const text = String(req.query.text || '').trim();
      const lang = String(req.query.lang || 'en');
      const preset = String(req.query.voice || 'voice_1') as VoicePreset;
      const rate = req.query.rate ? String(req.query.rate) : '-4%';

      if (!text) {
        return res.status(400).json({ error: 'text parametresi gerekli.' });
      }

      const { audio, contentType, engine } = await synthesizeNaturalSpeech({
        text,
        lang,
        preset,
        rate,
      });
      res.setHeader('Content-Type', contentType);
      res.setHeader('X-Sarmal-TTS-Engine', engine);
      res.setHeader('Content-Length', String(audio.length));
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      return res.send(audio);
    } catch (err) {
      return res.status(502).json({ error: String(err) });
    }
  });

  // Gapless stitched bilingual segment endpoint (English HD + silence + Natural Seslen Turkish in ONE MP3!)
  app.post('/api/tts/segment', async (req, res) => {
    try {
      const { steps, voice = 'voice_1', rate = 0.98, priority = 'high' } = req.body as {
        steps: StitchedStepInput[];
        voice?: VoicePreset;
        rate?: number | string;
        priority?: TtsPriority;
      };
      if (!Array.isArray(steps) || steps.length === 0) {
        return res.status(400).json({ error: 'steps gerekli.' });
      }
      const { audio, contentType, engine } = await synthesizeStitchedSegment({
        steps,
        preset: voice,
        rate,
        priority: priority === 'low' ? 'low' : 'high',
      });
      res.setHeader('Content-Type', contentType);
      res.setHeader('X-Sarmal-TTS-Engine', engine);
      res.setHeader('Content-Length', String(audio.length));
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      return res.send(audio);
    } catch (err) {
      return res.status(502).json({ error: String(err) });
    }
  });

  // Non-blocking low-priority background pre-warmer (NEVER blocks live playback!)
  app.post('/api/tts/warm', (req, res) => {
    const { segments = [], voice = 'voice_1', rate = 0.98 } = req.body as {
      segments?: StitchedStepInput[][];
      voice?: VoicePreset;
      rate?: number | string;
    };
    const batch = segments.slice(0, 2);
    void (async () => {
      for (const steps of batch) {
        await synthesizeStitchedSegment({ steps, preset: voice, rate, priority: 'low' }).catch(
          () => undefined
        );
      }
    })();
    res.json({ warming: batch.length });
  });

  app.get('/api/translate-word', async (req, res) => {
    const q = String(req.query.q || '').trim().slice(0, 140);
    const sl = String(req.query.sl || 'en');
    const tl = String(req.query.tl || 'tr');
    if (!q) return res.status(400).json({ error: 'q gerekli.' });
    const translation = await translateText(q, sl, tl);
    return res.json({ word: q, translation, sl, tl });
  });

  app.post('/api/import-text', async (req, res) => {
    try {
      const { title, text, lang = 'en', level = 'B1' } = req.body as {
        title?: string;
        text?: string;
        lang?: LangCode;
        level?: CefrLevel;
      };
      if (!text || !text.trim()) {
        return res.status(400).json({ error: 'Metin gerekli.' });
      }
      const podcast = await buildImportedBilingualPodcast({ title, text, lang, level });
      return res.json({ podcast });
    } catch (err) {
      return res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.get('/api/podcasts', async (req, res) => {
    const lang = ((req.query.lang as LangCode) || 'en') as LangCode;
    const includeLive = req.query.live !== '0';
    const forceRefresh = req.query.refresh === '1';
    const curated = getPodcastsForLang(lang);

    if (lang === 'en' && includeLive) {
      const liveNews = await getLiveNewsPodcasts(forceRefresh);
      const hasLiveBriefing = liveNews.some((p) => p.isBriefing);
      const filteredCurated = hasLiveBriefing ? curated.filter((p) => !p.isBriefing) : curated;
      return res.json({ podcasts: [...liveNews, ...filteredCurated], liveCount: liveNews.length });
    }
    return res.json({ podcasts: curated, liveCount: 0 });
  });

  app.get('/api/state', async (req, res) => {
    try {
      const user = db.getUser();
      const lang = ((req.query.lang as LangCode) || user.targetLang || 'en') as LangCode;
      const vault = await db.getVault(lang);
      const episodes = getEpisodesForLang(lang);
      const { episode: tomorrowEpisode } = generateTomorrowStoryEpisode(lang, vault);

      res.json({
        user,
        episodes,
        tomorrowEpisode,
        vault,
        recentRecasts: db.getRecentRecasts(6),
        recent432Sessions: db.getRecent432Sessions(5),
      });
    } catch (err) {
      res.status(500).json({ error: String(err) });
    }
  });

  app.patch('/api/preferences', (req, res) => {
    const { themePref, targetLang, currentCefr } = req.body as {
      themePref?: ThemeId;
      targetLang?: LangCode;
      currentCefr?: CefrLevel;
    };
    const user = db.updatePreferences({ themePref, targetLang, currentCefr });
    res.json({ user });
  });

  app.post('/api/vault', async (req, res) => {
    try {
      const chunk = req.body.chunk as LexicalChunk;
      if (!chunk || !chunk.chunkText || !chunk.lang) {
        return res.status(400).json({ error: 'chunkText ve lang zorunludur.' });
      }
      const item = await db.upsertVaultChunk(chunk, true);
      db.logStrand('language_focus', 1, chunk.lang);
      return res.json({ item, user: db.getUser() });
    } catch (err) {
      return res.status(500).json({ error: String(err) });
    }
  });

  app.patch('/api/vault/:id/pin', async (req, res) => {
    const id = req.params.id;
    const all = await db.getVault();
    const target = all.find((v) => v.id === id);
    if (!target) return res.status(404).json({ error: 'Kalıp bulunamadı.' });
    target.pinnedForStory = !target.pinnedForStory;
    db.saveVaultItem(target);
    return res.json({ item: target });
  });

  app.patch('/api/vault/:id', async (req, res) => {
    const id = req.params.id;
    const all = await db.getVault();
    const target = all.find((v) => v.id === id);
    if (!target) return res.status(404).json({ error: 'Kalıp bulunamadı.' });

    const { chunkText, translationTr, cefrLevel, exampleSentence, patternNoteTr } = req.body as {
      chunkText?: string;
      translationTr?: string;
      cefrLevel?: CefrLevel;
      exampleSentence?: string;
      patternNoteTr?: string;
    };

    const updated = {
      ...target,
      chunkText: chunkText?.trim() || target.chunkText,
      translationTr: translationTr?.trim() || target.translationTr,
      cefrLevel: cefrLevel || target.cefrLevel,
      exampleSentence: exampleSentence !== undefined ? exampleSentence.trim() : target.exampleSentence,
      patternNoteTr: patternNoteTr !== undefined ? patternNoteTr.trim() : target.patternNoteTr,
    };
    db.saveVaultItem(updated);
    return res.json({ item: updated });
  });

  app.delete('/api/vault/:id', (req, res) => {
    const ok = db.deleteVaultItem(req.params.id);
    if (!ok) return res.status(404).json({ error: 'Kalıp bulunamadı.' });
    return res.json({ deleted: true, id: req.params.id });
  });

  app.post('/api/vault/:id/review', async (req, res) => {
    try {
      const id = req.params.id;
      const { usedWhisper = false, fluent = true, lookedUp = false, easy = false } = req.body as {
        usedWhisper?: boolean;
        fluent?: boolean;
        lookedUp?: boolean;
        easy?: boolean;
      };
      const all = await db.getVault();
      const target = all.find((v) => v.id === id);
      if (!target) return res.status(404).json({ error: 'Kalıp bulunamadı.' });

      const updated = await reviewVaultItemNatural(target, { usedWhisper, fluent, lookedUp, easy });
      db.saveVaultItem(updated);
      db.logStrand('language_focus', 1, updated.lang);
      return res.json({ item: updated, user: db.getUser() });
    } catch (err) {
      return res.status(500).json({ error: String(err) });
    }
  });

  app.post('/api/stories/generate-tomorrow', async (req, res) => {
    const lang = (req.body.lang as LangCode) || db.getUser().targetLang;
    const vault = await db.getVault(lang);
    const generated = generateTomorrowStoryEpisode(lang, vault);
    db.logStrand('input', 2, lang);
    res.json({ ...generated, user: db.getUser() });
  });

  app.post('/api/coverage/analyze', async (req, res) => {
    const { text, lang = 'en', targetNewChunks = [] } = req.body as {
      text: string;
      lang?: LangCode;
      targetNewChunks?: string[];
    };
    const vault = await db.getVault(lang);
    const report = evaluateComprehensibleCoverage(
      text || '',
      lang,
      vault.map((v) => v.chunkText),
      targetNewChunks
    );
    res.json({ report });
  });

  app.post('/api/voice/recast', async (req, res) => {
    try {
      const {
        learnerText,
        lang = 'en',
        targetChunk = 'could I grab',
        characterName = 'Leo',
        durationSec = 5,
        usedWhisper = false,
      } = req.body as {
        learnerText: string;
        lang?: LangCode;
        targetChunk?: string;
        characterName?: string;
        durationSec?: number;
        usedWhisper?: boolean;
      };

      const recast = evaluateConversationalRecast({
        learnerText: learnerText || '',
        lang,
        targetChunk,
        characterName,
        durationSec,
        usedWhisper,
      });

      const pronunciation = scorePronunciation(
        recast.recastPhrase || targetChunk,
        learnerText || '',
        lang
      );

      db.saveVoiceRecast(recast, lang, pronunciation.overallScore);
      db.logStrand('output', 2, lang);

      // Invisibly update FSRS-7 for matching chunk in vault!
      const vault = await db.getVault(lang);
      const matchedVault = vault.find(
        (v) => v.chunkText.toLowerCase() === recast.chunkText.toLowerCase()
      );
      let updatedVaultItem = null;
      if (matchedVault) {
        updatedVaultItem = await reviewVaultItemNatural(matchedVault, {
          usedWhisper,
          fluent: recast.autoFsrsGrade === 'Good',
          lookedUp: recast.autoFsrsGrade === 'Hard',
        });
        db.saveVaultItem(updatedVaultItem);
      }

      res.json({ recast, pronunciation, updatedVaultItem, user: db.getUser() });
    } catch (err) {
      res.status(500).json({ error: String(err) });
    }
  });

  app.post('/api/fluency/432', (req, res) => {
    const session = req.body as Fluency432SessionResult;
    if (!session || !session.rounds || session.rounds.length === 0) {
      return res.status(400).json({ error: 'Geçerli 4/3/2 oturumu gerekli.' });
    }
    const record: Fluency432SessionResult = {
      ...session,
      id: session.id || `f432-${Date.now()}`,
      createdAt: session.createdAt || new Date().toISOString(),
    };
    db.saveFluency432Session(record);
    db.logStrand('fluency', 3, record.lang);
    return res.json({ session: record, user: db.getUser() });
  });

  app.post('/api/strands/log', (req, res) => {
    const { strand, minutes = 2, lang = 'en' } = req.body as {
      strand: 'input' | 'output' | 'fluency' | 'language_focus';
      minutes?: number;
      lang?: LangCode;
    };
    db.logStrand(strand, minutes, lang);
    res.json({ user: db.getUser() });
  });

  // Serve built Vite frontend in production mode (never cache index.html aggressively)
  const distDir = path.resolve(process.cwd(), 'dist');
  if (fs.existsSync(distDir)) {
    app.use(
      express.static(distDir, {
        setHeaders(res, filePath) {
          if (filePath.endsWith('index.html') || filePath.endsWith('sw.js')) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          }
        },
      })
    );
    app.get(/^(?!\/api).*/, (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  return { app, db };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]).endsWith(path.join('server', 'index.ts'));
if (isMain) {
  const PORT = Number(process.env.PORT || 3001);
  createSarmalServer().then(({ app }) => {
    const server = app.listen(PORT, () => {
      console.log(`Sarmal API & App server listening on http://localhost:${PORT}`);
      // Pre-warm live BBC & The Guardian RSS feeds AND local Seslen Turkish StyleTTS2 engine!
      prewarmLiveNewsInBackground();
      prewarmTurkishTtsInBackground();
    });
    const cleanup = () => {
      shutdownTtsWorkers();
      server.close(() => process.exit(0));
    };
    process.once('SIGINT', cleanup);
    process.once('SIGTERM', cleanup);
  });
}
