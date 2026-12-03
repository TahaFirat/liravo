import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  ChevronRight,
  Compass,
  FilePlus2,
  Flame,
  Headphones,
  Loader2,
  Mic,
  Play,
  X,
  Zap,
} from 'lucide-react';
import type { CefrLevel, ThemeTokens } from '../../shared/types.js';
import type { BilingualPodcast } from '../../shared/podcasts.js';
import type { ResumeProgress } from './HomeScreen.js';

interface LandingScreenProps {
  theme: ThemeTokens;
  podcasts: BilingualPodcast[];
  todayMinutes: number;
  dailyGoalMinutes: number;
  streakDays: number;
  savedWordCount: number;
  currentCefr: CefrLevel;
  doneListen: boolean;
  doneSpeak: boolean;
  doneQuiz: boolean;
  resumeProgress: ResumeProgress | null;
  onChangeDailyGoal: (mins: number) => void;
  onChangeCefr: (level: CefrLevel) => void;
  onStartPodcast: (podcastId: string, sleepMode?: boolean, startSegmentIdx?: number) => void;
  onOpenExplore: () => void;
  onOpenSpeak: () => void;
  onOpenQuickQuiz: () => void;
  onOpenWords: () => void;
  onImportCustomText: (params: { title: string; text: string; level: CefrLevel }) => Promise<void>;
}

const DAILY_GOALS = [10, 15, 20, 30] as const;
const CEFR_LEVELS: CefrLevel[] = ['A1', 'A2', 'B1', 'B2'];

/**
 * Flagship Mobile-First Dedicated Home (`Ana Sayfa`):
 * Inspired by Gentler Streak, Blinkist, Babbel & Apple Books:
 * - Zero double-stacked headers or cramped floating header pills
 * - 1 full-bleed Spotlight Hero card with crisp legible typography at 360px+
 * - 1 sculpted unified Daily Progress Activity Card (opens tactile iOS bottom sheet)
 * - 3 cohesive visual Daily Plan tiles (Dinle · Konuş · 2 dk Quiz)
 * - 2 side-by-side Quick Launch cards (Keşfet · Metin Ekle)
 */
