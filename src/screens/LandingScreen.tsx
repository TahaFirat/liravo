import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  BookmarkPlus,
  BookOpen,
  Check,
  ChevronRight,
  Compass,
  Flame,
  Headphones,
  Mic,
  Newspaper,
  Play,
  Sparkles,
  Volume2,
  X,
  Zap,
} from 'lucide-react';
import type { CefrLevel, LangCode, LexicalChunk, ThemeTokens } from '../../shared/types.js';
import type { BilingualPodcast } from '../../shared/podcasts.js';
import type { ResumeProgress } from './HomeScreen.js';
import { DAILY_GOAL_OPTIONS } from '../../shared/appSettings.js';

interface LandingScreenProps {
  theme: ThemeTokens;
  lang: LangCode;
  podcasts: BilingualPodcast[];
  todayMinutes: number;
  dailyGoalMinutes: number;
  streakDays: number;
  weeklyDaysDone: number[];
  savedWordCount: number;
  dueReviewCount: number;
  documentCount: number;
  currentCefr: CefrLevel;
  doneListen: boolean;
  doneSpeak: boolean;
  doneQuiz: boolean;
  resumeProgress: ResumeProgress | null;
  onChangeDailyGoal: (mins: number) => void;
  onChangeCefr: (level: CefrLevel) => void;
  onStartPodcast: (podcastId: string, sleepMode?: boolean, startSegmentIdx?: number) => void;
  onPlayPhrase: (text: string) => void;
  onSavePhrase: (chunk: LexicalChunk) => void;
  onOpenExplore: () => void;
  onOpenSpeak: () => void;
  onOpenQuickQuiz: () => void;
  onOpenWords: () => void;
  onOpenReader: () => void;
}

const CEFR_LEVELS: CefrLevel[] = ['A1', 'A2', 'B1', 'B2'];
const WEEK_DAYS_TR = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'] as const;

interface DailyPhraseEntry {
  phrase: string;
  meaningTr: string;
  example: string;
  level: CefrLevel;
}

const DAILY_PHRASES: Record<LangCode, DailyPhraseEntry[]> = {
  en: [
    { phrase: 'get the hang of it', meaningTr: 'elini alıştırmak, kavramak', example: 'It feels tricky at first, but you quickly get the hang of it.', level: 'B1' },
    { phrase: 'in the long run', meaningTr: 'uzun vadede', example: 'Reading ten minutes a day pays off in the long run.', level: 'B1' },
    { phrase: 'make up my mind', meaningTr: 'karar vermek', example: 'I still need a minute to make up my mind.', level: 'A2' },
    { phrase: 'take it with a grain of salt', meaningTr: 'temkinli yaklaşmak', example: 'Take viral headlines with a grain of salt.', level: 'B2' },
    { phrase: 'on the same page', meaningTr: 'aynı fikirde olmak', example: 'Great, glad we are all on the same page.', level: 'B1' },
    { phrase: 'call it a day', meaningTr: 'günü bitirmek, paydos etmek', example: 'We finished the chapter — let us call it a day.', level: 'B1' },
    { phrase: 'every now and then', meaningTr: 'ara sıra', example: 'Every now and then I like listening to classic stories.', level: 'A2' },
  ],
  es: [
    { phrase: 'dar en el clavo', meaningTr: 'tam isabet ettirmek', example: 'Con esa respuesta diste en el clavo.', level: 'B1' },
    { phrase: 'a largo plazo', meaningTr: 'uzun vadede', example: 'Practicar cada día ayuda mucho a largo plazo.', level: 'B1' },
    { phrase: 'de vez en cuando', meaningTr: 'ara sıra', example: 'De vez en cuando leo noticias en español.', level: 'A2' },
  ],
  de: [
    { phrase: 'auf den Punkt bringen', meaningTr: 'özetlemek, tam noktaya değinmek', example: 'Du hast es perfekt auf den Punkt gebracht.', level: 'B1' },
    { phrase: 'ab und zu', meaningTr: 'ara sıra', example: 'Ab und zu höre ich deutsche Nachrichten.', level: 'A2' },
    { phrase: 'auf lange Sicht', meaningTr: 'uzun vadede', example: 'Tägliches Hören lohnt sich auf lange Sicht.', level: 'B1' },
  ],
  ja: [
    { phrase: 'なるほどですね', meaningTr: 'anladım, çok mantıklı', example: 'なるほどですね、よく分かりました。', level: 'A2' },
    { phrase: '少しずつ', meaningTr: 'azar azar, adım adım', example: '毎日少しずつ練習すると上達します。', level: 'A1' },
    { phrase: '長い目で見ると', meaningTr: 'uzun vadede bakıldığında', example: '長い目で見ると、毎日の習慣が一番大切です。', level: 'B1' },
  ],
};

