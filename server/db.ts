import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import type {
  CefrLevel,
  Fluency432SessionResult,
  FourStrandsStats,
  LangCode,
  LexicalChunk,
  RecastEvent,
  ThemeId,
  UserProfile,
  VaultItem,
} from '../shared/types.js';
import { SEED_CHUNKS } from '../shared/curriculum.js';
import { classifyVaultStatus, computeRetrievabilityPct, createInitialVaultItem } from '../shared/fsrsEngine.js';

const DEFAULT_USER_ID = 'user-sarmal-default';

export class SarmalDatabase {
  public readonly db: DatabaseSync;

  constructor(dbPath?: string) {
    const target = dbPath ?? path.resolve(process.cwd(), 'sarmal.db');
    this.db = new DatabaseSync(target);
    this.initSchema();
  }

  private initSchema() {
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;

      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        email TEXT UNIQUE NOT NULL,
        native_lang TEXT NOT NULL DEFAULT 'tr',
        target_lang TEXT NOT NULL DEFAULT 'en',
        current_cefr TEXT NOT NULL DEFAULT 'A1',
        theme_pref TEXT NOT NULL DEFAULT 'paper',
        total_comprehension_minutes INTEGER NOT NULL DEFAULT 2280,
        weekly_days_json TEXT NOT NULL DEFAULT '[0,1,2,3]',
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS user_chunk_fsrs (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        lang TEXT NOT NULL,
        cefr_level TEXT NOT NULL,
        chunk_text TEXT NOT NULL,
        ipa TEXT NOT NULL,
        translation_tr TEXT NOT NULL,
        pattern_note_tr TEXT NOT NULL,
        scene_id TEXT NOT NULL,
        scene_title TEXT NOT NULL,
        scene_image TEXT NOT NULL,
        example_sentence TEXT NOT NULL,
        frequency_rank INTEGER NOT NULL DEFAULT 500,
        pinned_for_story INTEGER NOT NULL DEFAULT 0,
        fsrs_card_json TEXT NOT NULL,
        UNIQUE (user_id, lang, chunk_text)
      );

      CREATE TABLE IF NOT EXISTS four_strands_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id TEXT NOT NULL,
        strand TEXT NOT NULL,
        minutes REAL NOT NULL,
        lang TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS voice_sessions (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        lang TEXT NOT NULL,
        mode TEXT NOT NULL,
        duration_sec INTEGER NOT NULL DEFAULT 0,
        avg_gop_score REAL,
        avg_wpm REAL,
        recast_json TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS fluency_432_sessions (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        lang TEXT NOT NULL,
        cefr_level TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
    `);
  }

  async ensureSeeded() {
    const existing = this.db.prepare('SELECT id FROM users WHERE id = ?').get(DEFAULT_USER_ID);
    if (!existing) {
      this.db
        .prepare(
          `INSERT INTO users (id, email, native_lang, target_lang, current_cefr, theme_pref, total_comprehension_minutes, weekly_days_json)
           VALUES (?, ?, 'tr', 'en', 'A1', 'paper', 2280, '[0,1,2,3]')`
        )
        .run(DEFAULT_USER_ID, 'learner@sarmal.app');

      // Balanced realistic Four Strands seed (38 hours total = 2280 min)
      const insertStrand = this.db.prepare(
        'INSERT INTO four_strands_logs (user_id, strand, minutes, lang) VALUES (?, ?, ?, ?)'
      );
      insertStrand.run(DEFAULT_USER_ID, 'input', 610, 'en');
      insertStrand.run(DEFAULT_USER_ID, 'output', 560, 'en');
      insertStrand.run(DEFAULT_USER_ID, 'fluency', 540, 'en');
      insertStrand.run(DEFAULT_USER_ID, 'language_focus', 570, 'en');
    }

    const countRow = this.db
      .prepare('SELECT COUNT(*) as cnt FROM user_chunk_fsrs WHERE user_id = ?')
      .get(DEFAULT_USER_ID) as { cnt: number };

    if (!countRow || countRow.cnt === 0) {
      const insertChunk = this.db.prepare(
        `INSERT OR IGNORE INTO user_chunk_fsrs (
          id, user_id, lang, cefr_level, chunk_text, ipa, translation_tr, pattern_note_tr,
          scene_id, scene_title, scene_image, example_sentence, frequency_rank,
          pinned_for_story, fsrs_card_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );

      for (const entry of SEED_CHUNKS) {
        const item = await createInitialVaultItem(entry.chunk, entry.seed);
        insertChunk.run(
          item.id,
          DEFAULT_USER_ID,
          item.lang,
          item.cefrLevel,
          item.chunkText,
          item.ipa,
          item.translationTr,
          item.patternNoteTr,
          item.sceneId,
          item.sceneTitle,
          item.sceneImage,
          item.exampleSentence,
          item.frequencyRank,
          item.pinnedForStory ? 1 : 0,
          JSON.stringify(item.fsrsCard)
        );
      }
    }
  }

  getUser(): UserProfile {
    const row = this.db.prepare('SELECT * FROM users WHERE id = ?').get(DEFAULT_USER_ID) as Record<
      string,
      unknown
    >;
    const strands = this.getStrands();
    return {
      id: String(row.id),
      email: String(row.email),
      nativeLang: String(row.native_lang),
      targetLang: row.target_lang as LangCode,
      currentCefr: row.current_cefr as CefrLevel,
      themePref: row.theme_pref as ThemeId,
      totalComprehensionMinutes: Number(row.total_comprehension_minutes),
      weeklyDaysDone: JSON.parse(String(row.weekly_days_json || '[0,1,2,3]')),
      strands,
    };
  }

  getStrands(): FourStrandsStats {
    const rows = this.db
      .prepare('SELECT strand, SUM(minutes) as total FROM four_strands_logs WHERE user_id = ? GROUP BY strand')
      .all(DEFAULT_USER_ID) as Array<{ strand: string; total: number }>;

    const stats: FourStrandsStats = {
      inputMinutes: 0,
      outputMinutes: 0,
      fluencyMinutes: 0,
      languageFocusMinutes: 0,
    };

    for (const r of rows) {
      if (r.strand === 'input') stats.inputMinutes = Math.round(r.total);
      if (r.strand === 'output') stats.outputMinutes = Math.round(r.total);
      if (r.strand === 'fluency') stats.fluencyMinutes = Math.round(r.total);
      if (r.strand === 'language_focus') stats.languageFocusMinutes = Math.round(r.total);
    }
    return stats;
  }

  logStrand(strand: 'input' | 'output' | 'fluency' | 'language_focus', minutes: number, lang: LangCode) {
    const safeMin = Math.max(0.5, Math.min(180, minutes));
    this.db
      .prepare('INSERT INTO four_strands_logs (user_id, strand, minutes, lang) VALUES (?, ?, ?, ?)')
      .run(DEFAULT_USER_ID, strand, safeMin, lang);

    const user = this.getUser();
    const weekly = new Set<number>(user.weeklyDaysDone);
    weekly.add(4); // Mark today active without streak guilt!

    this.db
      .prepare(
        `UPDATE users SET total_comprehension_minutes = total_comprehension_minutes + ?, weekly_days_json = ? WHERE id = ?`
      )
      .run(Math.round(safeMin), JSON.stringify(Array.from(weekly).sort()), DEFAULT_USER_ID);
  }

  updatePreferences(prefs: { themePref?: ThemeId; targetLang?: LangCode; currentCefr?: CefrLevel }) {
    const current = this.getUser();
    this.db
      .prepare('UPDATE users SET theme_pref = ?, target_lang = ?, current_cefr = ? WHERE id = ?')
      .run(
        prefs.themePref ?? current.themePref,
        prefs.targetLang ?? current.targetLang,
        prefs.currentCefr ?? current.currentCefr,
        DEFAULT_USER_ID
      );
    return this.getUser();
  }

  async getVault(lang?: LangCode): Promise<VaultItem[]> {
    const rows = lang
      ? (this.db
          .prepare('SELECT * FROM user_chunk_fsrs WHERE user_id = ? AND lang = ? ORDER BY pinned_for_story DESC, id ASC')
          .all(DEFAULT_USER_ID, lang) as Array<Record<string, unknown>>)
      : (this.db
          .prepare('SELECT * FROM user_chunk_fsrs WHERE user_id = ? ORDER BY pinned_for_story DESC, id ASC')
          .all(DEFAULT_USER_ID) as Array<Record<string, unknown>>);

    const now = new Date();
    const items: VaultItem[] = [];
    for (const r of rows) {
      const snap = JSON.parse(String(r.fsrs_card_json));
      const retrievability = await computeRetrievabilityPct(snap, now);
      const status = classifyVaultStatus(retrievability, Number(snap.lapses || 0), snap.dueAt, now);
      items.push({
        id: String(r.id),
        lang: r.lang as LangCode,
        cefrLevel: r.cefr_level as CefrLevel,
        chunkText: String(r.chunk_text),
        ipa: String(r.ipa),
        translationTr: String(r.translation_tr),
        patternNoteTr: String(r.pattern_note_tr),
        sceneId: String(r.scene_id),
        sceneTitle: String(r.scene_title),
        sceneImage: String(r.scene_image),
        exampleSentence: String(r.example_sentence),
        frequencyRank: Number(r.frequency_rank),
        pinnedForStory: Boolean(r.pinned_for_story),
        fsrsCard: snap,
        retrievability,
        stabilityDays: Math.max(0.5, Number((snap.stability || 1).toFixed(1))),
        difficulty: Number((snap.difficulty || 5).toFixed(2)),
        reps: Number(snap.reps || 0),
        lapses: Number(snap.lapses || 0),
        state: Number(snap.state || 0),
        dueAt: String(snap.dueAt),
        lastReviewAt: snap.lastReviewAt ?? undefined,
        status,
      });
    }
    return items;
  }

  async upsertVaultChunk(chunk: LexicalChunk, pinned = true): Promise<VaultItem> {
    const existing = (await this.getVault(chunk.lang)).find(
      (v) => v.chunkText.toLowerCase() === chunk.chunkText.toLowerCase()
    );
    if (existing) {
      return existing;
    }

    const item = await createInitialVaultItem(chunk, { daysAgo: 0, reps: 1, pinned });
    this.db
      .prepare(
        `INSERT INTO user_chunk_fsrs (
          id, user_id, lang, cefr_level, chunk_text, ipa, translation_tr, pattern_note_tr,
          scene_id, scene_title, scene_image, example_sentence, frequency_rank,
          pinned_for_story, fsrs_card_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        item.id,
        DEFAULT_USER_ID,
        item.lang,
        item.cefrLevel,
        item.chunkText,
        item.ipa,
        item.translationTr,
        item.patternNoteTr,
        item.sceneId,
        item.sceneTitle,
        item.sceneImage,
        item.exampleSentence,
        item.frequencyRank,
        item.pinnedForStory ? 1 : 0,
        JSON.stringify(item.fsrsCard)
      );
    return item;
  }

  saveVaultItem(item: VaultItem) {
    this.db
      .prepare(
        `UPDATE user_chunk_fsrs
         SET chunk_text = ?, translation_tr = ?, cefr_level = ?, example_sentence = ?, pattern_note_tr = ?, pinned_for_story = ?, fsrs_card_json = ?
         WHERE id = ? AND user_id = ?`
      )
      .run(
        item.chunkText,
        item.translationTr,
        item.cefrLevel,
        item.exampleSentence,
        item.patternNoteTr,
        item.pinnedForStory ? 1 : 0,
        JSON.stringify(item.fsrsCard),
        item.id,
        DEFAULT_USER_ID
      );
  }

  deleteVaultItem(id: string): boolean {
    const info = this.db
      .prepare('DELETE FROM user_chunk_fsrs WHERE id = ? AND user_id = ?')
      .run(id, DEFAULT_USER_ID);
    return Number(info.changes) > 0;
  }

  saveVoiceRecast(event: RecastEvent, lang: LangCode, gopScore: number) {
    this.db
      .prepare(
        `INSERT INTO voice_sessions (id, user_id, lang, mode, duration_sec, avg_gop_score, avg_wpm, recast_json)
         VALUES (?, ?, ?, 'roleplay', 30, ?, ?, ?)`
      )
      .run(event.id, DEFAULT_USER_ID, lang, gopScore, event.wpm, JSON.stringify(event));
  }

  getRecentRecasts(limit = 8): RecastEvent[] {
    const rows = this.db
      .prepare(
        `SELECT recast_json FROM voice_sessions WHERE user_id = ? AND recast_json IS NOT NULL ORDER BY created_at DESC LIMIT ?`
      )
      .all(DEFAULT_USER_ID, limit) as Array<{ recast_json: string }>;
    return rows.map((r) => JSON.parse(r.recast_json));
  }

  saveFluency432Session(session: Fluency432SessionResult) {
    this.db
      .prepare(
        `INSERT INTO fluency_432_sessions (id, user_id, lang, cefr_level, payload_json)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(session.id, DEFAULT_USER_ID, session.lang, session.cefrLevel, JSON.stringify(session));
  }

  getRecent432Sessions(limit = 5): Fluency432SessionResult[] {
    const rows = this.db
      .prepare(
        `SELECT payload_json FROM fluency_432_sessions WHERE user_id = ? ORDER BY created_at DESC LIMIT ?`
      )
      .all(DEFAULT_USER_ID, limit) as Array<{ payload_json: string }>;
    return rows.map((r) => JSON.parse(r.payload_json));
  }

  close() {
    this.db.close();
  }
}
