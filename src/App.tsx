import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import { SlidersHorizontal, Trash2, Volume2, X } from 'lucide-react';
import type {
  AppBootstrapState,
  CefrLevel,
  LangCode,
  LexicalChunk,
  ThemeId,
  VaultItem,
} from '../shared/types.js';
import { LANG_META, THEMES } from '../shared/themes.js';
import { getPodcastsForLang, type BilingualPodcast } from '../shared/podcasts.js';
import { sarmalApi } from './api/client.js';
import {
  fetchLiveRssNewsNative,
  importCustomTextSmart,
  isNativeApp,
  nativeClearAudioCache,
  subscribeNativeAudioStep,
  syncNativeStatusBar,
  type NativeAudioEngine,
} from './native/liravoNative.js';
import { useSpeech } from './hooks/useSpeech.js';
import { useNaturalAudio, type VoicePreset } from './hooks/useNaturalAudio.js';
import { getVoiceProfile, normalizeVoicePreset, VOICE_PROFILES } from '../shared/voices.js';
import {
  CEFR_OPTIONS,
  DAILY_GOAL_OPTIONS,
  loadAppSettings,
  saveAppSettings,
  SPEED_OPTIONS,
  type AppSettings,
} from '../shared/appSettings.js';
import { LiquidGlassNavbar, type CleanTabId } from './components/LiquidGlassNavbar.js';
import { SarmalLogo } from './components/SarmalLogo.js';
import { Toast } from './components/Toast.js';
import { LandingScreen } from './screens/LandingScreen.js';
import { HomeScreen, type ResumeProgress } from './screens/HomeScreen.js';
import { PodcastPlayerScreen } from './screens/PodcastPlayerScreen.js';
import { VoicePracticeScreen } from './screens/VoicePracticeScreen.js';
import { SavedScreen } from './screens/SavedScreen.js';
import { DocumentReaderScreen } from './screens/DocumentReaderScreen.js';
import { SAMPLE_READER_DOCUMENTS, type UserDocument } from './utils/smartPhraseAnalyzer.js';

const THEME_KEYS: ThemeId[] = ['paper', 'night', 'botanic', 'swiss'];
const LANG_KEYS: LangCode[] = ['en', 'es', 'de', 'ja'];

const LS_GOAL_KEY = 'sarmal_daily_goal_min';
const LS_RESUME_KEY = 'sarmal_resume_v1';
const LS_CUSTOM_TEXTS_KEY = 'sarmal_custom_texts_v1';
const LS_USER_DOCS_KEY = 'liravo_user_docs_v1';
const LS_VOICE_KEY = 'liravo_voice_preset_v1';

function readJsonStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function getGreetingTr(): string {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return 'Günaydın';
  if (hour >= 12 && hour < 18) return 'İyi günler';
  return 'İyi akşamlar';
}

function formatTodayShortTr(): string {
  try {
    return new Intl.DateTimeFormat('tr-TR', {
      day: 'numeric',
      month: 'long',
      weekday: 'long',
    }).format(new Date());
  } catch {
    return 'Bugün';
  }
}