export const LandingScreen: React.FC<LandingScreenProps> = ({
  theme,
  lang,
  podcasts,
  todayMinutes,
  dailyGoalMinutes,
  streakDays,
  weeklyDaysDone,
  savedWordCount,
  dueReviewCount,
  documentCount,
  currentCefr,
  doneListen,
  doneSpeak,
  doneQuiz,
  resumeProgress,
  onChangeDailyGoal,
  onChangeCefr,
  onStartPodcast,
  onPlayPhrase,
  onSavePhrase,
  onOpenExplore,
  onOpenSpeak,
  onOpenQuickQuiz,
  onOpenWords,
  onOpenReader,
}) => {
  const [goalSheetOpen, setGoalSheetOpen] = useState(false);

  const resumePodcast = useMemo(() => {
    if (!resumeProgress) return null;
    return podcasts.find((p) => p.id === resumeProgress.podcastId) ?? null;
  }, [podcasts, resumeProgress]);

  const featuredPodcast = useMemo(() => {
    if (resumePodcast) return resumePodcast;
    return (
      podcasts.find((p) => p.category === 'stories') ??
      podcasts.find((p) => !p.isBriefing) ??
      podcasts[0] ??
      null
    );
  }, [podcasts, resumePodcast]);

  const freshNews = useMemo(
    () =>
      podcasts
        .filter(
          (p) =>
            !p.isBriefing &&
            p.category !== 'stories' &&
            p.category !== 'classics' &&
            p.category !== 'sleep'
        )
        .slice(0, 4),
    [podcasts]
  );

  const storyCount = useMemo(
    () => podcasts.filter((p) => p.category === 'stories').length,
    [podcasts]
  );
  const newsCount = useMemo(
    () => podcasts.filter((p) => !p.isBriefing && p.category !== 'stories').length,
    [podcasts]
  );

  const todayPhrase = useMemo(() => {
    const pool = DAILY_PHRASES[lang] ?? DAILY_PHRASES.en;
    const dayIndex = Math.floor(Date.now() / 86_400_000) % pool.length;
    return pool[dayIndex];
  }, [lang]);

  const todayWeekdayIdx = useMemo(() => {
    const d = new Date().getDay(); // 0=Sun..6=Sat
    return d === 0 ? 6 : d - 1; // 0=Mon..6=Sun
  }, []);

  const doneDaysSet = useMemo(() => {
    const s = new Set(weeklyDaysDone.filter((d) => d >= 0 && d <= todayWeekdayIdx));
    if (todayMinutes > 0) s.add(todayWeekdayIdx);
    return s;
  }, [weeklyDaysDone, todayMinutes, todayWeekdayIdx]);

  React.useEffect(() => {
    if (!goalSheetOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setGoalSheetOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [goalSheetOpen]);

  const goalPct = Math.min(1, todayMinutes / Math.max(1, dailyGoalMinutes));
  const ringR = 17;
  const ringC = 2 * Math.PI * ringR;
  const ringOffset = ringC * (1 - goalPct);

  const handleSaveTodayPhrase = () => {
    onSavePhrase({
      id: `wotd-${lang}-${todayPhrase.phrase.toLowerCase().replace(/\s+/g, '-')}`,
      lang,
      chunkText: todayPhrase.phrase,
      ipa: '',
      translationTr: todayPhrase.meaningTr,
      cefrLevel: todayPhrase.level,
      sceneId: 'home-wotd',
      sceneTitle: 'Günün Kalıbı',
      sceneImage: featuredPodcast?.coverImage ?? '',
      exampleSentence: todayPhrase.example,
      patternNoteTr: 'Ana Sayfa günün kalıbından kaydedildi.',
      frequencyRank: 120,
    });
  };

  return (
    <div className="space-y-3.5 sm:space-y-4 pt-1 pb-2">
      {/* 1. Cinematic Spotlight Hero Card */}
      {featuredPodcast && (
        <button
          type="button"
          onClick={() =>
            onStartPodcast(
              featuredPodcast.id,
              Boolean(featuredPodcast.isSleepFriendly),
              resumePodcast && resumeProgress ? resumeProgress.segmentIdx : 0
            )
          }
          className="group relative w-full h-[220px] sm:h-[260px] rounded-[26px] overflow-hidden border-0 p-0 cursor-pointer text-left block card-elevated transition active:scale-[0.99]"
          style={{ background: theme.card }}
        >
          <img
            src={featuredPodcast.coverImage}
            alt={featuredPodcast.titleTarget || featuredPodcast.title}
            className="w-full h-full object-cover transition duration-500 group-hover:scale-[1.03]"
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(10,12,18,0.22) 0%, rgba(10,12,18,0.08) 38%, rgba(10,12,18,0.88) 100%)',
            }}
          />

          <div className="absolute top-3.5 inset-x-3.5 flex items-center justify-between gap-2">
            <span className="px-3 py-1 rounded-full text-[11.5px] font-bold bg-black/45 text-white backdrop-blur-md border border-white/15">
              {resumePodcast && resumeProgress
                ? `Kaldığın Yer · ${resumeProgress.segmentIdx + 1}/${resumeProgress.totalSegments}`
                : 'Günün Seçimi'}
            </span>
            <span className="f-mono px-2.5 py-1 rounded-full text-[11px] bg-black/45 text-white/95 backdrop-blur-md border border-white/15">
              {featuredPodcast.level} · {featuredPodcast.durationMin} dk
            </span>
          </div>

          <div className="absolute inset-x-4 bottom-4 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div className="min-w-0 flex-1">
              <h2 className="f-head text-[20px] sm:text-[24px] leading-[1.15] text-white m-0 line-clamp-2">
                {featuredPodcast.titleTarget || featuredPodcast.title}
              </h2>
              <p className="text-[13px] font-medium text-white/80 m-0 mt-1 truncate">
                {featuredPodcast.title}
              </p>
            </div>

            <span
              className="self-start sm:self-end inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-[13px] font-bold shrink-0 shadow-md transition group-hover:scale-[1.03]"
              style={{ background: theme.accent, color: theme.accentInk }}
            >
              <Play size={13} fill="currentColor" />
              <span>{resumePodcast ? 'Devam Et' : 'Başla'}</span>
            </span>
          </div>
        </button>
      )}

      {/* 2. Unified Daily Goal + 7-Day Streak Habit Bar (Duolingo + Babbel + Gentler Streak) */}
      <button
        type="button"
        onClick={() => setGoalSheetOpen(true)}
        aria-label="Günlük hedef ve haftalık seri"
        className="w-full px-4 py-3.5 rounded-[22px] border-0 cursor-pointer text-left space-y-3 card-elevated transition active:scale-[0.99]"
        style={{ background: theme.card, border: `1px solid ${theme.border}` }}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="relative w-11 h-11 flex items-center justify-center shrink-0">
              <svg width="44" height="44" viewBox="0 0 44 44" className="-rotate-90">
                <circle cx="22" cy="22" r={ringR} fill="none" stroke={theme.surface} strokeWidth="4" />
                <circle
                  cx="22"
                  cy="22"
                  r={ringR}
                  fill="none"
                  stroke={theme.accent}
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeDasharray={ringC}
                  strokeDashoffset={ringOffset}
                  style={{ transition: 'stroke-dashoffset 450ms cubic-bezier(0.22, 1, 0.36, 1)' }}
                />
              </svg>
              <span className="absolute f-mono text-[10.5px]" style={{ color: theme.ink }}>
                {currentCefr}
              </span>
            </div>

            <div className="min-w-0">
              <div className="f-mono text-[15px] leading-tight" style={{ color: theme.ink }}>
                {todayMinutes} / {dailyGoalMinutes} dk
              </div>
              <div className="text-[12px] font-medium mt-0.5 truncate" style={{ color: theme.mute }}>
                {todayMinutes >= dailyGoalMinutes
                  ? 'Bugünkü hedef tamamlandı!'
                  : `Hedefe ${Math.max(1, dailyGoalMinutes - todayMinutes)} dk kaldı`}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center gap-1 text-[13px] font-bold" style={{ color: theme.ink }}>
              <Flame size={15} style={{ color: theme.accent }} />
              <span className="f-mono">{streakDays}</span>
              <span className="text-[12px] font-medium" style={{ color: theme.mute }}>
                gün
              </span>
            </div>
            <ChevronRight size={15} style={{ color: theme.mute }} />
          </div>
        </div>

        {/* 7-Day Mon-Sun Weekly Activity Strip */}
        <div
          className="grid grid-cols-7 gap-1 pt-2.5"
          style={{ borderTop: `1px solid ${theme.border}` }}
        >
          {WEEK_DAYS_TR.map((dayLabel, idx) => {
            const done = doneDaysSet.has(idx);
            const isToday = idx === todayWeekdayIdx;
            return (
              <div key={dayLabel} className="flex flex-col items-center gap-1">
                <span
                  className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold"
                  style={{
                    background: done ? theme.accent : theme.surface,
                    color: done ? theme.accentInk : theme.mute,
                    boxShadow: isToday ? `0 0 0 2px ${theme.card}, 0 0 0 3.5px ${theme.accent}` : 'none',
                  }}
                >
                  {done ? <Check size={11} strokeWidth={3} /> : '·'}
                </span>
                <span
                  className="text-[10px] font-semibold"
                  style={{ color: isToday ? theme.ink : theme.mute }}
                >
                  {dayLabel}
                </span>
              </div>
            );
          })}
        </div>
      </button>

      {/* 3. Today's 3-Step Visual Daily Path */}
      <section className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <span className="text-[12px] font-bold tracking-wide" style={{ color: theme.mute }}>
            Bugünün Planı
          </span>
          <button
            type="button"
            onClick={onOpenWords}
            className="text-[12.5px] font-bold bg-transparent border-0 px-2 py-2 -mr-2 cursor-pointer min-h-[40px] inline-flex items-center"
            style={{ color: theme.accent }}
          >
            {savedWordCount} kelime →
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={() => {
              if (featuredPodcast) {
                onStartPodcast(
                  featuredPodcast.id,
                  false,
                  resumePodcast && resumeProgress ? resumeProgress.segmentIdx : 0
                );
              }
            }}
            className="p-3 sm:p-4 rounded-[22px] border-0 cursor-pointer text-left flex flex-col justify-between gap-3 card-elevated transition active:scale-[0.97]"
            style={{ background: theme.card, border: `1px solid ${theme.border}` }}
          >
            <div className="flex items-center justify-between gap-1">
              <span
                className="w-9 h-9 rounded-2xl flex items-center justify-center shrink-0"
                style={{ background: theme.accentSoft, color: theme.accent }}
              >
                <Headphones size={17} />
              </span>
              {doneListen && (
                <span
                  className="w-5 h-5 rounded-full flex items-center justify-center shrink-0"
                  style={{ background: theme.accentSoft, color: theme.accent }}
                >
                  <Check size={11} strokeWidth={3} />
                </span>
              )}
            </div>
            <div className="min-w-0">
              <div className="text-[14px] sm:text-[15px] font-bold leading-tight truncate" style={{ color: theme.ink }}>
                Dinle
              </div>
              <div className="text-[11.5px] font-medium mt-0.5 truncate" style={{ color: theme.mute }}>
                1 hikâye
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={onOpenSpeak}
            className="p-3 sm:p-4 rounded-[22px] border-0 cursor-pointer text-left flex flex-col justify-between gap-3 card-elevated transition active:scale-[0.97]"
            style={{ background: theme.card, border: `1px solid ${theme.border}` }}
          >
            <div className="flex items-center justify-between gap-1">
              <span
                className="w-9 h-9 rounded-2xl flex items-center justify-center shrink-0"
                style={{ background: theme.surface, color: theme.ink }}
              >
                <Mic size={17} />
              </span>
              {doneSpeak && (
                <span
                  className="w-5 h-5 rounded-full flex items-center justify-center shrink-0"
                  style={{ background: theme.accentSoft, color: theme.accent }}
                >
                  <Check size={11} strokeWidth={3} />
                </span>
              )}
            </div>
            <div className="min-w-0">
              <div className="text-[14px] sm:text-[15px] font-bold leading-tight truncate" style={{ color: theme.ink }}>
                Konuş
              </div>
              <div className="text-[11.5px] font-medium mt-0.5 truncate" style={{ color: theme.mute }}>
                2 dk pratik
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={onOpenQuickQuiz}
            className="p-3 sm:p-4 rounded-[22px] border-0 cursor-pointer text-left flex flex-col justify-between gap-3 card-elevated transition active:scale-[0.97]"
            style={{ background: theme.card, border: `1px solid ${theme.border}` }}
          >
            <div className="flex items-center justify-between gap-1">
              <span
                className="w-9 h-9 rounded-2xl flex items-center justify-center shrink-0"
                style={{ background: theme.surface, color: theme.ink }}
              >
                <Zap size={17} />
              </span>
              {doneQuiz && (
                <span
                  className="w-5 h-5 rounded-full flex items-center justify-center shrink-0"
                  style={{ background: theme.accentSoft, color: theme.accent }}
                >
                  <Check size={11} strokeWidth={3} />
                </span>
              )}
            </div>
            <div className="min-w-0">
              <div className="text-[14px] sm:text-[15px] font-bold leading-tight truncate" style={{ color: theme.ink }}>
                2 dk Quiz
              </div>
              <div className="text-[11.5px] font-medium mt-0.5 truncate" style={{ color: theme.mute }}>
                {dueReviewCount > 0 ? `${dueReviewCount} tekrar` : 'Hızlı test'}
              </div>
            </div>
          </button>
        </div>
      </section>

      {/* 4. Interactive "Günün Kalıbı" Audio Card (Babbel + Readle style) */}
      <div
        className="p-4 rounded-[22px] space-y-2 card-elevated"
        style={{ background: theme.card, border: `1px solid ${theme.border}` }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11.5px] font-bold" style={{ color: theme.accent }}>
            <Sparkles size={13} />
            <span>GÜNÜN KALIBI · {todayPhrase.level}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onPlayPhrase(todayPhrase.phrase)}
              aria-label="Kalıbı dinle"
              className="w-11 h-11 rounded-full flex items-center justify-center border-0 cursor-pointer transition active:scale-95"
              style={{ background: theme.accentSoft, color: theme.accent }}
            >
              <Volume2 size={17} />
            </button>
            <button
              type="button"
              onClick={handleSaveTodayPhrase}
              aria-label="Kelimelerime ekle"
              className="inline-flex items-center gap-1.5 px-3.5 h-11 rounded-full text-[12.5px] font-bold border-0 cursor-pointer transition active:scale-95"
              style={{ background: theme.surface, color: theme.ink }}
            >
              <BookmarkPlus size={14} />
              <span>Kaydet</span>
            </button>
          </div>
        </div>

        <div>
          <div className="f-head text-[18px] leading-snug" style={{ color: theme.ink }}>
            “{todayPhrase.phrase}”
          </div>
          <div className="text-[13.5px] font-semibold mt-0.5" style={{ color: theme.accent }}>
            {todayPhrase.meaningTr}
          </div>
          <p className="text-[12.5px] font-medium m-0 mt-1 leading-relaxed" style={{ color: theme.mute }}>
            {todayPhrase.example}
          </p>
        </div>
      </div>

      {/* 5. CEFR-Badged Fresh Live News Strip (Readle-inspired horizontal shelf) */}
      {freshNews.length > 0 && (
        <section className="space-y-2">
          <div className="flex items-center justify-between px-1">
            <span className="inline-flex items-center gap-1.5 text-[12px] font-bold tracking-wide" style={{ color: theme.mute }}>
              <Newspaper size={13} />
              Güncel Haberler
            </span>
            <button
              type="button"
              onClick={onOpenExplore}
              className="text-[12.5px] font-bold bg-transparent border-0 px-2 py-2 -mr-2 cursor-pointer min-h-[40px] inline-flex items-center"
              style={{ color: theme.accent }}
            >
              Tümü ({newsCount}) →
            </button>
          </div>

          <div className="flex items-stretch gap-2.5 overflow-x-auto no-scrollbar pb-1 pr-6 fade-edge-r snap-x snap-mandatory">
            {freshNews.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onStartPodcast(item.id, false, 0)}
                className="w-[228px] shrink-0 snap-start p-3.5 rounded-[20px] border-0 cursor-pointer text-left flex flex-col justify-between gap-2 card-elevated transition active:scale-[0.98]"
                style={{ background: theme.card, border: `1px solid ${theme.border}` }}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span
                    className="text-[10.5px] font-bold truncate"
                    style={{ color: theme.accent }}
                  >
                    {item.sourceLabel}
                  </span>
                  <span
                    className="f-mono text-[10px] px-1.5 py-0.5 rounded-md shrink-0"
                    style={{ background: theme.surface, color: theme.mute }}
                  >
                    {item.level}
                  </span>
                </div>
                <div
                  className="text-[13.5px] font-bold leading-snug line-clamp-2"
                  style={{ color: theme.ink }}
                >
                  {item.titleTarget || item.title}
                </div>
                <div className="text-[11.5px] font-medium truncate" style={{ color: theme.mute }}>
                  {item.title}
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* 6. Side-by-Side Quick Launch Duo */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
        <button
          type="button"
          onClick={onOpenExplore}
          className="p-3.5 sm:p-4 rounded-[22px] border-0 cursor-pointer text-left flex items-center justify-between gap-2 card-elevated transition active:scale-[0.98]"
          style={{ background: theme.card, border: `1px solid ${theme.border}` }}
        >
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <span
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl flex items-center justify-center shrink-0"
              style={{ background: theme.accentSoft, color: theme.accent }}
            >
              <Compass size={18} />
            </span>
            <div className="min-w-0">
              <div className="text-[14px] sm:text-[15px] font-bold leading-snug truncate" style={{ color: theme.ink }}>
                Keşfet
              </div>
              <div className="text-[11.5px] font-medium truncate" style={{ color: theme.mute }}>
                {newsCount + storyCount} içerik
              </div>
            </div>
          </div>
          <ArrowUpRight size={15} className="shrink-0 opacity-60" style={{ color: theme.mute }} />
        </button>

        <button
          type="button"
          onClick={onOpenReader}
          className="p-3.5 sm:p-4 rounded-[22px] border-0 cursor-pointer text-left flex items-center justify-between gap-2 card-elevated transition active:scale-[0.98]"
          style={{ background: theme.card, border: `1px solid ${theme.border}` }}
        >
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <span
              className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0"
              style={{
                background: theme.accentSoft,
                color: theme.accent,
              }}
            >
              <BookOpen size={18} />
            </span>
            <div className="min-w-0">
              <div className="text-[14px] sm:text-[15px] font-bold leading-snug truncate" style={{ color: theme.ink }}>
                PDF Oku
              </div>
              <div className="text-[11.5px] font-medium truncate" style={{ color: theme.mute }}>
                {documentCount} belge
              </div>
            </div>
          </div>
          <ArrowUpRight size={15} className="shrink-0 opacity-60" style={{ color: theme.mute }} />
        </button>
      </div>

      {/* Tactile iOS Bottom Sheet: Daily Goal & CEFR Level */}
      {goalSheetOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
          onClick={() => setGoalSheetOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-sm rounded-t-[28px] sm:rounded-[28px] p-5 sm:pb-5 space-y-5 shadow-2xl sheet-rise"
            style={{
              background: theme.card,
              color: theme.ink,
              paddingBottom: 'calc(var(--safe-bottom, 0px) + 22px)',
            }}
          >
            <div className="w-9 h-1 rounded-full mx-auto sm:hidden opacity-20" style={{ background: theme.ink }} />

            <div className="flex items-center justify-between">
              <h2 className="f-head text-[19px] m-0">Günlük Hedef & Seviye</h2>
              <button
                type="button"
                aria-label="Kapat"
                onClick={() => setGoalSheetOpen(false)}
                className="w-10 h-10 rounded-full flex items-center justify-center border-0 cursor-pointer"
                style={{ background: theme.surface, color: theme.ink }}
              >
                <X size={16} />
              </button>
            </div>

            <div className="space-y-2">
              <div className="text-[12px] font-bold" style={{ color: theme.mute }}>
                Günlük Süre
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {DAILY_GOAL_OPTIONS.map((g) => {
                  const active = dailyGoalMinutes === g;
                  return (
                    <button
                      key={g}
                      type="button"
                      onClick={() => onChangeDailyGoal(g)}
                      className="min-h-[44px] py-2.5 rounded-xl f-mono text-[12.5px] border-0 cursor-pointer transition"
                      style={{
                        background: active ? theme.accent : theme.surface,
                        color: active ? theme.accentInk : theme.ink,
                      }}
                    >
                      {g} dk
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-[12px] font-bold" style={{ color: theme.mute }}>
                Seviye (CEFR)
              </div>
              <div className="grid grid-cols-4 gap-2">
                {CEFR_LEVELS.map((lvl) => {
                  const active = currentCefr === lvl;
                  return (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => onChangeCefr(lvl)}
                      className="min-h-[44px] py-2.5 rounded-xl f-mono text-[13px] border-0 cursor-pointer transition"
                      style={{
                        background: active ? theme.accent : theme.surface,
                        color: active ? theme.accentInk : theme.ink,
                      }}
                    >
                      {lvl}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
