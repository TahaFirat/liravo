import type {
  AppBootstrapState,
  CefrLevel,
  CoverageReport,
  Fluency432SessionResult,
  LangCode,
  LexicalChunk,
  PronunciationReport,
  RecastEvent,
  StoryEpisode,
  ThemeId,
  UserProfile,
  VaultItem,
} from '../../shared/types.js';
import { getEpisodesForLang, SEED_CHUNKS } from '../../shared/curriculum.js';
import { createInitialVaultItem, reviewVaultItemNatural } from '../../shared/fsrsEngine.js';
import { evaluateComprehensibleCoverage, generateTomorrowStoryEpisode } from '../../shared/coverageEngine.js';
import { evaluateConversationalRecast } from '../../shared/recastEngine.js';
import { scorePronunciation } from '../../shared/pronunciationEngine.js';
import { isNativeApp } from '../native/liravoNative.js';

const OFFLINE_CACHE_KEY = 'liravo_offline_state_v1';

async function buildOfflineFallback(lang: LangCode): Promise<AppBootstrapState> {
  try {
    const raw = localStorage.getItem(`${OFFLINE_CACHE_KEY}_${lang}`);
    if (raw) return JSON.parse(raw) as AppBootstrapState;
  } catch {
    // ignore storage errors
  }

  const vault: VaultItem[] = [];
  for (const entry of SEED_CHUNKS.filter((s) => s.chunk.lang === lang)) {
    vault.push(await createInitialVaultItem(entry.chunk, entry.seed));
  }
  const episodes = getEpisodesForLang(lang);
  const { episode: tomorrowEpisode } = generateTomorrowStoryEpisode(lang, vault);

  const initial: AppBootstrapState = {
    user: {
      id: 'local-user',
      email: 'learner@liravo.app',
      nativeLang: 'tr',
      targetLang: lang,
      currentCefr: 'A1',
      themePref: 'paper',
      totalComprehensionMinutes: 25,
      weeklyDaysDone: [0, 1, 2],
      strands: {
        inputMinutes: 10,
        outputMinutes: 5,
        fluencyMinutes: 5,
        languageFocusMinutes: 5,
      },
    },
    episodes,
    tomorrowEpisode,
    vault,
    recentRecasts: [],
    recent432Sessions: [],
  };
  cacheOfflineState(lang, initial);
  return initial;
}

function cacheOfflineState(lang: LangCode, data: AppBootstrapState) {
  try {
    localStorage.setItem(`${OFFLINE_CACHE_KEY}_${lang}`, JSON.stringify(data));
  } catch {
    // ignore quota errors
  }
}

async function mutateOfflineState(
  lang: LangCode,
  updater: (state: AppBootstrapState) => AppBootstrapState
): Promise<AppBootstrapState> {
  const current = await buildOfflineFallback(lang);
  const next = updater(current);
  cacheOfflineState(lang, next);
  return next;
}

let activeOfflineLang: LangCode = 'en';