export const LandingScreen: React.FC<LandingScreenProps> = ({
  theme,
  podcasts,
  todayMinutes,
  dailyGoalMinutes,
  streakDays,
  savedWordCount,
  currentCefr,
  doneListen,
  doneSpeak,
  doneQuiz,
  resumeProgress,
  onChangeDailyGoal,
  onChangeCefr,
  onStartPodcast,
  onOpenExplore,
  onOpenSpeak,
  onOpenQuickQuiz,
  onOpenWords,
  onImportCustomText,
}) => {
  const [goalSheetOpen, setGoalSheetOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importTitle, setImportTitle] = useState('');
  const [importText, setImportText] = useState('');
  const [importLevel, setImportLevel] = useState<CefrLevel>(currentCefr);
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    setImportLevel(currentCefr);
  }, [currentCefr]);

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

  const storyCount = useMemo(
    () => podcasts.filter((p) => p.category === 'stories').length,
    [podcasts]
  );
  const newsCount = useMemo(
    () => podcasts.filter((p) => !p.isBriefing && p.category !== 'stories').length,
    [podcasts]
  );

  const goalPct = Math.min(1, todayMinutes / Math.max(1, dailyGoalMinutes));
  const ringR = 17;
  const ringC = 2 * Math.PI * ringR;
  const ringOffset = ringC * (1 - goalPct);

  const handleImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (importText.trim().length < 10 || importing) return;
    setImporting(true);
    try {
      await onImportCustomText({
        title: importTitle.trim(),
        text: importText.trim(),
        level: importLevel,
      });
      setImportTitle('');
      setImportText('');
      setImportOpen(false);
    } finally {
      setImporting(false);
    }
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
          className="group relative w-full h-[228px] sm:h-[268px] rounded-[26px] overflow-hidden border-0 p-0 cursor-pointer text-left block card-elevated transition active:scale-[0.99]"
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

          {/* Top Frosted Glass Context Pills */}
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

          {/* Bottom Typography + Clean High-Contrast CTA */}
          <div className="absolute inset-x-4 bottom-4 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div className="min-w-0 flex-1">
              <h2 className="f-head text-[21px] sm:text-[25px] leading-[1.15] text-white m-0 line-clamp-2">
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

      {/* 2. Unified Interactive Daily Progress Card (Gentler Streak / Apple Activity style) */}
      <button
        type="button"
        onClick={() => setGoalSheetOpen(true)}
        aria-label="Günlük hedef ve seviye"
        className="w-full px-4 py-3 rounded-[22px] border-0 cursor-pointer text-left flex items-center justify-between gap-3 card-elevated transition active:scale-[0.99]"
        style={{ background: theme.card, border: `1px solid ${theme.border}` }}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="relative w-11 h-11 flex items-center justify-center shrink-0">
            <svg width="44" height="44" viewBox="0 0 44 44" className="-rotate-90">
              <circle
                cx="22"
                cy="22"
                r={ringR}
                fill="none"
                stroke={theme.surface}
                strokeWidth="4"
              />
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
              Günlük hedef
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
            className="text-[12px] font-semibold bg-transparent border-0 p-0 cursor-pointer"
            style={{ color: theme.accent }}
          >
            {savedWordCount} kelime →
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
          {/* Step 1: Dinle */}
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
            className="p-3 sm:p-4 rounded-[22px] border-0 cursor-pointer text-left flex flex-col justify-between gap-3.5 card-elevated transition active:scale-[0.97]"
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

          {/* Step 2: Konuş */}
          <button
            type="button"
            onClick={onOpenSpeak}
            className="p-3 sm:p-4 rounded-[22px] border-0 cursor-pointer text-left flex flex-col justify-between gap-3.5 card-elevated transition active:scale-[0.97]"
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

          {/* Step 3: 2 dk Quiz */}
          <button
            type="button"
            onClick={onOpenQuickQuiz}
            className="p-3 sm:p-4 rounded-[22px] border-0 cursor-pointer text-left flex flex-col justify-between gap-3.5 card-elevated transition active:scale-[0.97]"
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
                Hızlı test
              </div>
            </div>
          </button>
        </div>
      </section>

      {/* 4. Side-by-Side Quick Launch Duo (Responsive 2-Col even on 360px Mobile!) */}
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
          onClick={() => setImportOpen(true)}
          className="p-3.5 sm:p-4 rounded-[22px] border-0 cursor-pointer text-left flex items-center justify-between gap-2 card-elevated transition active:scale-[0.98]"
          style={{ background: theme.card, border: `1px solid ${theme.border}` }}
        >
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <span
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl flex items-center justify-center shrink-0"
              style={{ background: theme.surface, color: theme.ink }}
            >
              <FilePlus2 size={18} />
            </span>
            <div className="min-w-0">
              <div className="text-[14px] sm:text-[15px] font-bold leading-snug truncate" style={{ color: theme.ink }}>
                Metin Ekle
              </div>
              <div className="text-[11.5px] font-medium truncate" style={{ color: theme.mute }}>
                Kendi metnin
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
            className="w-full sm:max-w-sm rounded-t-[28px] sm:rounded-[28px] p-5 pb-7 sm:pb-5 space-y-5 shadow-2xl sheet-rise"
            style={{ background: theme.card, color: theme.ink }}
          >
            <div className="w-9 h-1 rounded-full mx-auto sm:hidden opacity-20" style={{ background: theme.ink }} />

            <div className="flex items-center justify-between">
              <h2 className="f-head text-[19px] m-0">Günlük Hedef</h2>
              <button
                type="button"
                aria-label="Kapat"
                onClick={() => setGoalSheetOpen(false)}
                className="w-8 h-8 rounded-full flex items-center justify-center border-0 cursor-pointer"
                style={{ background: theme.surface, color: theme.ink }}
              >
                <X size={15} />
              </button>
            </div>

            <div className="space-y-2">
              <div className="text-[12px] font-bold" style={{ color: theme.mute }}>
                Günlük Süre
              </div>
              <div className="grid grid-cols-4 gap-2">
                {DAILY_GOALS.map((g) => {
                  const active = dailyGoalMinutes === g;
                  return (
                    <button
                      key={g}
                      type="button"
                      onClick={() => onChangeDailyGoal(g)}
                      className="f-mono py-2.5 rounded-2xl text-[13.5px] border-0 cursor-pointer transition"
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
                Seviye
              </div>
              <div className="grid grid-cols-4 gap-2">
                {CEFR_LEVELS.map((lv) => {
                  const active = currentCefr === lv;
                  return (
                    <button
                      key={lv}
                      type="button"
                      onClick={() => onChangeCefr(lv)}
                      className="f-mono py-2.5 rounded-2xl text-[13.5px] border-0 cursor-pointer transition"
                      style={{
                        background: active ? theme.ink : theme.surface,
                        color: active ? theme.bg : theme.ink,
                      }}
                    >
                      {lv}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tactile iOS Bottom Sheet: Custom Text Importer */}
      {importOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
          onClick={() => !importing && setImportOpen(false)}
        >
          <form
            onSubmit={handleImportSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md rounded-t-[28px] sm:rounded-[28px] p-5 pb-7 sm:pb-5 space-y-3.5 shadow-2xl sheet-rise"
            style={{ background: theme.card, color: theme.ink }}
          >
            <div className="w-9 h-1 rounded-full mx-auto sm:hidden opacity-20" style={{ background: theme.ink }} />

            <div className="flex items-center justify-between">
              <h2 className="f-head text-[19px] m-0">Metin Ekle</h2>
              <button
                type="button"
                aria-label="Kapat"
                onClick={() => !importing && setImportOpen(false)}
                className="w-8 h-8 rounded-full flex items-center justify-center border-0 cursor-pointer"
                style={{ background: theme.surface, color: theme.ink }}
              >
                <X size={15} />
              </button>
            </div>

            <input
              type="text"
              value={importTitle}
              onChange={(e) => setImportTitle(e.target.value)}
              placeholder="Başlık (opsiyonel)"
              className="w-full px-3.5 py-2.5 rounded-2xl text-[14.5px] font-semibold outline-none border-0"
              style={{ background: theme.surface, color: theme.ink }}
            />

            <textarea
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder="İngilizce makale, hikâye veya metin yapıştır..."
              rows={5}
              required
              className="w-full px-3.5 py-2.5 rounded-2xl text-[14.5px] font-medium outline-none border-0 resize-none"
              style={{ background: theme.surface, color: theme.ink }}
            />

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {CEFR_LEVELS.map((lv) => {
                  const active = importLevel === lv;
                  return (
                    <button
                      key={lv}
                      type="button"
                      onClick={() => setImportLevel(lv)}
                      className="f-mono px-2.5 py-1.5 rounded-xl text-[12px] border-0 cursor-pointer"
                      style={{
                        background: active ? theme.ink : theme.surface,
                        color: active ? theme.bg : theme.mute,
                      }}
                    >
                      {lv}
                    </button>
                  );
                })}
              </div>

              <button
                type="submit"
                disabled={importing || importText.trim().length < 10}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full text-[13.5px] font-bold border-0 cursor-pointer disabled:opacity-45"
                style={{ background: theme.accent, color: theme.accentInk }}
              >
                {importing ? <Loader2 size={14} className="animate-spin" /> : <Play size={13} fill="currentColor" />}
                <span>{importing ? 'Hazırlanıyor' : 'Dinle'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