export function App() {
  const [themeId, setThemeId] = useState<ThemeId>('paper');
  const [lang, setLang] = useState<LangCode>('en');
  const [voicePreset, setVoicePreset] = useState<VoicePreset>(() => {
    try {
      return normalizeVoicePreset(localStorage.getItem(LS_VOICE_KEY));
    } catch {
      return 'voice_1';
    }
  });
  const [appSettings, setAppSettings] = useState<AppSettings>(() => loadAppSettings());
  const [activeTab, setActiveTab] = useState<CleanTabId>(0);
  const [sleepView, setSleepView] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [readerOpen, setReaderOpen] = useState(false);

  const [dailyGoalMinutes, setDailyGoalMinutes] = useState<number>(() =>
    readJsonStorage<number>(LS_GOAL_KEY, 15)
  );
  const [resumeProgress, setResumeProgress] = useState<ResumeProgress | null>(() =>
    readJsonStorage<ResumeProgress | null>(LS_RESUME_KEY, null)
  );
  const [customPodcasts, setCustomPodcasts] = useState<BilingualPodcast[]>(() =>
    readJsonStorage<BilingualPodcast[]>(LS_CUSTOM_TEXTS_KEY, [])
  );
  const [userDocs, setUserDocs] = useState<UserDocument[]>(() =>
    readJsonStorage<UserDocument[]>(LS_USER_DOCS_KEY, [])
  );
  const [playerStartSegIdx, setPlayerStartSegIdx] = useState<number>(0);
  const [autoStartQuiz, setAutoStartQuiz] = useState<boolean>(false);

  const [data, setData] = useState<AppBootstrapState | null>(null);
  const [podcasts, setPodcasts] = useState<BilingualPodcast[]>(() => getPodcastsForLang('en'));
  const [loadingLiveNews, setLoadingLiveNews] = useState(false);
  const [activePodcastId, setActivePodcastId] = useState<string>('world-greece-aesop-wolf');
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [activeAudioEngine, setActiveAudioEngine] = useState<NativeAudioEngine | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isNativeApp()) return;
    let dispose: (() => void) | null = null;
    subscribeNativeAudioStep((ev) => {
      if (ev.engine) setActiveAudioEngine(ev.engine);
    }).then((unsub) => {
      dispose = unsub;
    });
    return () => {
      dispose?.();
    };
  }, []);

  const speechMic = useSpeech(lang);
  const audio = useNaturalAudio(voicePreset);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 2200);
  }, []);

  const fetchPodcastsWithLive = useCallback(
    async (targetLang: LangCode, refresh = false) => {
      const localCurated = getPodcastsForLang(targetLang);
      setPodcasts(localCurated);

      if (isNativeApp()) {
        setLoadingLiveNews(true);
        try {
          const liveNative = await fetchLiveRssNewsNative(targetLang, refresh);
          if (liveNative.length > 0) {
            const hasLiveBriefing = liveNative.some((p) => p.isBriefing);
            const liveTitles = new Set(
              liveNative.map((p) => (p.titleTarget || p.title).trim().toLowerCase())
            );
            const filteredCurated = localCurated.filter((p) => {
              if (hasLiveBriefing && p.isBriefing) return false;
              return !liveTitles.has((p.titleTarget || p.title).trim().toLowerCase());
            });
            setPodcasts([...liveNative, ...filteredCurated]);
            if (refresh) {
              showToast(`${liveNative.length} canlı haber güncellendi`);
            }
          } else if (refresh) {
            showToast('Canlı haberler şu an alınamadı');
          }
        } catch {
          // stay on rich curated offline catalog
        } finally {
          setLoadingLiveNews(false);
        }
        return;
      }

      if (targetLang !== 'en') return;

      setLoadingLiveNews(true);
      try {
        const url = `/api/podcasts?lang=${targetLang}${refresh ? '&refresh=1' : ''}`;
        const res = await fetch(url);
        if (res.ok) {
          const json = (await res.json()) as { podcasts: BilingualPodcast[]; liveCount?: number };
          if (json.podcasts && json.podcasts.length > 0) {
            setPodcasts(json.podcasts);
            if (refresh && json.liveCount) {
              showToast(`${json.liveCount} haber güncellendi`);
            }
          }
        }
      } catch {
        // stay on rich local stories & curated news offline
      } finally {
        setLoadingLiveNews(false);
      }
    },
    [showToast]
  );

  const langRef = useRef(lang);
  langRef.current = lang;
  const fetchLiveRef = useRef(fetchPodcastsWithLive);
  fetchLiveRef.current = fetchPodcastsWithLive;

  const loadState = useCallback(
    async (targetLang: LangCode, applyUserTheme = false) => {
      const res = await sarmalApi.fetchState(targetLang);
      setData(res.state);
      if (applyUserTheme && res.state.user.themePref) {
        setThemeId(res.state.user.themePref);
      }
      const pods = getPodcastsForLang(targetLang);
      if (pods.length > 0) {
        setActivePodcastId((prev) => (pods.some((p) => p.id === prev) ? prev : pods[0].id));
      }
      fetchPodcastsWithLive(targetLang, false);
    },
    [fetchPodcastsWithLive]
  );

  useEffect(() => {
    loadState(lang, true);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        fetchLiveRef.current(langRef.current, false);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    let stateHandlePromise: Promise<{ remove: () => Promise<void> }> | null = null;
    let urlHandlePromise: Promise<{ remove: () => Promise<void> }> | null = null;
    if (isNativeApp()) {
      stateHandlePromise = CapacitorApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive) {
          fetchLiveRef.current(langRef.current, false);
        }
      });
      urlHandlePromise = CapacitorApp.addListener('appUrlOpen', ({ url }) => {
        const target = String(url ?? '').toLowerCase();
        if (!target.startsWith('liravo://')) return;
        setSettingsOpen(false);
        setReaderOpen(false);
        setSleepView(false);
        if (target.includes('words')) {
          audio.stop();
          setAutoStartQuiz(false);
          setActiveTab(4);
        } else if (target.includes('explore')) {
          audio.stop();
          setActiveTab(1);
          fetchLiveRef.current(langRef.current, false);
        } else if (target.includes('speak')) {
          audio.stop();
          setActiveTab(3);
        } else if (target.includes('story')) {
          setActiveTab(2);
        }
      });
    }

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      stateHandlePromise?.then((h) => h.remove()).catch(() => undefined);
      urlHandlePromise?.then((h) => h.remove()).catch(() => undefined);
    };
  }, []);

  const allPodcasts = useMemo(() => {
    const seen = new Set<string>();
    const langCustom: BilingualPodcast[] = [];
    for (const c of customPodcasts) {
      if (c.lang !== lang) continue;
      const sig = `${(c.titleTarget || c.title).toLowerCase()}::${(c.segments[0]?.targetText || '').toLowerCase()}`;
      if (seen.has(sig)) continue;
      seen.add(sig);
      langCustom.push(c);
    }
    return [...langCustom, ...podcasts];
  }, [customPodcasts, podcasts, lang]);

  const activePodcast = allPodcasts.find((p) => p.id === activePodcastId) ?? allPodcasts[0];

  const isSleepDark = activeTab === 2 && (sleepView || Boolean(activePodcast?.isSleepFriendly));
  const baseTheme = THEMES[themeId];
  const activeTheme = isSleepDark ? THEMES.night : baseTheme;

  useEffect(() => {
    document.body.style.backgroundColor = activeTheme.bg;
    document.body.style.color = activeTheme.ink;
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', activeTheme.bg);
    syncNativeStatusBar(activeTheme.dark).catch(() => undefined);
  }, [activeTheme.bg, activeTheme.ink, activeTheme.dark]);

  const handleSelectTheme = async (next: ThemeId) => {
    setThemeId(next);
    await sarmalApi.updatePreferences({ themePref: next });
  };

  const handleSelectLang = async (next: LangCode) => {
    audio.stop();
    speechMic.stopListening();
    setLang(next);
    await sarmalApi.updatePreferences({ targetLang: next });
    await loadState(next, false);
    showToast(LANG_META[next].nameTr);
  };

  const handleChangeDailyGoal = (mins: number) => {
    setDailyGoalMinutes(mins);
    try {
      localStorage.setItem(LS_GOAL_KEY, JSON.stringify(mins));
    } catch {
      // ignore
    }
    showToast(`Hedef: ${mins} dk`);
  };

  const handleChangeCefr = async (level: CefrLevel) => {
    const updatedUser = await sarmalApi.updatePreferences({ currentCefr: level });
    if (updatedUser) {
      setData((prev) => (prev ? { ...prev, user: updatedUser } : prev));
    }
    showToast(`Seviye: ${level}`);
  };

  const handleStartPodcast = (podcastId: string, enableSleep = false, startSegmentIdx = 0) => {
    audio.stop();
    setAutoStartQuiz(false);
    setPlayerStartSegIdx(startSegmentIdx);
    setActivePodcastId(podcastId);
    setSleepView(enableSleep);
    if (enableSleep) {
      audio.toggleAmbient(true);
    }
    setActiveTab(2);
  };

  const handleProgressChange = useCallback(
    (podcastId: string, segmentIdx: number, totalSegments: number, title: string) => {
      const next: ResumeProgress = { podcastId, segmentIdx, totalSegments, title };
      setResumeProgress(next);
      try {
        localStorage.setItem(LS_RESUME_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
    },
    []
  );

  const handleImportCustomText = async (params: { title: string; text: string; level: CefrLevel }) => {
    const imported = await importCustomTextSmart({ ...params, lang });
    if (!imported) {
      showToast('Metin eklenemedi');
      return;
    }
    const sig = `${(imported.titleTarget || imported.title).toLowerCase()}::${(
      imported.segments[0]?.targetText || ''
    ).toLowerCase()}`;
    const deduped = customPodcasts.filter(
      (c) =>
        `${(c.titleTarget || c.title).toLowerCase()}::${(c.segments[0]?.targetText || '').toLowerCase()}` !==
        sig
    );
    const nextCustom = [imported, ...deduped].slice(0, 12);
    setCustomPodcasts(nextCustom);
    try {
      localStorage.setItem(LS_CUSTOM_TEXTS_KEY, JSON.stringify(nextCustom));
    } catch {
      // ignore
    }
    showToast('Metin hazır');
    handleStartPodcast(imported.id, false, 0);
  };

  const handleOpenQuickQuiz = () => {
    audio.stop();
    setSleepView(false);
    setAutoStartQuiz(true);
    setActiveTab(4);
  };

  const handleSavePhrase = async (chunk: LexicalChunk) => {
    if (!data) return;
    const exists = data.vault.some((v) => v.chunkText.toLowerCase() === chunk.chunkText.toLowerCase());
    if (exists) {
      showToast('Zaten kayıtlı');
      return;
    }
    const res = await sarmalApi.saveChunkToVault(chunk);
    setData((prev) =>
      prev ? { ...prev, vault: [res.item, ...prev.vault], user: res.user ?? prev.user } : prev
    );
    showToast(`Kaydedildi: ${chunk.chunkText}`);
  };

  const handleUpdateWord = async (
    item: VaultItem,
    updates: Partial<Pick<VaultItem, 'chunkText' | 'translationTr' | 'cefrLevel' | 'exampleSentence' | 'patternNoteTr'>>
  ) => {
    const updated = await sarmalApi.updateVaultItem(item, updates);
    setData((prev) =>
      prev ? { ...prev, vault: prev.vault.map((v) => (v.id === updated.id ? updated : v)) } : prev
    );
    showToast('Güncellendi');
  };

  const handleDeleteWord = async (id: string) => {
    const ok = await sarmalApi.deleteVaultItem(id);
    if (ok) {
      setData((prev) => (prev ? { ...prev, vault: prev.vault.filter((v) => v.id !== id) } : prev));
    }
  };

  const handleRestoreSampleWords = async () => {
    const restored = await sarmalApi.restoreSeedVault(lang);
    if (restored.length > 0) {
      setData((prev) => (prev ? { ...prev, vault: [...restored, ...prev.vault] } : prev));
      showToast(`${restored.length} örnek kelime yüklendi`);
    }
  };

  const handleAddUserDoc = (doc: UserDocument) => {
    setUserDocs((prev) => {
      const next = [doc, ...prev.filter((d) => d.id !== doc.id)].slice(0, 20);
      try {
        localStorage.setItem(LS_USER_DOCS_KEY, JSON.stringify(next));
      } catch {
        // ignore quota
      }
      return next;
    });
  };

  const handleDeleteUserDoc = (docId: string) => {
    setUserDocs((prev) => {
      const next = prev.filter((d) => d.id !== docId);
      try {
        localStorage.setItem(LS_USER_DOCS_KEY, JSON.stringify(next));
      } catch {
        // ignore quota
      }
      return next;
    });
    showToast('Belge silindi');
  };

  const handleOpenReader = () => {
    audio.stop();
    setSleepView(false);
    setReaderOpen(true);
  };

  const handleToggleStar = async (item: VaultItem) => {
    const updated = await sarmalApi.togglePin(item);
    setData((prev) =>
      prev ? { ...prev, vault: prev.vault.map((v) => (v.id === updated.id ? updated : v)) } : prev
    );
  };

  const handleRecallGrade = async (item: VaultItem, grade: 'again' | 'hard' | 'good') => {
    const res = await sarmalApi.reviewChunk(item, {
      usedWhisper: grade === 'again',
      fluent: grade === 'good',
      lookedUp: grade === 'hard',
      easy: false,
    });
    setData((prev) =>
      prev
        ? {
            ...prev,
            vault: prev.vault.map((v) => (v.id === res.item.id ? res.item : v)),
            user: res.user ?? prev.user,
          }
        : prev
    );
  };

  const handleLogSpeaking = async () => {
    const updatedUser = await sarmalApi.logStrand('output', 1, lang);
    if (updatedUser) {
      setData((prev) => (prev ? { ...prev, user: updatedUser } : prev));
    }
  };

  const handleLogListening = async () => {
    const updatedUser = await sarmalApi.logStrand('input', 1, lang);
    if (updatedUser) {
      setData((prev) => (prev ? { ...prev, user: updatedUser } : prev));
    }
  };

  const handlePreviewVoice = (preset: VoicePreset, label: string) => {
    audio.stop();
    setVoicePreset(preset);
    try {
      localStorage.setItem(LS_VOICE_KEY, preset);
    } catch {
      // ignore storage errors
    }
    const profile = getVoiceProfile(preset);
    const targetSample: Record<LangCode, string> = {
      en: 'Good morning, let us enjoy a calm story together.',
      es: 'Buenos días, disfrutemos juntos de una historia tranquila.',
      de: 'Guten Morgen, lass uns gemeinsam eine ruhige Geschichte hören.',
      ja: 'おはようございます。一緒に物語を聞きましょう。',
    };
    audio.playStitchedSegment(
      [
        { text: profile.previewTr, lang: 'tr', pauseAfterMs: 260 },
        { text: targetSample[lang] ?? targetSample.en, lang, pauseAfterMs: 140 },
      ],
      0.98,
      undefined,
      preset
    );
    showToast(label);
  };

  const updateAppSetting = useCallback(
    <K extends keyof AppSettings>(key: K, value: AppSettings[K], toastText?: string) => {
      setAppSettings((prev) => {
        const next = { ...prev, [key]: value };
        saveAppSettings(next);
        return next;
      });
      if (toastText) showToast(toastText);
    },
    [showToast]
  );

  const handleClearAudioCache = async () => {
    audio.stop();
    const clearedMb = await nativeClearAudioCache();
    showToast(clearedMb > 0 ? `${clearedMb} MB ses önbelleği temizlendi` : 'Ses önbelleği temizlendi');
  };

  const handleCloseSettings = useCallback(() => {
    audio.stop();
    setSettingsOpen(false);
  }, [audio]);

  useEffect(() => {
    if (!settingsOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleCloseSettings();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [settingsOpen, handleCloseSettings]);

  if (!data || !activePodcast) {
    return (
      <div className="fixed inset-0 flex items-center justify-center">
        <div className="f-head text-lg opacity-70">Liravo</div>
      </div>
    );
  }

  const todayMinutes = Math.max(
    0,
    Math.round(
      (data.user.strands.inputMinutes +
        data.user.strands.outputMinutes +
        data.user.strands.fluencyMinutes +
        data.user.strands.languageFocusMinutes) %
        120
    )
  );
  const streakDays = Math.max(1, data.user.weeklyDaysDone.length);
  const totalDocumentsCount = userDocs.length + SAMPLE_READER_DOCUMENTS.length;
  const isFixedViewportTab = activeTab === 2 || activeTab === 3;

  return (
    <div
      className="fixed inset-0 flex flex-col overflow-hidden transition-colors duration-300"
      style={{ background: activeTheme.bg, color: activeTheme.ink }}
    >
      {readerOpen ? (
        <DocumentReaderScreen
          theme={baseTheme}
          lang={lang}
          vault={data.vault}
          documents={userDocs}
          onAddDocument={handleAddUserDoc}
          onDeleteDocument={handleDeleteUserDoc}
          onSavePhrase={handleSavePhrase}
          onPlayNatural={(text, langCode) => {
            audio.playClip(text, langCode || lang, 0.96);
          }}
          onBack={() => {
            audio.stop();
            setReaderOpen(false);
          }}
          onNotify={showToast}
        />
      ) : (
        <div
          aria-hidden={settingsOpen || undefined}
          className="flex-1 min-h-0 flex flex-col overflow-hidden"
        >
          {/* Pinned Native-App Header (NEVER scrolls under iPhone Dynamic Island / Status Bar!) */}
          {activeTab !== 2 && (
            <header
              data-testid="app-header"
              className={`shrink-0 w-full ${activeTab === 1 ? 'max-w-5xl' : 'max-w-2xl'} mx-auto px-4 pb-2 flex items-center justify-between gap-3 transition-all`}
              style={{ paddingTop: 'calc(var(--safe-top, 0px) + 10px)' }}
            >
              <button
                type="button"
                onClick={() => {
                  setSleepView(false);
                  setAutoStartQuiz(false);
                  setActiveTab(0);
                }}
                className="flex items-center gap-2.5 bg-transparent border-0 p-0 min-h-[44px] cursor-pointer text-left min-w-0"
              >
                <SarmalLogo
                  accent={activeTheme.accent}
                  accentInk={activeTheme.accentInk}
                  size={activeTab === 0 ? 34 : 28}
                />
                {activeTab === 0 ? (
                  <div className="min-w-0 leading-tight">
                    <div className="text-[11px] font-semibold tracking-wide truncate" style={{ color: activeTheme.mute }}>
                      {formatTodayShortTr()}
                    </div>
                    <h1 className="f-head text-[20px] sm:text-[23px] leading-tight m-0 truncate" style={{ color: activeTheme.ink }}>
                      {getGreetingTr()}
                    </h1>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 min-w-0">
                    <h1 className="f-head text-[20px] sm:text-[23px] leading-none m-0 truncate" style={{ color: activeTheme.ink }}>
                      {activeTab === 1 ? 'Keşfet' : activeTab === 3 ? 'Konuş' : 'Kelimelerim'}
                    </h1>
                    {activeTab === 4 && (
                      <span
                        className="f-mono text-[11.5px] px-2 py-0.5 rounded-full shrink-0"
                        style={{ background: activeTheme.surface, color: activeTheme.mute }}
                      >
                        {data.vault.length}
                      </span>
                    )}
                  </div>
                )}
              </button>

              <button
                type="button"
                aria-label="Ses ve ayarlar"
                onClick={() => setSettingsOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 min-h-[40px] rounded-full text-[12.5px] font-bold border-0 cursor-pointer transition active:scale-95 shrink-0 card-elevated"
                style={{
                  background: activeTheme.card,
                  color: activeTheme.ink,
                  border: `1px solid ${activeTheme.border}`,
                }}
              >
                <span style={{ color: activeTheme.accent }}>{LANG_META[lang].shortLabel}</span>
                <span className="opacity-25">·</span>
                <span>{getVoiceProfile(voicePreset).shortLabel}</span>
                <SlidersHorizontal size={13} className="opacity-65 ml-0.5" />
              </button>
            </header>
          )}

          {/* Inner Native Scroll/Stage Viewport (Strict Clearance Above Floating Bottom Dock!) */}
          <main
            data-testid="app-main"
            className={`flex-1 min-h-0 w-full ${activeTab === 1 ? 'max-w-5xl' : 'max-w-2xl'} mx-auto px-4 pt-1 transition-all ${
              isFixedViewportTab ? 'overflow-hidden flex flex-col' : 'app-scroll'
            }`}
            style={{
              paddingBottom:
                activeTab === 3
                  ? 'max(calc(max(10px, var(--safe-bottom, 0px)) + 70px), calc(var(--keyboard-height, 0px) + 10px))'
                  : isFixedViewportTab
                  ? 'calc(max(10px, var(--safe-bottom, 0px)) + 70px)'
                  : 'calc(max(10px, var(--safe-bottom, 0px)) + 88px)',
            }}
          >
            {activeTab === 0 && (
              <LandingScreen
                theme={activeTheme}
                lang={lang}
                podcasts={allPodcasts}
                todayMinutes={todayMinutes}
                dailyGoalMinutes={dailyGoalMinutes}
                streakDays={streakDays}
                weeklyDaysDone={data.user.weeklyDaysDone}
                savedWordCount={data.vault.length}
                dueReviewCount={data.vault.filter((v) => v.retrievability < 85).length}
                documentCount={totalDocumentsCount}
                currentCefr={data.user.currentCefr}
                doneListen={data.user.strands.inputMinutes >= 5}
                doneSpeak={data.user.strands.outputMinutes >= 2}
                doneQuiz={data.user.strands.languageFocusMinutes >= 2}
                resumeProgress={resumeProgress}
                onChangeDailyGoal={handleChangeDailyGoal}
                onChangeCefr={handleChangeCefr}
                onStartPodcast={handleStartPodcast}
                onPlayPhrase={(text) => {
                  audio.playClip(text, lang, appSettings.defaultRate);
                }}
                onSavePhrase={handleSavePhrase}
                onOpenExplore={() => setActiveTab(1)}
                onOpenSpeak={() => {
                  audio.stop();
                  setAutoStartQuiz(false);
                  setActiveTab(3);
                }}
                onOpenQuickQuiz={handleOpenQuickQuiz}
                onOpenWords={() => {
                  audio.stop();
                  setAutoStartQuiz(false);
                  setActiveTab(4);
                }}
                onOpenReader={handleOpenReader}
              />
            )}

            {activeTab === 1 && (
              <HomeScreen
                theme={activeTheme}
                lang={lang}
                podcasts={allPodcasts}
                loadingLiveNews={loadingLiveNews}
                currentCefr={data.user.currentCefr}
                onRefreshLiveNews={() => fetchPodcastsWithLive(lang, true)}
                onStartPodcast={handleStartPodcast}
                onOpenReader={handleOpenReader}
                onImportCustomText={handleImportCustomText}
              />
            )}

            {activeTab === 2 && (
              <PodcastPlayerScreen
                theme={activeTheme}
                podcast={activePodcast}
                voicePreset={voicePreset}
                vault={data.vault}
                initialSegmentIdx={playerStartSegIdx}
                sleepDarkMode={sleepView}
                loadingAudio={audio.loadingAudio}
                ambientOn={audio.ambientOn}
                fontScale={appSettings.fontScale}
                autoAdvance={appSettings.autoAdvance}
                showTranslations={appSettings.showTranslations}
                defaultRate={appSettings.defaultRate}
                onBackHome={() => {
                  setSleepView(false);
                  setActiveTab(0);
                }}
                onOpenSettings={() => setSettingsOpen(true)}
                onProgressChange={handleProgressChange}
                onPlaySingle={audio.playClip}
                onPlayStitchedSegment={audio.playStitchedSegment}
                onPrefetchStitchedSegment={audio.prefetchStitchedSegment}
                onWarmServerSegments={audio.warmServerSegments}
                onUpdateMediaSession={audio.updateMediaSession}
                onStopAudio={audio.stop}
                onToggleAmbient={audio.toggleAmbient}
                onSavePhrase={handleSavePhrase}
                onLogListeningMinute={handleLogListening}
                onNotify={showToast}
              />
            )}

            {activeTab === 3 && (
              <VoicePracticeScreen
                theme={activeTheme}
                lang={lang}
                cefrLevel={data.user.currentCefr}
                activeArticle={activePodcast}
                isListening={speechMic.isListening}
                transcript={speechMic.transcript}
                audioLevel={speechMic.audioLevel}
                autoSendVoice={appSettings.autoSendVoice}
                cadenceMode={appSettings.coachCadence}
                correctionMode={appSettings.coachCorrection}
                onToggleAutoSendVoice={(next) => updateAppSetting('autoSendVoice', next)}
                onStartListening={speechMic.startListening}
                onStopListening={speechMic.stopListening}
                onCancelListening={speechMic.cancelListening}
                onPlayNatural={(text, rate) => {
                  audio.playClip(text, lang, rate ?? 0.96);
                }}
                onSavePhrase={handleSavePhrase}
                onLogSpeakingMinute={handleLogSpeaking}
                onNotify={showToast}
              />
            )}

            {activeTab === 4 && (
              <SavedScreen
                theme={activeTheme}
                lang={lang}
                vault={data.vault}
                autoStartQuiz={autoStartQuiz}
                onConsumeAutoQuiz={() => setAutoStartQuiz(false)}
                onPlayNatural={(text) => {
                  audio.playClip(text, lang, 0.96);
                }}
                onAddCustomWord={handleSavePhrase}
                onUpdateWord={handleUpdateWord}
                onDeleteWord={handleDeleteWord}
                onToggleStar={handleToggleStar}
                onRecallGrade={handleRecallGrade}
                onRestoreSamples={handleRestoreSampleWords}
                onNotify={showToast}
              />
            )}
          </main>

          {/* Floating Translucent Liquid Glass 5-Tab Navbar */}
          <LiquidGlassNavbar
            activeTab={activeTab}
            theme={baseTheme}
            forceDark={isSleepDark}
            onSelectTab={(tab) => {
              setAutoStartQuiz(false);
              if (tab !== 2) setSleepView(false);
              if (tab === 3 || tab === 4) {
                audio.stop();
              }
              setActiveTab(tab);
            }}
          />
        </div>
      )}

      {/* Tactile iOS Bottom Sheet Settings (Cohesive Single Brand Accent + 44pt Targets) */}
      {settingsOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Ayarlar"
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
          onClick={handleCloseSettings}
        >
          <div
            className="w-full sm:max-w-sm rounded-t-[28px] sm:rounded-[28px] p-5 sm:pb-5 space-y-4 shadow-2xl max-h-[88vh] app-scroll sheet-rise"
            style={{
              background: activeTheme.card,
              color: activeTheme.ink,
              paddingBottom: 'calc(var(--safe-bottom, 0px) + 22px)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="w-9 h-1 rounded-full mx-auto sm:hidden opacity-20"
              style={{ background: activeTheme.ink }}
            />
            <div className="flex items-center justify-between">
              <h2 className="f-head text-[20px] m-0">Ayarlar</h2>
              <button
                type="button"
                aria-label="Kapat"
                onClick={handleCloseSettings}
                className="w-[44px] h-[44px] rounded-full flex items-center justify-center border-0 cursor-pointer"
                style={{ background: activeTheme.surface, color: activeTheme.ink }}
              >
                <X size={17} />
              </button>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="text-[12px] font-bold uppercase tracking-wide" style={{ color: activeTheme.mute }}>
                  Konuşma Sesi
                </div>
                {activeAudioEngine && (
                  <span
                    className="text-[11px] font-bold px-2.5 py-0.5 rounded-full"
                    style={{ background: activeTheme.accentSoft, color: activeTheme.accent }}
                  >
                    {activeAudioEngine === 'studio-cloud'
                      ? 'Stüdyo HD'
                      : activeAudioEngine === 'studio-device'
                        ? 'Cihaz İçi Nöral'
                        : 'Sistem Sesi'}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2">
                {VOICE_PROFILES.map((v) => {
                  const active = voicePreset === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => handlePreviewVoice(v.id, `${v.label} · ${v.subtitleTr}`)}
                      className="px-3.5 min-h-[54px] py-2.5 rounded-2xl text-left border-0 cursor-pointer transition flex items-center justify-between gap-2 active:scale-[0.98]"
                      style={{
                        background: active ? activeTheme.accent : activeTheme.surface,
                        color: active ? activeTheme.accentInk : activeTheme.ink,
                      }}
                    >
                      <div className="min-w-0">
                        <div className="text-[14px] font-bold truncate">{v.label}</div>
                        <div className="text-[11.5px] opacity-80 truncate">{v.subtitleTr}</div>
                      </div>
                      <Volume2 size={15} className="opacity-80 shrink-0" />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Okuma & Dinleme Ayarları */}
            <div className="space-y-2.5 pt-2.5" style={{ borderTop: `1px solid ${activeTheme.border}` }}>
              <div className="text-[12px] font-bold uppercase tracking-wide" style={{ color: activeTheme.mute }}>
                Okuma & Dinleme
              </div>

              <div className="space-y-1.5">
                <div className="text-[12px] font-semibold" style={{ color: activeTheme.mute }}>
                  Varsayılan Okuma Hızı
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {SPEED_OPTIONS.map((sp) => {
                    const active = Math.abs(appSettings.defaultRate - sp.value) < 0.03;
                    return (
                      <button
                        key={sp.label}
                        type="button"
                        onClick={() => updateAppSetting('defaultRate', sp.value, `Hız: ${sp.label}`)}
                        className="min-h-[42px] py-2 rounded-xl f-mono text-[13px] border-0 cursor-pointer transition"
                        style={{
                          background: active ? activeTheme.accent : activeTheme.surface,
                          color: active ? activeTheme.accentInk : activeTheme.ink,
                        }}
                      >
                        {sp.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-[12px] font-semibold" style={{ color: activeTheme.mute }}>
                  Yazı Boyutu
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'sm', label: 'Küçük' },
                      { id: 'md', label: 'Normal' },
                      { id: 'lg', label: 'Büyük' },
                    ] as const
                  ).map((fs) => {
                    const active = appSettings.fontScale === fs.id;
                    return (
                      <button
                        key={fs.id}
                        type="button"
                        onClick={() => updateAppSetting('fontScale', fs.id)}
                        className="min-h-[42px] py-2 rounded-xl text-[13px] font-bold border-0 cursor-pointer transition"
                        style={{
                          background: active ? activeTheme.accent : activeTheme.surface,
                          color: active ? activeTheme.accentInk : activeTheme.ink,
                        }}
                      >
                        {fs.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => updateAppSetting('autoAdvance', !appSettings.autoAdvance)}
                  className="px-3 min-h-[44px] py-2.5 rounded-xl text-left border-0 cursor-pointer flex items-center justify-between gap-2"
                  style={{ background: activeTheme.surface, color: activeTheme.ink }}
                >
                  <span className="text-[12.5px] font-bold">Oto İlerlet</span>
                  <span
                    className="text-[11px] font-extrabold px-2 py-0.5 rounded-full"
                    style={{
                      background: appSettings.autoAdvance ? activeTheme.accent : activeTheme.card,
                      color: appSettings.autoAdvance ? activeTheme.accentInk : activeTheme.mute,
                    }}
                  >
                    {appSettings.autoAdvance ? 'Açık' : 'Kapalı'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => updateAppSetting('showTranslations', !appSettings.showTranslations)}
                  className="px-3 min-h-[44px] py-2.5 rounded-xl text-left border-0 cursor-pointer flex items-center justify-between gap-2"
                  style={{ background: activeTheme.surface, color: activeTheme.ink }}
                >
                  <span className="text-[12.5px] font-bold">TR Çeviri</span>
                  <span
                    className="text-[11px] font-extrabold px-2 py-0.5 rounded-full"
                    style={{
                      background: appSettings.showTranslations ? activeTheme.accent : activeTheme.card,
                      color: appSettings.showTranslations ? activeTheme.accentInk : activeTheme.mute,
                    }}
                  >
                    {appSettings.showTranslations ? 'Açık' : 'Kapalı'}
                  </span>
                </button>
              </div>
            </div>

            {/* Konuşma Koçu Ayarları */}
            <div className="space-y-2.5 pt-2.5" style={{ borderTop: `1px solid ${activeTheme.border}` }}>
              <div className="text-[12px] font-bold uppercase tracking-wide" style={{ color: activeTheme.mute }}>
                Konuşma Koçu
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => updateAppSetting('coachCadence', 'natural', 'Doğal sohbet akışı')}
                  className="min-h-[42px] py-2 rounded-xl text-[12.5px] font-bold border-0 cursor-pointer transition"
                  style={{
                    background: appSettings.coachCadence === 'natural' ? activeTheme.accent : activeTheme.surface,
                    color: appSettings.coachCadence === 'natural' ? activeTheme.accentInk : activeTheme.ink,
                  }}
                >
                  Doğal (Az Soru)
                </button>
                <button
                  type="button"
                  onClick={() => updateAppSetting('coachCadence', 'guided', 'Rehberli sohbet akışı')}
                  className="min-h-[42px] py-2 rounded-xl text-[12.5px] font-bold border-0 cursor-pointer transition"
                  style={{
                    background: appSettings.coachCadence === 'guided' ? activeTheme.accent : activeTheme.surface,
                    color: appSettings.coachCadence === 'guided' ? activeTheme.accentInk : activeTheme.ink,
                  }}
                >
                  Rehberli
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => updateAppSetting('autoSendVoice', true)}
                  className="min-h-[42px] py-2 rounded-xl text-[12.5px] font-bold border-0 cursor-pointer transition"
                  style={{
                    background: appSettings.autoSendVoice ? activeTheme.accent : activeTheme.surface,
                    color: appSettings.autoSendVoice ? activeTheme.accentInk : activeTheme.ink,
                  }}
                >
                  Mikrofon: Oto Gönder
                </button>
                <button
                  type="button"
                  onClick={() => updateAppSetting('autoSendVoice', false)}
                  className="min-h-[42px] py-2 rounded-xl text-[12.5px] font-bold border-0 cursor-pointer transition"
                  style={{
                    background: !appSettings.autoSendVoice ? activeTheme.accent : activeTheme.surface,
                    color: !appSettings.autoSendVoice ? activeTheme.accentInk : activeTheme.ink,
                  }}
                >
                  Önce Kontrol Et
                </button>
              </div>
            </div>

            {/* Öğrenme & Hedef */}
            <div className="space-y-2.5 pt-2.5" style={{ borderTop: `1px solid ${activeTheme.border}` }}>
              <div className="text-[12px] font-bold uppercase tracking-wide" style={{ color: activeTheme.mute }}>
                Dil, Seviye & Hedef
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {LANG_KEYS.map((lk) => {
                  const active = lang === lk;
                  return (
                    <button
                      key={lk}
                      type="button"
                      onClick={() => handleSelectLang(lk)}
                      className="min-h-[42px] py-2 rounded-xl text-[12.5px] font-bold border-0 cursor-pointer transition"
                      style={{
                        background: active ? activeTheme.accent : activeTheme.surface,
                        color: active ? activeTheme.accentInk : activeTheme.ink,
                      }}
                    >
                      {LANG_META[lk].nameTr}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                {CEFR_OPTIONS.map((lvl) => {
                  const active = data.user.currentCefr === lvl;
                  return (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => handleChangeCefr(lvl)}
                      className="min-h-[40px] py-1.5 rounded-xl f-mono text-[13px] border-0 cursor-pointer transition"
                      style={{
                        background: active ? activeTheme.accent : activeTheme.surface,
                        color: active ? activeTheme.accentInk : activeTheme.ink,
                      }}
                    >
                      {lvl}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-5 gap-1.5">
                {DAILY_GOAL_OPTIONS.map((mins) => {
                  const active = dailyGoalMinutes === mins;
                  return (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => handleChangeDailyGoal(mins)}
                      className="min-h-[40px] py-1.5 rounded-xl f-mono text-[12px] border-0 cursor-pointer transition"
                      style={{
                        background: active ? activeTheme.accent : activeTheme.surface,
                        color: active ? activeTheme.accentInk : activeTheme.ink,
                      }}
                    >
                      {mins} dk
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Görünüm & Depolama */}
            <div className="space-y-2.5 pt-2.5" style={{ borderTop: `1px solid ${activeTheme.border}` }}>
              <div className="text-[12px] font-bold uppercase tracking-wide" style={{ color: activeTheme.mute }}>
                Tema & Depolama
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {THEME_KEYS.map((tk) => {
                  const active = themeId === tk;
                  return (
                    <button
                      key={tk}
                      type="button"
                      onClick={() => handleSelectTheme(tk)}
                      className="min-h-[42px] py-2 rounded-xl text-[12.5px] font-bold border-0 cursor-pointer transition"
                      style={{
                        background: active ? activeTheme.accent : activeTheme.surface,
                        color: active ? activeTheme.accentInk : activeTheme.ink,
                      }}
                    >
                      {THEMES[tk].label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={handleClearAudioCache}
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl text-[13px] font-bold border-0 cursor-pointer flex items-center justify-center gap-2 transition"
                style={{ background: activeTheme.surface, color: activeTheme.ink }}
              >
                <Trash2 size={14} style={{ color: activeTheme.mute }} />
                <span>Ses Önbelleğini Temizle</span>
              </button>
            </div>

            <div
              className="pt-3 flex items-center justify-between text-[12.5px] font-semibold"
              style={{ borderTop: `1px solid ${activeTheme.border}`, color: activeTheme.mute }}
            >
              <span>Liravo v1.6</span>
              <div className="flex items-center gap-4">
                <a
                  href="https://tahafirat.github.io/liravo/privacy.html"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="no-underline py-2"
                  style={{ color: activeTheme.accent }}
                >
                  Gizlilik
                </a>
                <a
                  href="https://tahafirat.github.io/liravo/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="no-underline py-2"
                  style={{ color: activeTheme.accent }}
                >
                  Destek
                </a>
              </div>
            </div>
          </div>
        </div>
      )}

      <Toast message={toastMsg} />
    </div>
  );
}

export default App;