export const sarmalApi = {
  async fetchState(lang: LangCode): Promise<{ state: AppBootstrapState; offline: boolean }> {
    activeOfflineLang = lang;
    if (isNativeApp()) {
      const local = await buildOfflineFallback(lang);
      return { state: local, offline: true };
    }
    try {
      const res = await fetch(`/api/state?lang=${lang}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as AppBootstrapState;
      cacheOfflineState(lang, data);
      return { state: data, offline: false };
    } catch {
      const fallback = await buildOfflineFallback(lang);
      return { state: fallback, offline: true };
    }
  },

  async updatePreferences(prefs: {
    themePref?: ThemeId;
    targetLang?: LangCode;
    currentCefr?: CefrLevel;
  }): Promise<UserProfile | null> {
    if (prefs.targetLang) activeOfflineLang = prefs.targetLang;
    if (!isNativeApp()) {
      try {
        const res = await fetch('/api/preferences', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(prefs),
        });
        if (res.ok) {
          const data = await res.json();
          return data.user as UserProfile;
        }
      } catch {
        // fall through to local persistence
      }
    }
    const updated = await mutateOfflineState(activeOfflineLang, (st) => ({
      ...st,
      user: {
        ...st.user,
        themePref: prefs.themePref ?? st.user.themePref,
        targetLang: prefs.targetLang ?? st.user.targetLang,
        currentCefr: prefs.currentCefr ?? st.user.currentCefr,
      },
    }));
    return updated.user;
  },

  async saveChunkToVault(chunk: LexicalChunk): Promise<{ item: VaultItem; user?: UserProfile }> {
    if (!isNativeApp()) {
      try {
        const res = await fetch('/api/vault', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chunk }),
        });
        if (res.ok) return await res.json();
      } catch {
        // fall through
      }
    }
    const item = await createInitialVaultItem(chunk, { daysAgo: 0, reps: 1, pinned: true });
    const next = await mutateOfflineState(chunk.lang, (st) => ({
      ...st,
      vault: [item, ...st.vault.filter((v) => v.id !== item.id)],
    }));
    return { item, user: next.user };
  },

  async togglePin(item: VaultItem): Promise<VaultItem> {
    if (!isNativeApp()) {
      try {
        const res = await fetch(`/api/vault/${encodeURIComponent(item.id)}/pin`, {
          method: 'PATCH',
        });
        if (res.ok) {
          const data = await res.json();
          return data.item as VaultItem;
        }
      } catch {
        // fall through
      }
    }
    const nextItem = { ...item, pinnedForStory: !item.pinnedForStory };
    await mutateOfflineState(item.lang, (st) => ({
      ...st,
      vault: st.vault.map((v) => (v.id === nextItem.id ? nextItem : v)),
    }));
    return nextItem;
  },

  async updateVaultItem(
    item: VaultItem,
    updates: Partial<Pick<VaultItem, 'chunkText' | 'translationTr' | 'cefrLevel' | 'exampleSentence' | 'patternNoteTr'>>
  ): Promise<VaultItem> {
    if (!isNativeApp()) {
      try {
        const res = await fetch(`/api/vault/${encodeURIComponent(item.id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(updates),
        });
        if (res.ok) {
          const data = await res.json();
          return data.item as VaultItem;
        }
      } catch {
        // fall through
      }
    }
    const nextItem = { ...item, ...updates };
    await mutateOfflineState(item.lang, (st) => ({
      ...st,
      vault: st.vault.map((v) => (v.id === nextItem.id ? nextItem : v)),
    }));
    return nextItem;
  },

  async deleteVaultItem(id: string): Promise<boolean> {
    if (!isNativeApp()) {
      try {
        const res = await fetch(`/api/vault/${encodeURIComponent(id)}`, {
          method: 'DELETE',
        });
        if (res.ok) return true;
      } catch {
        // fall through
      }
    }
    await mutateOfflineState(activeOfflineLang, (st) => ({
      ...st,
      vault: st.vault.filter((v) => v.id !== id),
    }));
    return true;
  },

  async reviewChunk(
    item: VaultItem,
    input: { usedWhisper?: boolean; fluent?: boolean; lookedUp?: boolean; easy?: boolean }
  ): Promise<{ item: VaultItem; user?: UserProfile }> {
    if (!isNativeApp()) {
      try {
        const res = await fetch(`/api/vault/${encodeURIComponent(item.id)}/review`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(input),
        });
        if (res.ok) return await res.json();
      } catch {
        // fall through
      }
    }
    const updated = await reviewVaultItemNatural(item, {
      usedWhisper: Boolean(input.usedWhisper),
      fluent: input.fluent ?? true,
      lookedUp: input.lookedUp,
      easy: input.easy,
    });
    const next = await mutateOfflineState(item.lang, (st) => ({
      ...st,
      vault: st.vault.map((v) => (v.id === updated.id ? updated : v)),
      user: {
        ...st.user,
        strands: {
          ...st.user.strands,
          languageFocusMinutes: st.user.strands.languageFocusMinutes + 1,
        },
      },
    }));
    return { item: updated, user: next.user };
  },

  async generateTomorrowStory(
    lang: LangCode,
    vault: VaultItem[]
  ): Promise<{ episode: StoryEpisode; coverage: CoverageReport; selectedChunks: VaultItem[]; user?: UserProfile }> {
    if (!isNativeApp()) {
      try {
        const res = await fetch('/api/stories/generate-tomorrow', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ lang }),
        });
        if (res.ok) return await res.json();
      } catch {
        // fall through
      }
    }
    return generateTomorrowStoryEpisode(lang, vault);
  },

  async submitVoiceRecast(params: {
    learnerText: string;
    lang: LangCode;
    targetChunk: string;
    characterName: string;
    durationSec: number;
    usedWhisper: boolean;
  }): Promise<{
    recast: RecastEvent;
    pronunciation: PronunciationReport;
    updatedVaultItem?: VaultItem | null;
    user?: UserProfile;
  }> {
    if (!isNativeApp()) {
      try {
        const res = await fetch('/api/voice/recast', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(params),
        });
        if (res.ok) return await res.json();
      } catch {
        // fall through
      }
    }
    const recast = evaluateConversationalRecast(params);
    const pronunciation = scorePronunciation(
      recast.recastPhrase || params.targetChunk,
      params.learnerText,
      params.lang
    );
    const next = await mutateOfflineState(params.lang, (st) => ({
      ...st,
      user: {
        ...st.user,
        strands: {
          ...st.user.strands,
          outputMinutes: st.user.strands.outputMinutes + 2,
        },
      },
    }));
    return { recast, pronunciation, updatedVaultItem: null, user: next.user };
  },

  async saveFluency432(session: Fluency432SessionResult): Promise<{ session: Fluency432SessionResult; user?: UserProfile }> {
    if (!isNativeApp()) {
      try {
        const res = await fetch('/api/fluency/432', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(session),
        });
        if (res.ok) return await res.json();
      } catch {
        // fall through
      }
    }
    return { session };
  },

  async logStrand(strand: 'input' | 'output' | 'fluency' | 'language_focus', minutes: number, lang: LangCode) {
    if (!isNativeApp()) {
      try {
        const res = await fetch('/api/strands/log', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ strand, minutes, lang }),
        });
        if (res.ok) {
          const data = await res.json();
          return data.user as UserProfile;
        }
      } catch {
        // fall through
      }
    }
    const next = await mutateOfflineState(lang, (st) => {
      const s = { ...st.user.strands };
      if (strand === 'input') s.inputMinutes += minutes;
      else if (strand === 'output') s.outputMinutes += minutes;
      else if (strand === 'fluency') s.fluencyMinutes += minutes;
      else s.languageFocusMinutes += minutes;
      return {
        ...st,
        user: {
          ...st.user,
          totalComprehensionMinutes: st.user.totalComprehensionMinutes + minutes,
          strands: s,
        },
      };
    });
    return next.user;
  },

  async restoreSeedVault(lang: LangCode): Promise<VaultItem[]> {
    const seeds = SEED_CHUNKS.filter((s) => s.chunk.lang === lang);
    const restored: VaultItem[] = [];
    for (const entry of seeds) {
      const saved = await this.saveChunkToVault(entry.chunk);
      restored.push(saved.item);
    }
    return restored;
  },

  analyzeCoverageLocal(text: string, lang: LangCode, knownChunks: string[], targetNew: string[]) {
    return evaluateComprehensibleCoverage(text, lang, knownChunks, targetNew);
  },
};
