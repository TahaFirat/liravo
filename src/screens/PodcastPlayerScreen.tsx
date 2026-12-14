import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ExternalLink,
  Loader2,
  Moon,
  Music,
  Pause,
  Play,
  Repeat1,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import type { LexicalChunk, ThemeTokens, VaultItem } from '../../shared/types.js';
import type { BilingualPodcast, PodcastSegment } from '../../shared/podcasts.js';
import type { MediaSessionInfo, StitchedStep, VoicePreset } from '../hooks/useNaturalAudio.js';
import { subscribeNativeAudioStep, translateTextSmart } from '../native/liravoNative.js';
import { isUntranslatedEcho } from '../../shared/translationUtils.js';
import type { FontScaleId } from '../../shared/appSettings.js';
import { LANG_META } from '../../shared/themes.js';

export type PodcastPlayMode = 'bilingual' | 'breakdown' | 'immersion';
export type ReaderTier = 'easy' | 'medium' | 'advanced';

interface PodcastPlayerScreenProps {
  theme: ThemeTokens;
  podcast: BilingualPodcast;
  voicePreset: VoicePreset;
  vault: VaultItem[];
  initialSegmentIdx?: number;
  sleepDarkMode: boolean;
  loadingAudio: boolean;
  ambientOn: boolean;
  fontScale?: FontScaleId;
  autoAdvance?: boolean;
  showTranslations?: boolean;
  defaultRate?: number;
  onBackHome: () => void;
  onOpenSettings?: () => void;
  onProgressChange: (podcastId: string, segIdx: number, total: number, title: string) => void;
  onPlaySingle: (text: string, lang: string, rate?: number) => Promise<boolean>;
  onPlayStitchedSegment: (
    steps: StitchedStep[],
    rate?: number,
    nextStepsToPrime?: StitchedStep[]
  ) => Promise<boolean>;
  onPrefetchStitchedSegment: (steps: StitchedStep[], rate?: number, primeStandby?: boolean) => void;
  onWarmServerSegments: (batch: StitchedStep[][], rate?: number) => void;
  onUpdateMediaSession: (info: MediaSessionInfo, playing: boolean) => void;
  onStopAudio: () => void;
  onToggleAmbient: (force?: boolean) => void;
  onSavePhrase: (chunk: LexicalChunk) => Promise<void>;
  onLogListeningMinute: () => void;
  onNotify: (msg: string) => void;
}

interface WordLookupState {
  word: string;
  translation: string;
  sentence: string;
  loading: boolean;
}

interface StoryQuizQuestion {
  prompt: string;
  sentence: string;
  correctTr: string;
  options: string[];
}

const MODE_OPTIONS: Array<{ id: PodcastPlayMode; label: string }> = [
  { id: 'bilingual', label: 'Çevirili' },
  { id: 'breakdown', label: 'Parça Parça' },
  { id: 'immersion', label: 'Sadece Dil' },
];

const READER_TIERS: Array<{
  id: ReaderTier;
  label: string;
  shortLabel: string;
  cefrTag: string;
  speed: number;
  pauseBonusMs: number;
}> = [
  { id: 'easy', label: 'Başlangıç', shortLabel: 'Başlangıç', cefrTag: 'A1–A2', speed: 0.86, pauseBonusMs: 140 },
  { id: 'medium', label: 'Orta Seviye', shortLabel: 'Orta', cefrTag: 'B1', speed: 0.98, pauseBonusMs: 0 },
  { id: 'advanced', label: 'İleri Seviye', shortLabel: 'İleri', cefrTag: 'B2–C1', speed: 1.08, pauseBonusMs: -100 },
];

const SLEEP_TIMERS = [0, 15, 30] as const;

const FALLBACK_DISTRACTORS = [
  'sessiz bir sabah yürüyüşü',
  'beklenmedik bir karar',
  'uzun vadeli bir plan',
  'hızlı bir teknolojik değişim',
  'güvenilir bir kaynak',
  'günlük bir alışkanlık',
];

function cleanTokenWord(raw: string): string {
  return raw
    .replace(/^[^a-zA-Z0-9\u00C0-\u024F\u3040-\u9FAF]+|[^a-zA-Z0-9\u00C0-\u024F\u3040-\u9FAF'-]+$/g, '')
    .toLowerCase();
}

function buildStoryQuiz(podcast: BilingualPodcast): StoryQuizQuestion[] {
  const candidates = podcast.segments.filter(
    (s) => s.keyPhrase && s.keyPhraseTr && s.keyPhraseTr.trim().length > 1
  );
  const picked = candidates.slice(0, 3);
  const allMeanings = Array.from(
    new Set([...candidates.map((c) => c.keyPhraseTr.trim()), ...FALLBACK_DISTRACTORS])
  );

  return picked.map((seg, qIdx) => {
    const correctTr = seg.keyPhraseTr.trim();
    const wrongs = allMeanings.filter((m) => m !== correctTr).slice(qIdx, qIdx + 3);
    const pool = [correctTr, ...wrongs.slice(0, 3)];
    // Deterministic shuffle per question index
    const rotated = pool.map((_, i) => pool[(i + qIdx + 1) % pool.length]);
    return {
      prompt: seg.keyPhrase,
      sentence: seg.targetText,
      correctTr,
      options: rotated,
    };
  });
}

/**
 * Fixed-Viewport Upward-Gliding Teleprompter Reader:
 * - LingQ-style inline word mastery highlights (emerald = known, accent = learning)
 * - LingoPie single-sentence Repeat/Loop toggle for shadowing
 * - Beelinguapp / LingoPie End-of-Story 3-question comprehension & phrase micro-quiz
 * - Bulletproof Play/Pause monotonic session state machine + auto-saved exact resume position
 */
export const PodcastPlayerScreen: React.FC<PodcastPlayerScreenProps> = ({
  theme,
  podcast,
  voicePreset,
  vault,
  initialSegmentIdx = 0,
  sleepDarkMode,
  loadingAudio,
  ambientOn,
  fontScale = 'md',
  autoAdvance = true,
  showTranslations = true,
  defaultRate,
  onBackHome,
  onOpenSettings,
  onProgressChange,
  onPlaySingle,
  onPlayStitchedSegment,
  onPrefetchStitchedSegment,
  onWarmServerSegments,
  onUpdateMediaSession,
  onStopAudio,
  onToggleAmbient,
  onSavePhrase,
  onLogListeningMinute,
  onNotify,
}) => {
  const computeDefaultTier = (): ReaderTier =>
    podcast.level === 'A1' || podcast.isSleepFriendly || sleepDarkMode
      ? 'easy'
      : podcast.level === 'B2'
      ? 'advanced'
      : 'medium';

  const boundedInitial = Math.max(0, Math.min(podcast.segments.length - 1, initialSegmentIdx));
  const [segmentIdx, setSegmentIdx] = useState(boundedInitial);
  const [playing, setPlaying] = useState(false);
  const [loopLine, setLoopLine] = useState(false);
  const [mode, setMode] = useState<PodcastPlayMode>(() => (showTranslations ? 'bilingual' : 'immersion'));
  const [readerTier, setReaderTier] = useState<ReaderTier>(computeDefaultTier);
  const [levelMenuOpen, setLevelMenuOpen] = useState(false);
  const [sleepTimerIdx, setSleepTimerIdx] = useState<number>(0);
  const [lookup, setLookup] = useState<WordLookupState | null>(null);

  // Live reading phase & real-time active sentence progress (driven by AVAudioPlayer duration!)
  const [speakingLang, setSpeakingLang] = useState<string | null>(null);
  const [liveSegProgress, setLiveSegProgress] = useState<number>(0);
  const stepTimingRef = useRef<{
    startMs: number;
    durationMs: number;
    stepIndex: number;
    totalSteps: number;
  } | null>(null);
  const autoAdvanceRef = useRef(autoAdvance);
  autoAdvanceRef.current = autoAdvance;
  const defaultRateRef = useRef(defaultRate);
  defaultRateRef.current = defaultRate;

  // End-of-story micro-quiz state
  const [quizOpen, setQuizOpen] = useState(false);
  const [quizIdx, setQuizIdx] = useState(0);
  const [quizPicked, setQuizPicked] = useState<string | null>(null);
  const [quizScore, setQuizScore] = useState(0);

  const sessionIdRef = useRef(0);
  const playingRef = useRef(false);
  const loopLineRef = useRef(false);
  const modeRef = useRef<PodcastPlayMode>(mode);
  const tierRef = useRef<ReaderTier>(readerTier);
  const prevVoiceRef = useRef<VoicePreset>(voicePreset);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const levelMenuRef = useRef<HTMLDivElement | null>(null);
  const segmentRefs = useRef<Array<HTMLDivElement | null>>([]);
  const sleepTimeoutRef = useRef<number | null>(null);

  modeRef.current = mode;
  tierRef.current = readerTier;
  loopLineRef.current = loopLine;

  const activeTierConfig = READER_TIERS.find((t) => t.id === readerTier) ?? READER_TIERS[1];
  const sleepMinutes = SLEEP_TIMERS[sleepTimerIdx];
  const safeIdx = Math.min(segmentIdx, Math.max(0, podcast.segments.length - 1));

  // LingQ-style word familiarity lookup map (single tokens from saved words/phrases)
  const masteryMap = useMemo(() => {
    const map = new Map<string, 'known' | 'learning'>();
    for (const item of vault) {
      const status: 'known' | 'learning' = item.retrievability >= 85 ? 'known' : 'learning';
      const tokens = item.chunkText
        .toLowerCase()
        .split(/\s+/)
        .map(cleanTokenWord)
        .filter((w) => w.length >= 4);
      for (const tok of tokens) {
        if (map.get(tok) !== 'known') map.set(tok, status);
      }
      const single = cleanTokenWord(item.chunkText);
      if (single.length >= 2 && !item.chunkText.includes(' ')) {
        map.set(single, status);
      }
    }
    return map;
  }, [vault]);

  const quizQuestions = useMemo(() => buildStoryQuiz(podcast), [podcast]);

  const resolveSegmentText = (seg: PodcastSegment, tier: ReaderTier) =>
    tier === 'easy' && seg.easyText ? seg.easyText : seg.targetText;

  const buildStepsForSegment = useCallback(
    (seg: PodcastSegment, playMode: PodcastPlayMode, tier: ReaderTier): StitchedStep[] => {
      const cfg = READER_TIERS.find((t) => t.id === tier) ?? READER_TIERS[1];
      const spokenTarget = resolveSegmentText(seg, tier);
      const pShort = Math.max(260, 400 + cfg.pauseBonusMs);
      const pLong = Math.max(360, 520 + cfg.pauseBonusMs);

      if (playMode === 'immersion') {
        return [{ text: spokenTarget, lang: podcast.lang, pauseAfterMs: pLong }];
      }
      if (playMode === 'breakdown') {
        return [
          { text: seg.keyPhrase, lang: podcast.lang, pauseAfterMs: 300 },
          { text: seg.keyPhraseTr, lang: 'tr', pauseAfterMs: 340 },
          { text: seg.keyPhrase, lang: podcast.lang, pauseAfterMs: 360 },
          { text: spokenTarget, lang: podcast.lang, pauseAfterMs: pShort },
          { text: seg.turkishText, lang: 'tr', pauseAfterMs: pLong },
        ];
      }
      return [
        { text: spokenTarget, lang: podcast.lang, pauseAfterMs: pShort },
        { text: seg.turkishText, lang: 'tr', pauseAfterMs: pLong },
      ];
    },
    [podcast.lang]
  );

  const stopPlayback = useCallback(
    (stopAudioEngine = true) => {
      sessionIdRef.current += 1;
      playingRef.current = false;
      setPlaying(false);
      if (stopAudioEngine) onStopAudio();
    },
    [onStopAudio]
  );

  // Persist exact reading position for Home's "Devam Et" button
  useEffect(() => {
    onProgressChange(
      podcast.id,
      safeIdx,
      podcast.segments.length,
      podcast.titleTarget || podcast.title
    );
  }, [podcast.id, podcast.segments.length, podcast.title, podcast.titleTarget, safeIdx, onProgressChange]);

  useEffect(() => {
    if (!levelMenuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (levelMenuRef.current && !levelMenuRef.current.contains(e.target as Node)) {
        setLevelMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLevelMenuOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [levelMenuOpen]);

  // Pre-warm current + next segment whenever story, voice, mode, or level changes
  useEffect(() => {
    const seg0 = podcast.segments[safeIdx];
    const seg1 = podcast.segments[safeIdx + 1];
    if (!seg0) return;

    const steps0 = buildStepsForSegment(seg0, mode, readerTier);
    const steps1 = seg1 ? buildStepsForSegment(seg1, mode, readerTier) : null;

    onPrefetchStitchedSegment(steps0, activeTierConfig.speed, !playingRef.current);
    if (steps1) onWarmServerSegments([steps1], activeTierConfig.speed);
  }, [podcast.id, voicePreset, mode, readerTier]);

  useEffect(() => {
    if (prevVoiceRef.current !== voicePreset) {
      prevVoiceRef.current = voicePreset;
      stopPlayback(false);
    }
  }, [voicePreset, stopPlayback]);

  // Reset when switching story
  useEffect(() => {
    stopPlayback(true);
    const startAt = Math.max(0, Math.min(podcast.segments.length - 1, initialSegmentIdx));
    setSegmentIdx(startAt);
    setLookup(null);
    setQuizOpen(false);
    setLevelMenuOpen(false);
    setLoopLine(false);
    setReaderTier(computeDefaultTier());
    if (stageRef.current) {
      stageRef.current.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [podcast.id]);

  // Glide upcoming sentences UPWARD inside the internal reading container ONLY
  useEffect(() => {
    const container = stageRef.current;
    const node = segmentRefs.current[safeIdx];
    if (!container || !node) return;
    const targetTop = Math.max(0, node.offsetTop - 24);
    container.scrollTo({ top: targetTop, behavior: 'smooth' });
  }, [safeIdx]);

  // Sleep timer
  useEffect(() => {
    if (sleepTimeoutRef.current) window.clearTimeout(sleepTimeoutRef.current);
    if (sleepMinutes > 0 && playing) {
      sleepTimeoutRef.current = window.setTimeout(() => {
        stopPlayback(true);
        onToggleAmbient(false);
        onNotify('Zamanlayıcı tamamlandı');
      }, sleepMinutes * 60_000);
    }
    return () => {
      if (sleepTimeoutRef.current) window.clearTimeout(sleepTimeoutRef.current);
    };
  }, [sleepMinutes, playing, stopPlayback, onToggleAmbient, onNotify]);

  useEffect(() => {
    setMode(showTranslations ? 'bilingual' : 'immersion');
  }, [showTranslations]);

  // Subscribe to native AVAudioPlayer step-start events for exact millisecond-accurate sentence sweep
  useEffect(() => {
    let unsub: (() => void) | null = null;
    let cancelled = false;
    subscribeNativeAudioStep((ev) => {
      if (cancelled || !playingRef.current) return;
      setSpeakingLang(ev.lang);
      stepTimingRef.current = {
        startMs: performance.now(),
        durationMs: Math.max(500, ev.durationSec * 1000),
        stepIndex: ev.stepIndex,
        totalSteps: Math.max(1, ev.totalSteps),
      };
    }).then((fn) => {
      if (cancelled) fn();
      else unsub = fn;
    });
    return () => {
      cancelled = true;
      unsub?.();
    };
  }, []);

  // Smooth 30fps live fill across the active sentence while playing
  useEffect(() => {
    if (!playing) {
      stepTimingRef.current = null;
      setSpeakingLang(null);
      return;
    }
    let rafId = 0;
    const tick = () => {
      const t = stepTimingRef.current;
      if (t) {
        const elapsed = Math.max(0, performance.now() - t.startMs);
        const stepFrac = Math.min(0.98, elapsed / t.durationMs);
        const combined = (t.stepIndex + stepFrac) / t.totalSteps;
        setLiveSegProgress(Math.min(0.99, Math.max(0.05, combined)));
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [playing]);

  useEffect(() => {
    return () => {
      sessionIdRef.current += 1;
      playingRef.current = false;
      onStopAudio();
    };
  }, [onStopAudio]);

  const openStoryQuiz = useCallback(() => {
    stopPlayback(true);
    setQuizIdx(0);
    setQuizPicked(null);
    setQuizScore(0);
    setQuizOpen(true);
    if (quizQuestions[0]) {
      onPlaySingle(quizQuestions[0].prompt, podcast.lang, 0.96).catch(() => undefined);
    }
  }, [stopPlayback, quizQuestions, onPlaySingle, podcast.lang]);

  const playFromIndex = useCallback(
    async (startIdx: number, overrideMode?: PodcastPlayMode, overrideTier?: ReaderTier) => {
      const mySession = ++sessionIdRef.current;
      playingRef.current = true;
      setPlaying(true);

      let idx = startIdx;
      try {
        while (mySession === sessionIdRef.current && playingRef.current && idx < podcast.segments.length) {
          setSegmentIdx(idx);
          const seg = podcast.segments[idx];
          const currentMode = overrideMode ?? modeRef.current;
          const currentTier = overrideTier ?? tierRef.current;
          const tierSpeed = (READER_TIERS.find((t) => t.id === currentTier) ?? READER_TIERS[1]).speed;
          const speed = defaultRateRef.current ? Math.max(0.75, Math.min(1.25, (tierSpeed + defaultRateRef.current) / 2)) : tierSpeed;

          const steps = buildStepsForSegment(seg, currentMode, currentTier);
          // Initialize fallback smooth timer (immediately overridden by exact AVAudioPlayer duration on iOS!)
          const estTotalChars = steps.reduce((sum, s) => sum + s.text.length, 0);
          setSpeakingLang(steps[0]?.lang ?? podcast.lang);
          setLiveSegProgress(0.05);
          stepTimingRef.current = {
            startMs: performance.now(),
            durationMs: Math.max(1800, (estTotalChars / (13 * speed)) * 1000),
            stepIndex: 0,
            totalSteps: 1,
          };
          const nextSeg = loopLineRef.current ? seg : podcast.segments[idx + 1];
          const nextSteps = nextSeg ? buildStepsForSegment(nextSeg, currentMode, currentTier) : undefined;

          if (!loopLineRef.current) {
            const aheadSeg = podcast.segments[idx + 2];
            if (aheadSeg) {
              onWarmServerSegments([buildStepsForSegment(aheadSeg, currentMode, currentTier)], speed);
            }
          }

          const ok = await onPlayStitchedSegment(steps, speed, nextSteps);
          if (mySession !== sessionIdRef.current || !playingRef.current || !ok) {
            break;
          }

          setLiveSegProgress(1);
          if (idx % 3 === 2) onLogListeningMinute();
          if (!loopLineRef.current) {
            if (!autoAdvanceRef.current) {
              break;
            }
            idx += 1;
          }
        }

        if (mySession === sessionIdRef.current && idx >= podcast.segments.length && playingRef.current) {
          onLogListeningMinute();
          onNotify('Bölüm tamamlandı');
        }
      } finally {
        if (mySession === sessionIdRef.current) {
          playingRef.current = false;
          setPlaying(false);
        }
      }
    },
    [
      podcast.segments,
      buildStepsForSegment,
      onPlayStitchedSegment,
      onWarmServerSegments,
      onLogListeningMinute,
      onNotify,
    ]
  );

  const togglePlay = useCallback(() => {
    if (playingRef.current) {
      stopPlayback(true);
    } else {
      playFromIndex(safeIdx);
    }
  }, [stopPlayback, playFromIndex, safeIdx]);

  const jumpTo = useCallback(
    (newIdx: number) => {
      const bounded = Math.max(0, Math.min(podcast.segments.length - 1, newIdx));
      const wasPlaying = playingRef.current;
      stopPlayback(true);
      setSegmentIdx(bounded);
      if (wasPlaying) playFromIndex(bounded);
    },
    [podcast.segments.length, stopPlayback, playFromIndex]
  );

  const handleSelectMode = (nextMode: PodcastPlayMode) => {
    if (nextMode === mode) return;
    modeRef.current = nextMode;
    setMode(nextMode);
    if (playingRef.current) {
      stopPlayback(true);
      playFromIndex(safeIdx, nextMode, tierRef.current);
    }
  };

  const handleSelectTier = (nextTier: ReaderTier) => {
    setLevelMenuOpen(false);
    if (nextTier === readerTier) return;
    tierRef.current = nextTier;
    setReaderTier(nextTier);
    const label = READER_TIERS.find((t) => t.id === nextTier)?.label ?? nextTier;
    onNotify(`Seviye: ${label}`);
    if (playingRef.current) {
      stopPlayback(true);
      playFromIndex(safeIdx, modeRef.current, nextTier);
    }
  };

  useEffect(() => {
    onUpdateMediaSession(
      {
        title: podcast.titleTarget || podcast.title,
        artist: `${podcast.sourceLabel} · ${podcast.level}`,
        artworkUrl: podcast.coverImage,
        onPlay: () => {
          if (!playingRef.current) playFromIndex(safeIdx);
        },
        onPause: () => stopPlayback(true),
        onPrev: () => jumpTo(safeIdx - 1),
        onNext: () => jumpTo(safeIdx + 1),
      },
      playing
    );
  }, [podcast, playing, safeIdx, onUpdateMediaSession, playFromIndex, stopPlayback, jumpTo]);

  const handleWordTap = async (rawToken: string, sentence: string) => {
    const clean = rawToken.replace(
      /^[^a-zA-Z0-9\u00C0-\u024F\u3040-\u9FAF]+|[^a-zA-Z0-9\u00C0-\u024F\u3040-\u9FAF'-]+$/g,
      ''
    );
    if (!clean || clean.length < 2) return;

    setLookup({ word: clean, translation: '', sentence, loading: true });
    if (!playingRef.current) {
      onPlaySingle(clean, podcast.lang, activeTierConfig.speed).catch(() => undefined);
    }

    try {
      const translated = await translateTextSmart(clean, podcast.lang, 'tr');
      const validTr =
        translated && !isUntranslatedEcho(clean, translated, podcast.lang, 'tr') ? translated : '';
      setLookup((prev) =>
        prev && prev.word === clean ? { ...prev, translation: validTr, loading: false } : prev
      );
    } catch {
      setLookup((prev) => (prev ? { ...prev, translation: '', loading: false } : prev));
    }
  };

  const saveWord = async (text: string, meaningTr: string, sentence: string) => {
    await onSavePhrase({
      id: `saved-${Date.now()}`,
      lang: podcast.lang,
      cefrLevel: podcast.level,
      chunkText: text,
      ipa: '',
      translationTr: meaningTr,
      patternNoteTr: `${podcast.sourceLabel}`,
      sceneId: podcast.id,
      sceneTitle: podcast.title,
      sceneImage: podcast.coverImage,
      exampleSentence: sentence,
      frequencyRank: 300,
    });
  };

  const totalSegs = Math.max(1, podcast.segments.length);
  const remainingSegs = Math.max(0, totalSegs - (safeIdx + 1));
  const estRemainMin = Math.max(1, Math.ceil((remainingSegs * 7) / 60));
  const activeTargetFont =
    fontScale === 'lg'
      ? 'text-[23px] sm:text-[25px] font-bold'
      : fontScale === 'sm'
      ? 'text-[17.5px] sm:text-[19px] font-bold'
      : 'text-[20px] sm:text-[22px] font-bold';
  const inactiveTargetFont =
    fontScale === 'lg'
      ? 'text-[20px] font-semibold'
      : fontScale === 'sm'
      ? 'text-[15.5px] font-semibold'
      : 'text-[18px] font-semibold';
  useEffect(() => {
    if (!lookup) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLookup(null);
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [lookup]);

  const speakingStatusLabel = playing
    ? loadingAudio
      ? 'Ses hazırlanıyor…'
      : speakingLang === 'tr'
      ? 'Türkçe anlatım okunuyor…'
      : `${LANG_META[podcast.lang]?.nameTr ?? 'Metin'} okunuyor…`
    : mode === 'breakdown'
    ? 'Parça Parça · Kalıp + Cümle'
    : 'Cümleye dokun veya Dinle’ye bas';

  return (
    <div
      className="h-full min-h-0 flex flex-col gap-2.5 overflow-visible"
      style={{ paddingTop: 'calc(var(--safe-top, 0px) + 8px)' }}
    >
      {/* Immersive Responsive Player Header (Zero Title Crushing on 360px Mobile!) */}
      <div className="shrink-0 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <button
            type="button"
            aria-label="Geri"
            onClick={() => {
              stopPlayback(true);
              onBackHome();
            }}
            className="w-11 h-11 rounded-full flex items-center justify-center border-0 cursor-pointer shrink-0 transition active:scale-95"
            style={{ background: theme.card, color: theme.ink, border: `1px solid ${theme.border}` }}
          >
            <ArrowLeft size={18} />
          </button>

          <img
            src={podcast.coverImage}
            alt={podcast.title}
            className="w-10 h-10 rounded-xl object-cover shrink-0"
            style={{ background: theme.surface }}
          />

          <div className="min-w-0 flex-1">
            <h1 className="f-head text-[15.5px] sm:text-[17px] leading-tight truncate m-0" style={{ color: theme.ink }}>
              {podcast.titleTarget || podcast.title}
            </h1>
            <div className="flex items-center gap-1.5 text-[11.5px] font-semibold min-w-0 mt-0.5" style={{ color: theme.mute }}>
              <span className="truncate" style={{ color: theme.accent }}>
                {podcast.sourceLabel}
              </span>
              <span className="shrink-0 opacity-40">·</span>
              <span className="f-mono shrink-0">{podcast.level}</span>
              {podcast.sourceUrl && (
                <a
                  href={podcast.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Kaynak"
                  className="inline-flex items-center no-underline opacity-75 hover:opacity-100 shrink-0"
                  style={{ color: theme.accent }}
                >
                  <ExternalLink size={11} />
                </a>
              )}
            </div>
          </div>

          {onOpenSettings && (
            <button
              type="button"
              aria-label="Ses ve ayarlar"
              onClick={onOpenSettings}
              className="w-11 h-11 rounded-full flex items-center justify-center border-0 cursor-pointer shrink-0 transition active:scale-95"
              style={{ background: theme.card, color: theme.ink, border: `1px solid ${theme.border}` }}
            >
              <SlidersHorizontal size={16} />
            </button>
          )}
        </div>

        <div
          className="grid grid-cols-3 sm:flex p-1 rounded-2xl sm:rounded-full shrink-0"
          style={{ background: theme.surface }}
        >
          {MODE_OPTIONS.map((opt) => {
            const active = mode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleSelectMode(opt.id)}
                className="min-h-[38px] px-3 py-1.5 rounded-xl sm:rounded-full text-[12.5px] font-bold border-0 cursor-pointer transition text-center whitespace-nowrap"
                style={{
                  background: active ? theme.card : 'transparent',
                  color: active ? theme.ink : theme.mute,
                  boxShadow: active ? '0 1px 4px rgba(0,0,0,0.08)' : 'none',
                }}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Dedicated Internal Upward-Gliding Teleprompter Stage */}
      <div
        className="flex-1 min-h-0 relative rounded-[26px] overflow-hidden flex flex-col card-elevated"
        style={{ background: theme.card, border: `1px solid ${theme.border}` }}
      >
        {quizOpen && quizQuestions.length > 0 ? (
          /* End-of-Story Comprehension & Key-Phrase Micro-Quiz (Beelinguapp + LingoPie) */
          <div className="flex-1 p-5 flex flex-col justify-between overflow-y-auto no-scrollbar">
            <div className="flex items-center justify-between">
              <span className="f-mono text-[12.5px]" style={{ color: theme.mute }}>
                {quizIdx >= quizQuestions.length
                  ? `SKOR ${quizScore}/${quizQuestions.length}`
                  : `TEST ${quizIdx + 1}/${quizQuestions.length}`}
              </span>
              <button
                type="button"
                aria-label="Testi kapat"
                onClick={() => setQuizOpen(false)}
                className="w-8 h-8 rounded-full flex items-center justify-center border-0 cursor-pointer"
                style={{ background: theme.surface, color: theme.ink }}
              >
                <X size={15} />
              </button>
            </div>

            {quizIdx >= quizQuestions.length ? (
              <div className="my-auto text-center space-y-4">
                <div
                  className="w-12 h-12 rounded-full mx-auto flex items-center justify-center"
                  style={{ background: theme.accentSoft, color: theme.accent }}
                >
                  <Check size={24} />
                </div>
                <div className="f-head text-[26px]" style={{ color: theme.ink }}>
                  {quizScore} / {quizQuestions.length}
                </div>
                <button
                  type="button"
                  onClick={() => setQuizOpen(false)}
                  className="px-5 py-2.5 rounded-full text-[14px] font-bold border-0 cursor-pointer"
                  style={{ background: theme.ink, color: theme.bg }}
                >
                  Metne Dön
                </button>
              </div>
            ) : (
              (() => {
                const q = quizQuestions[quizIdx];
                return (
                  <div className="my-auto space-y-4">
                    <div className="text-center space-y-2">
                      <button
                        type="button"
                        onClick={() => onPlaySingle(q.prompt, podcast.lang, 0.96)}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-full border-0 cursor-pointer"
                        style={{ background: theme.surface, color: theme.ink }}
                      >
                        <Volume2 size={15} style={{ color: theme.accent }} />
                        <span className="f-head text-[22px]">{q.prompt}</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 gap-2">
                      {q.options.map((opt) => {
                        const isPicked = quizPicked === opt;
                        const isRight = opt === q.correctTr;
                        let bg = theme.surface;
                        let fg = theme.ink;
                        if (quizPicked) {
                          if (isRight) {
                            bg = '#10B981';
                            fg = '#FFFFFF';
                          } else if (isPicked) {
                            bg = '#DC2626';
                            fg = '#FFFFFF';
                          }
                        }
                        return (
                          <button
                            key={opt}
                            type="button"
                            disabled={Boolean(quizPicked)}
                            onClick={() => {
                              setQuizPicked(opt);
                              if (isRight) setQuizScore((s) => s + 1);
                            }}
                            className="px-4 py-3 rounded-xl text-left text-[14.5px] font-semibold border-0 cursor-pointer transition"
                            style={{ background: bg, color: fg }}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>

                    {quizPicked && (
                      <div className="flex items-center justify-between pt-1">
                        {quizPicked !== q.correctTr ? (
                          <button
                            type="button"
                            onClick={() => saveWord(q.prompt, q.correctTr, q.sentence)}
                            className="px-3.5 py-1.5 rounded-full text-[13px] font-bold border-0 cursor-pointer"
                            style={{ background: theme.accentSoft, color: theme.accent }}
                          >
                            Kelimelerime Ekle
                          </button>
                        ) : (
                          <span />
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            const next = quizIdx + 1;
                            setQuizIdx(next);
                            setQuizPicked(null);
                            if (quizQuestions[next]) {
                              onPlaySingle(quizQuestions[next].prompt, podcast.lang, 0.96).catch(
                                () => undefined
                              );
                            }
                          }}
                          className="px-5 py-2 rounded-full text-[13.5px] font-bold border-0 cursor-pointer"
                          style={{ background: theme.ink, color: theme.bg }}
                        >
                          {quizIdx + 1 >= quizQuestions.length ? 'Bitir' : 'Sonraki'}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })()
            )}
          </div>
        ) : (
          <div
            ref={stageRef}
            onClick={() => {
              if (lookup) setLookup(null);
            }}
            className="flex-1 overflow-y-auto no-scrollbar px-4 sm:px-6 pt-4 space-y-2.5 pb-40 relative"
          >
            {podcast.segments.map((seg, idx) => {
              const isActive = idx === safeIdx;
              const isPast = idx < safeIdx;
              const displayTarget = resolveSegmentText(seg, readerTier);
              const tokens = displayTarget.split(/(\s+)/);

              return (
                <div
                  key={seg.id}
                  ref={(el) => {
                    segmentRefs.current[idx] = el;
                  }}
                  onClick={() => jumpTo(idx)}
                  className="px-4 py-3.5 sm:px-5 sm:py-4 rounded-2xl cursor-pointer transition-all duration-300 space-y-2"
                  style={{
                    background: isActive ? theme.surface : 'transparent',
                    borderLeft: isActive ? `3.5px solid ${theme.accent}` : '3.5px solid transparent',
                    opacity: isActive ? 1 : isPast ? 0.45 : 0.8,
                  }}
                >
                  {mode === 'breakdown' && seg.keyPhrase && (
                    <div className="flex flex-wrap items-center gap-1.5 pb-0.5">
                      <span
                        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11.5px] font-bold"
                        style={{ background: theme.accentSoft, color: theme.accent }}
                      >
                        <Sparkles size={11} />
                        {seg.keyPhrase}
                      </span>
                      {seg.keyPhraseTr && (
                        <span className="text-[12px] font-semibold" style={{ color: theme.mute }}>
                          → {seg.keyPhraseTr}
                        </span>
                      )}
                    </div>
                  )}

                  <p
                    className={`${
                      isActive ? activeTargetFont : inactiveTargetFont
                    } leading-[1.65] m-0 transition-all`}
                    style={{ color: theme.ink }}
                  >
                    {tokens.map((tok, tIdx) => {
                      if (/^\s+$/.test(tok)) {
                        return <React.Fragment key={tIdx}>{tok}</React.Fragment>;
                      }
                      const cleanLower = cleanTokenWord(tok);
                      const status = cleanLower.length >= 2 ? masteryMap.get(cleanLower) : undefined;
                      const highlightStyle =
                        status === 'known'
                          ? { borderBottom: '2px solid rgba(16, 185, 129, 0.55)' }
                          : status === 'learning'
                          ? { borderBottom: `2px solid ${theme.accent}` }
                          : undefined;

                      return (
                        <span
                          key={tIdx}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleWordTap(tok, displayTarget);
                          }}
                          className="cursor-pointer rounded px-0.5 hover:underline decoration-2 underline-offset-4"
                          style={{
                            textDecorationColor: theme.accent,
                            ...highlightStyle,
                          }}
                        >
                          {tok}
                        </span>
                      );
                    })}
                  </p>

                  {mode !== 'immersion' && (
                    <p
                      className={`${
                        isActive ? 'text-[16.5px] font-semibold' : 'text-[15px] font-medium'
                      } leading-relaxed m-0`}
                      style={{ color: theme.mute }}
                    >
                      {seg.turkishText}
                    </p>
                  )}
                </div>
              );
            })}

            {/* End-of-Story Micro-Quiz Trigger */}
            {quizQuestions.length > 0 && (
              <div className="pt-2 flex justify-center">
                <button
                  type="button"
                  onClick={openStoryQuiz}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-[13.5px] font-bold border-0 cursor-pointer transition active:scale-95"
                  style={{ background: theme.accentSoft, color: theme.accent }}
                >
                  <Sparkles size={14} />
                  <span>Bölüm Testi ({quizQuestions.length})</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* Soft bottom scroll fade so text never slices harshly at card edge */}
        {!quizOpen && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-10 z-10"
            style={{
              background: `linear-gradient(180deg, transparent 0%, ${theme.card} 100%)`,
            }}
          />
        )}

        {/* Floating Tap-Any-Word Overlay (Theme-Aware — Never Blinding White in Dark Mode!) */}
        {lookup && !quizOpen && (
          <div
            className="absolute left-3 right-3 bottom-3 p-3.5 rounded-2xl flex items-center justify-between gap-2.5 shadow-2xl z-20 sheet-rise"
            style={{
              background: theme.dark ? '#1E2534' : '#1C1917',
              color: '#F8FAFC',
              border: theme.dark ? '1px solid rgba(255,255,255,0.16)' : '1px solid rgba(255,255,255,0.08)',
            }}
          >
            <div className="min-w-0 flex-1">
              <div className="text-[16.5px] font-bold leading-tight truncate">{lookup.word}</div>
              <div className="text-[13.5px] opacity-85 mt-0.5 line-clamp-2">
                {lookup.loading ? 'Çevriliyor…' : lookup.translation || 'Çeviri alınamadı'}
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                aria-label="Telaffuzu dinle"
                onClick={() => onPlaySingle(lookup.word, podcast.lang, activeTierConfig.speed)}
                className="w-10 h-10 rounded-full flex items-center justify-center border-0 cursor-pointer transition active:scale-95"
                style={{ background: 'rgba(255,255,255,0.14)', color: '#F8FAFC' }}
              >
                <Volume2 size={16} />
              </button>
              <button
                type="button"
                disabled={lookup.loading || !lookup.translation}
                onClick={() => saveWord(lookup.word, lookup.translation, lookup.sentence)}
                className="px-3.5 h-10 rounded-full text-[13px] font-bold border-0 cursor-pointer disabled:opacity-45 transition active:scale-95"
                style={{ background: theme.accent, color: theme.accentInk }}
              >
                Kaydet
              </button>
              <button
                type="button"
                aria-label="Kapat"
                onClick={() => setLookup(null)}
                className="w-10 h-10 rounded-full flex items-center justify-center border-0 cursor-pointer bg-transparent"
                style={{ color: 'rgba(248,250,252,0.75)' }}
              >
                <X size={16} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Pinned Language Story Reading Control Deck (Live Sentence Stepper — NOT a frozen music bar!) */}
      <div
        className="shrink-0 px-3.5 py-2.5 rounded-[22px] space-y-2.5 relative card-elevated"
        style={{ background: theme.card, border: `1px solid ${theme.border}` }}
      >
        {/* Live Reading Phase + Interactive Tappable Sentence Stepper */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[11.5px] font-bold">
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${playing ? 'animate-pulse' : ''}`}
                style={{
                  background: playing
                    ? speakingLang === 'tr'
                      ? '#10B981'
                      : theme.accent
                    : theme.border,
                }}
              />
              <span className="truncate" style={{ color: playing ? theme.ink : theme.mute }}>
                {speakingStatusLabel}
              </span>
            </div>
            <span className="f-mono shrink-0 text-[11px]" style={{ color: theme.mute }}>
              {safeIdx + 1}/{totalSegs} · ~{estRemainMin} dk
            </span>
          </div>

          <div className="flex items-center gap-1" role="group" aria-label="Cümle ilerlemesi">
            {podcast.segments.slice(0, 24).map((seg, idx) => {
              const stepSpan = Math.max(1, Math.ceil(totalSegs / Math.min(totalSegs, 24)));
              const mappedStart = Math.min(totalSegs - 1, idx * stepSpan);
              const isPast = safeIdx > mappedStart + stepSpan - 1;
              const isCurrent = safeIdx >= mappedStart && safeIdx <= mappedStart + stepSpan - 1;
              const fillPct = isPast
                ? 100
                : isCurrent
                ? playing
                  ? Math.round(liveSegProgress * 100)
                  : 100
                : 0;
              return (
                <button
                  key={seg.id}
                  type="button"
                  aria-label={`Cümle ${mappedStart + 1}`}
                  onClick={() => jumpTo(mappedStart)}
                  className="flex-1 py-2 bg-transparent border-0 cursor-pointer flex items-center"
                >
                  <span
                    className="w-full h-1.5 rounded-full overflow-hidden block"
                    style={{ background: theme.surface }}
                  >
                    <span
                      className="h-full rounded-full block"
                      style={{
                        width: `${fillPct}%`,
                        background: isCurrent && playing && speakingLang === 'tr' ? '#10B981' : theme.accent,
                        transition: isCurrent && playing ? 'width 80ms linear' : 'width 260ms ease',
                      }}
                    />
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Primary Transport Controls — Comfortable Apple HIG 44pt Touch Targets */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            aria-label="Cümleyi tekrarla"
            aria-pressed={loopLine}
            onClick={() => {
              setLoopLine((v) => {
                const next = !v;
                onNotify(next ? 'Cümle tekrarı açık' : 'Cümle tekrarı kapalı');
                return next;
              });
            }}
            className="w-11 h-11 rounded-full flex items-center justify-center border-0 cursor-pointer transition active:scale-95 shrink-0"
            style={{
              background: loopLine ? theme.accent : theme.surface,
              color: loopLine ? theme.accentInk : theme.ink,
            }}
          >
            <Repeat1 size={16} />
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Önceki"
              onClick={() => jumpTo(safeIdx - 1)}
              className="w-11 h-11 rounded-full flex items-center justify-center border-0 cursor-pointer transition active:scale-95"
              style={{ background: theme.surface, color: theme.ink }}
            >
              <SkipBack size={17} />
            </button>

            <button
              type="button"
              aria-label={playing ? 'Duraklat' : 'Dinle'}
              onClick={togglePlay}
              className="px-6 h-11 rounded-full flex items-center gap-2 border-0 cursor-pointer shadow-sm font-bold text-[14.5px] transition active:scale-95"
              style={{ background: theme.accent, color: theme.accentInk }}
            >
              {playing && loadingAudio ? (
                <Loader2 size={17} className="animate-spin" />
              ) : playing ? (
                <Pause size={17} />
              ) : (
                <Play size={17} fill="currentColor" />
              )}
              <span>{playing ? 'Duraklat' : 'Dinle'}</span>
            </button>

            <button
              type="button"
              aria-label="Sonraki"
              onClick={() => jumpTo(safeIdx + 1)}
              className="w-11 h-11 rounded-full flex items-center justify-center border-0 cursor-pointer transition active:scale-95"
              style={{ background: theme.surface, color: theme.ink }}
            >
              <SkipForward size={17} />
            </button>
          </div>

          <button
            type="button"
            aria-label="Uyku zamanlayıcı"
            onClick={() => {
              const next = (sleepTimerIdx + 1) % SLEEP_TIMERS.length;
              setSleepTimerIdx(next);
              const mins = SLEEP_TIMERS[next];
              onNotify(mins > 0 ? `${mins} dk` : 'Zamanlayıcı kapalı');
            }}
            className="min-w-[44px] px-2.5 h-11 rounded-full flex items-center justify-center gap-1 text-[12px] font-bold border-0 cursor-pointer transition active:scale-95 shrink-0"
            style={{
              background: sleepMinutes > 0 ? theme.accentSoft : theme.surface,
              color: sleepMinutes > 0 ? theme.accent : theme.ink,
            }}
          >
            <Moon size={15} />
            {sleepMinutes > 0 && <span className="f-mono">{sleepMinutes}d</span>}
          </button>
        </div>

        {/* Secondary Compact Utility Strip: Seviye Dropdown + High-Contrast Odak Sesi */}
        <div
          className="flex items-center justify-between gap-2 pt-1.5"
          style={{ borderTop: `1px solid ${theme.border}` }}
        >
          <div ref={levelMenuRef} className="relative">
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={levelMenuOpen}
              onClick={() => setLevelMenuOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 min-h-[38px] rounded-full text-[12.5px] font-bold border-0 cursor-pointer transition"
              style={{
                background: levelMenuOpen ? theme.accent : theme.surface,
                color: levelMenuOpen ? theme.accentInk : theme.ink,
              }}
            >
              <span className="opacity-70">Seviye:</span>
              <span style={{ color: levelMenuOpen ? theme.accentInk : theme.accent }}>
                {activeTierConfig.shortLabel}
              </span>
              <ChevronDown
                size={13}
                className={`transition-transform duration-200 ${levelMenuOpen ? 'rotate-180' : ''}`}
              />
            </button>

            {levelMenuOpen && (
              <div
                role="menu"
                aria-label="Konuşma Seviyesi"
                className="absolute left-0 bottom-full mb-2 w-56 rounded-2xl p-1.5 shadow-2xl z-40 space-y-0.5"
                style={{
                  background: theme.card,
                  border: `1px solid ${theme.border}`,
                  color: theme.ink,
                }}
              >
                {READER_TIERS.map((tier) => {
                  const active = readerTier === tier.id;
                  return (
                    <button
                      key={tier.id}
                      type="button"
                      role="menuitemradio"
                      aria-checked={active}
                      onClick={() => handleSelectTier(tier.id)}
                      className="w-full px-3 py-2 rounded-xl text-left border-0 cursor-pointer flex items-center justify-between gap-2 transition"
                      style={{
                        background: active ? theme.surface : 'transparent',
                        color: theme.ink,
                      }}
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-[13.5px] font-bold">{tier.label}</span>
                        <span
                          className="f-mono px-1.5 py-0.5 rounded-md text-[10.5px]"
                          style={{
                            background: active ? theme.accent : theme.surface,
                            color: active ? theme.accentInk : theme.mute,
                          }}
                        >
                          {tier.cefrTag}
                        </span>
                      </div>
                      {active && (
                        <Check size={14} className="shrink-0" style={{ color: theme.accent }} />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <button
            type="button"
            aria-label="Odak sesi"
            aria-pressed={ambientOn}
            onClick={() => {
              onToggleAmbient();
              onNotify(ambientOn ? 'Odak sesi kapalı' : 'Odak sesi açık');
            }}
            className="inline-flex items-center gap-1.5 px-3.5 min-h-[38px] rounded-full text-[12.5px] font-bold border-0 cursor-pointer transition"
            style={{
              background: ambientOn ? theme.accent : theme.surface,
              color: ambientOn ? theme.accentInk : theme.ink,
            }}
          >
            <Music size={14} />
            <span>{ambientOn ? 'Odak Açık' : 'Odak Sesi'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
