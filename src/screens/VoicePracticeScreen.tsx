import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookmarkPlus,
  CheckCircle2,
  HelpCircle,
  Languages,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import type { CefrLevel, LangCode, LexicalChunk, ThemeTokens } from '../../shared/types.js';
import type { BilingualPodcast } from '../../shared/podcasts.js';
import {
  buildMissionStarter,
  COACH_MISSIONS,
  evaluateCoachTurn,
  getMissionConfig,
  type MissionKey,
  type ResponseAnalysis,
  type WordConfidenceChip,
} from '../../shared/conversationCoach.js';
import type { CoachCadenceMode, CoachCorrectionMode } from '../../shared/appSettings.js';
import type { SpeechFinalResult } from '../native/liravoNative.js';
import type { StartListeningOptions } from '../hooks/useSpeech.js';

interface ChatTurn {
  id: string;
  role: 'partner' | 'user';
  text: string;
  textTr?: string;
  feedbackTr?: string;
  naturalUpgrade?: string;
  qualityBadge?: 'Tam Uygun' | 'Kısmen Uygun' | 'Konu Dışı' | 'Anlaşılamadı' | 'İpucu';
  analysis?: ResponseAnalysis;
  pronScore?: number;
  wpm?: number;
  wordChips?: WordConfidenceChip[];
  inputMode?: 'voice' | 'text';
}

interface VoicePracticeScreenProps {
  theme: ThemeTokens;
  lang: LangCode;
  cefrLevel: CefrLevel;
  activeArticle: BilingualPodcast;
  isListening: boolean;
  transcript: string;
  audioLevel: number;
  autoSendVoice?: boolean;
  cadenceMode?: CoachCadenceMode;
  correctionMode?: CoachCorrectionMode;
  onToggleAutoSendVoice?: (next: boolean) => void;
  onStartListening: (options?: StartListeningOptions) => boolean;
  onStopListening: () => void;
  onCancelListening: () => void;
  onPlayNatural: (text: string, rate?: number) => void;
  onSavePhrase: (chunk: LexicalChunk) => void;
  onLogSpeakingMinute: () => void;
  onNotify: (msg: string) => void;
}

export const VoicePracticeScreen: React.FC<VoicePracticeScreenProps> = ({
  theme,
  lang,
  cefrLevel,
  activeArticle,
  isListening,
  transcript,
  audioLevel,
  autoSendVoice: autoSendProp = true,
  cadenceMode = 'natural',
  correctionMode = 'balanced',
  onToggleAutoSendVoice,
  onStartListening,
  onStopListening,
  onCancelListening,
  onPlayNatural,
  onSavePhrase,
  onLogSpeakingMinute,
  onNotify,
}) => {
  const [topicMode, setTopicMode] = useState<MissionKey>('news');
  const [messages, setMessages] = useState<ChatTurn[]>([]);
  const [usedReplyIds, setUsedReplyIds] = useState<string[]>([]);
  const [stageIndex, setStageIndex] = useState(0);
  const [stageGoalTr, setStageGoalTr] = useState('');
  const [currentHints, setCurrentHints] = useState<string[]>([]);
  const [missionCompleted, setMissionCompleted] = useState(false);

  const [input, setInput] = useState('');
  const [hintOpen, setHintOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [autoSendVoice, setAutoSendVoice] = useState(autoSendProp);
  const [openTrIds, setOpenTrIds] = useState<Record<string, boolean>>({});
  const [openAnalysisIds, setOpenAnalysisIds] = useState<Record<string, boolean>>({});
  const [resetNonce, setResetNonce] = useState(0);

  useEffect(() => {
    setAutoSendVoice(autoSendProp);
  }, [autoSendProp]);

  const threadEndRef = useRef<HTMLDivElement | null>(null);
  const messagesRef = useRef<ChatTurn[]>([]);
  messagesRef.current = messages;
  const usedReplyIdsRef = useRef<string[]>([]);
  usedReplyIdsRef.current = usedReplyIds;
  const stageIndexRef = useRef<number>(0);
  stageIndexRef.current = stageIndex;

  const missionCfg = getMissionConfig(topicMode);

  // Only anchor "news" mission to an actual news article (NEVER Aesop's "watched the sheep"!)
  const newsHeadline = useMemo(() => {
    const isNewsCategory =
      activeArticle.isLiveNews ||
      (activeArticle.category !== 'stories' &&
        activeArticle.category !== 'classics' &&
        activeArticle.category !== 'sleep');
    if (isNewsCategory) {
      return activeArticle.titleTarget || activeArticle.title;
    }
    return undefined;
  }, [activeArticle]);

  // Reset conversation cleanly on mission, language, or manual restart
  useEffect(() => {
    onCancelListening();
    const starter = buildMissionStarter(topicMode, lang, topicMode === 'news' ? newsHeadline : undefined);
    setMessages([
      {
        id: `init-${topicMode}-${lang}-${resetNonce}`,
        role: 'partner',
        text: starter.text,
        textTr: starter.textTr,
      },
    ]);
    setUsedReplyIds([]);
    setStageIndex(0);
    setStageGoalTr(starter.goalTr);
    setCurrentHints(starter.hints);
    setMissionCompleted(false);
    setHintOpen(false);
    setOpenTrIds({});
    setInput('');
  }, [topicMode, lang, newsHeadline, resetNonce]);

  // Smooth auto-scroll whenever messages or live transcript grow
  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, isListening, transcript, hintOpen]);

  const contextualStrings = useMemo(() => {
    const base = missionCfg.contextualStrings[lang] ?? missionCfg.contextualStrings.en;
    const hintWords = currentHints
      .join(' ')
      .split(/\s+/)
      .map((w) => w.replace(/[^a-zA-Z0-9'äöüßáéíóúñü]/g, ''))
      .filter((w) => w.length >= 4);
    const headlineWords = newsHeadline
      ? newsHeadline
          .split(/\s+/)
          .map((w) => w.replace(/[^a-zA-Z0-9']/g, ''))
          .filter((w) => w.length >= 4)
      : [];
    return Array.from(new Set([...base, ...headlineWords, ...hintWords])).slice(0, 35);
  }, [missionCfg, lang, currentHints, newsHeadline]);

  const submitLearnerTurn = (
    raw: string,
    mode: 'voice' | 'text',
    telemetry?: SpeechFinalResult
  ) => {
    const clean = raw.trim();
    if (!clean || sending) return;
    setSending(true);
    setInput('');
    setHintOpen(false);

    const lastCoach = [...messagesRef.current].reverse().find((m) => m.role === 'partner');
    const res = evaluateCoachTurn({
      learnerText: clean,
      lang,
      mission: topicMode,
      cefrLevel,
      articleTitle: topicMode === 'news' ? newsHeadline : undefined,
      articleCategory: activeArticle.category,
      lastCoachText: lastCoach?.text,
      turnIndex: stageIndexRef.current,
      usedReplyIds: usedReplyIdsRef.current,
      inputMode: mode,
      speechTelemetry: telemetry,
      cadenceMode,
      correctionMode,
    });

    const userMsgId = `u-${Date.now()}`;
    const userMsg: ChatTurn = {
      id: userMsgId,
      role: 'user',
      text: clean,
      qualityBadge: res.qualityBadge,
      analysis: res.analysis,
      pronScore: res.pronScore,
      wpm: res.wpm,
      wordChips: res.wordChips,
      inputMode: mode,
    };

    // Auto-open analysis panel when reply was off-topic or unintelligible so the user immediately sees WHY!
    if (res.analysis.relevanceStatus === 'off_topic' || res.analysis.relevanceStatus === 'nonsense') {
      setOpenAnalysisIds((prev) => ({ ...prev, [userMsgId]: true }));
    }

    const aiMsg: ChatTurn = {
      id: `a-${Date.now() + 1}`,
      role: 'partner',
      text: res.reply,
      textTr: res.replyTr,
      feedbackTr: res.feedbackTr,
      naturalUpgrade: res.naturalUpgrade,
    };

    setMessages((prev) => [...prev, userMsg, aiMsg]);
    setUsedReplyIds((prev) => [...prev, res.replyId]);
    setStageIndex(res.stageIndex);
    setStageGoalTr(res.stageGoalTr);
    setCurrentHints(res.nextHints);
    if (res.missionCompleted) {
      setMissionCompleted(true);
    }

    onLogSpeakingMinute();
    onPlayNatural(res.reply, 0.96);
    setSending(false);
  };

  const handleToggleMic = () => {
    if (isListening) {
      onStopListening();
      return;
    }
    const started = onStartListening({
      contextualStrings,
      autoStopSilenceMs: 1900,
      onFinal: (result) => {
        if (!result.transcript.trim()) return;
        if (autoSendVoice) {
          submitLearnerTurn(result.transcript, 'voice', result);
        } else {
          setInput(result.transcript);
        }
      },
      onError: (msg) => {
        onNotify(msg);
      },
    });
    if (!started) {
      onNotify('Mikrofon açılamadı — yazarak devam edebilirsin');
    }
  };

  const toggleTr = (id: string) => {
    setOpenTrIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleSaveUpgrade = (phrase: string) => {
    onSavePhrase({
      id: `coach-${Date.now()}`,
      lang,
      chunkText: phrase,
      ipa: '',
      translationTr: 'Doğal konuşma kalıbı',
      cefrLevel,
      sceneId: `speak-${missionCfg.id}`,
      sceneTitle: `${missionCfg.labelTr} Pratiği`,
      sceneImage: activeArticle.coverImage,
      exampleSentence: phrase,
      patternNoteTr: `${missionCfg.labelTr} konuşma pratiğinden kaydedildi.`,
      frequencyRank: 150,
    });
  };

  const voiceTurns = messages.filter((m) => m.role === 'user' && typeof m.pronScore === 'number');
  const avgVoiceClarity =
    voiceTurns.length > 0
      ? Math.round(voiceTurns.reduce((acc, m) => acc + (m.pronScore ?? 0), 0) / voiceTurns.length)
      : null;

  const progressPct = Math.min(100, Math.round((stageIndex / Math.max(1, missionCfg.totalStages)) * 100));

  return (
    <div className="flex flex-col gap-2 h-full min-h-0">
      {/* Mission Selector Ribbon (6 Real Scenarios with Smooth Right Fade) */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0 py-0.5 pr-6 fade-edge-r">
        {COACH_MISSIONS.map((m) => {
          const active = topicMode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => setTopicMode(m.id)}
              className="px-3.5 min-h-[38px] rounded-full text-[12.5px] font-bold border-0 cursor-pointer transition shrink-0"
              style={{
                background: active ? theme.accent : theme.card,
                color: active ? theme.accentInk : theme.ink,
                border: active ? '1px solid transparent' : `1px solid ${theme.border}`,
              }}
            >
              {m.labelTr}
            </button>
          );
        })}
      </div>

      {/* Clean 2-Row Mission Progress & Goal Header (Zero Cramped Wrapping!) */}
      <div
        className="shrink-0 px-3.5 py-2.5 rounded-2xl space-y-2"
        style={{ background: theme.card, border: `1px solid ${theme.border}` }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="text-[12.5px] font-extrabold leading-tight truncate" style={{ color: theme.accent }}>
              {missionCfg.roleTitleTr}
            </div>
            <div className="text-[12px] font-medium truncate mt-0.5" style={{ color: theme.mute }}>
              {missionCompleted ? 'Görev tamamlandı!' : stageGoalTr}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                const next = !autoSendVoice;
                setAutoSendVoice(next);
                onToggleAutoSendVoice?.(next);
              }}
              className="px-3 min-h-[36px] rounded-full text-[11.5px] font-bold border-0 cursor-pointer shrink-0 transition"
              style={{
                background: autoSendVoice ? theme.accentSoft : theme.surface,
                color: autoSendVoice ? theme.accent : theme.mute,
              }}
              title="Mikrofon bitince otomatik gönder veya önce metin kutusunda kontrol et"
            >
              {autoSendVoice ? 'Oto Gönder' : 'Önce Kontrol'}
            </button>

            <button
              type="button"
              aria-label="Sohbeti yenile"
              onClick={() => setResetNonce((n) => n + 1)}
              className="w-9 h-9 rounded-full flex items-center justify-center border-0 cursor-pointer shrink-0 transition active:scale-95"
              style={{ background: theme.surface, color: theme.ink }}
            >
              <RotateCcw size={14} />
            </button>
          </div>
        </div>

        <div className="h-1.5 w-full rounded-full overflow-hidden" style={{ background: theme.surface }}>
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{ width: `${Math.max(14, progressPct)}%`, background: theme.accent }}
          />
        </div>
      </div>

      {/* Sculpted Chat Thread */}
      <div
        className="flex-1 min-h-0 p-3.5 sm:p-4 rounded-[24px] space-y-3 overflow-y-auto no-scrollbar card-elevated"
        style={{ background: theme.card, border: `1px solid ${theme.border}` }}
      >
        {messages.map((m) => {
          const isUser = m.role === 'user';
          const showTr = Boolean(openTrIds[m.id]);

          return (
            <div key={m.id} className={`flex flex-col ${isUser ? 'items-end' : 'items-start'} gap-1.5`}>
              <div className={`flex items-end gap-1.5 max-w-[92%] ${isUser ? 'flex-row' : 'flex-row'}`}>
                {/* Honest Score / Appropriateness Badge on User Turns (Tap to expand detailed 3-bar analysis!) */}
                {isUser && (
                  <div className="flex flex-col items-end gap-0.5 shrink-0 pb-1">
                    {typeof m.pronScore === 'number' && (
                      <span
                        className="f-mono text-[11px] px-1.5 py-0.5 rounded-md"
                        style={{
                          background:
                            m.pronScore >= 85
                              ? 'rgba(16,185,129,0.16)'
                              : m.pronScore >= 70
                              ? 'rgba(245,158,11,0.16)'
                              : 'rgba(239,68,68,0.14)',
                          color:
                            m.pronScore >= 85 ? '#10B981' : m.pronScore >= 70 ? '#D97706' : '#EF4444',
                        }}
                      >
                        %{m.pronScore}
                      </span>
                    )}
                    {m.qualityBadge && (
                      <button
                        type="button"
                        onClick={() =>
                          setOpenAnalysisIds((prev) => ({ ...prev, [m.id]: !prev[m.id] }))
                        }
                        className="text-[10.5px] font-bold px-1.5 py-0.5 rounded-md border-0 cursor-pointer"
                        style={{
                          background:
                            m.qualityBadge === 'Tam Uygun'
                              ? 'rgba(16,185,129,0.14)'
                              : m.qualityBadge === 'Konu Dışı' || m.qualityBadge === 'Anlaşılamadı'
                              ? 'rgba(239,68,68,0.15)'
                              : 'rgba(245,158,11,0.16)',
                          color:
                            m.qualityBadge === 'Tam Uygun'
                              ? '#10B981'
                              : m.qualityBadge === 'Konu Dışı' || m.qualityBadge === 'Anlaşılamadı'
                              ? '#EF4444'
                              : '#D97706',
                        }}
                        title="Cevap analizini göster/gizle"
                      >
                        {m.qualityBadge}
                      </button>
                    )}
                    {typeof m.wpm === 'number' && m.wpm > 0 && (
                      <span className="f-mono text-[9.5px]" style={{ color: theme.mute }}>
                        {m.wpm} wpm
                      </span>
                    )}
                  </div>
                )}

                <div
                  className={`px-3.5 py-2.5 rounded-2xl text-left text-[15.5px] font-medium leading-snug ${
                    isUser ? 'rounded-br-md' : 'rounded-bl-md'
                  }`}
                  style={{
                    background: isUser ? theme.ink : theme.surface,
                    color: isUser ? theme.bg : theme.ink,
                  }}
                >
                  {/* Per-word acoustic confidence chips for spoken user turns */}
                  {isUser && m.wordChips && m.wordChips.length > 0 ? (
                    <div className="flex flex-wrap gap-x-1 gap-y-0.5">
                      {m.wordChips.map((w, idx) => {
                        const isWeak = w.confidencePct < 75;
                        return (
                          <button
                            key={`${w.text}-${idx}`}
                            type="button"
                            onClick={() => onPlayNatural(w.text, 0.85)}
                            className="bg-transparent border-0 p-0 text-left cursor-pointer"
                            style={{
                              color: 'inherit',
                              textDecoration: isWeak ? 'underline wavy #F59E0B' : 'none',
                              textUnderlineOffset: '3px',
                            }}
                            title={`Netlik: %${w.confidencePct} — Dinlemek için dokun`}
                          >
                            {w.text}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <span>{m.text}</span>
                  )}

                  {/* AI Bubble Inline Controls: Comfortable Touch Targets */}
                  {!isUser && (
                    <div className="flex items-center gap-2 mt-2.5 pt-2" style={{ borderTop: `1px solid ${theme.border}` }}>
                      <button
                        type="button"
                        onClick={() => onPlayNatural(m.text, 0.96)}
                        className="inline-flex items-center gap-1.5 px-2.5 min-h-[34px] rounded-lg text-[12px] font-bold border-0 cursor-pointer transition active:scale-95"
                        style={{ background: theme.card, color: theme.accent }}
                      >
                        <Volume2 size={13} />
                        Dinle
                      </button>
                      {m.textTr && (
                        <button
                          type="button"
                          onClick={() => toggleTr(m.id)}
                          className="inline-flex items-center gap-1.5 px-2.5 min-h-[34px] rounded-lg text-[12px] font-bold border-0 cursor-pointer transition active:scale-95"
                          style={{
                            background: showTr ? theme.accentSoft : theme.card,
                            color: showTr ? theme.accent : theme.mute,
                          }}
                        >
                          <Languages size={13} />
                          {showTr ? 'Gizle' : 'TR Çeviri'}
                        </button>
                      )}
                    </div>
                  )}

                  {!isUser && showTr && m.textTr && (
                    <div
                      className="mt-1.5 text-[13px] font-medium leading-snug opacity-85"
                      style={{ color: theme.mute }}
                    >
                      {m.textTr}
                    </div>
                  )}
                </div>
              </div>

              {/* Expandable Real Answer Analysis Card on User Turns (Labeled Bars!) */}
              {isUser && m.analysis && openAnalysisIds[m.id] && (
                <div
                  className="w-full max-w-[92%] px-3.5 py-3 rounded-2xl text-[12.5px] space-y-2"
                  style={{ background: theme.surface, border: `1px solid ${theme.border}`, color: theme.ink }}
                >
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] font-bold">
                        <span style={{ color: theme.mute }}>Uygunluk</span>
                        <span className="f-mono" style={{ color: theme.ink }}>
                          %{m.analysis.relevanceScore}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full overflow-hidden" style={{ background: theme.card }}>
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${m.analysis.relevanceScore}%`,
                            background:
                              m.analysis.relevanceScore >= 80
                                ? '#10B981'
                                : m.analysis.relevanceScore >= 55
                                ? '#F59E0B'
                                : '#EF4444',
                          }}
                        />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] font-bold">
                        <span style={{ color: theme.mute }}>Doğallık</span>
                        <span className="f-mono" style={{ color: theme.accent }}>
                          %{m.analysis.naturalnessScore}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full overflow-hidden" style={{ background: theme.card }}>
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${m.analysis.naturalnessScore}%`, background: theme.accent }}
                        />
                      </div>
                    </div>
                  </div>
                  <div className="font-medium leading-snug" style={{ color: theme.mute }}>
                    {m.analysis.summaryTr}
                  </div>
                </div>
              )}

              {/* Concise Turkish Coaching Feedback (ONLY when genuinely helpful) */}
              {!isUser && m.feedbackTr && (
                <div
                  className="max-w-[92%] px-3.5 py-2.5 rounded-xl text-[13px] font-medium leading-relaxed space-y-1.5"
                  style={{ background: theme.accentSoft, color: theme.ink }}
                >
                  <div className="flex items-start gap-1.5">
                    <Sparkles size={14} className="shrink-0 mt-0.5" style={{ color: theme.accent }} />
                    <span>{m.feedbackTr}</span>
                  </div>
                  {m.naturalUpgrade && (
                    <div className="flex items-center gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => onPlayNatural(m.naturalUpgrade!, 0.92)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11.5px] font-bold border-0 cursor-pointer"
                        style={{ background: theme.card, color: theme.ink }}
                      >
                        <Volume2 size={12} />
                        Dinle
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveUpgrade(m.naturalUpgrade!)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11.5px] font-bold border-0 cursor-pointer"
                        style={{ background: theme.card, color: theme.accent }}
                      >
                        <BookmarkPlus size={12} />
                        Kaydet
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {/* Mission Completion Celebration Card */}
        {missionCompleted && (
          <div
            className="p-3.5 rounded-2xl space-y-2"
            style={{ background: theme.accentSoft, border: `1px solid ${theme.border}` }}
          >
            <div className="flex items-center gap-2 text-[14px] font-extrabold" style={{ color: theme.accent }}>
              <CheckCircle2 size={17} />
              <span>{missionCfg.labelTr} görevi tamamlandı!</span>
            </div>
            <div className="text-[12.5px] font-medium" style={{ color: theme.ink }}>
              {messages.filter((m) => m.role === 'user').length} tur akıcı konuşma yaptın
              {avgVoiceClarity !== null ? ` · Ortalama telaffuz netliği: %${avgVoiceClarity}` : ''}.
            </div>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setResetNonce((n) => n + 1)}
                className="px-3 py-1.5 rounded-xl text-[12px] font-bold border-0 cursor-pointer"
                style={{ background: theme.ink, color: theme.bg }}
              >
                Tekrar Pratik Yap
              </button>
              <button
                type="button"
                onClick={() => {
                  const idx = COACH_MISSIONS.findIndex((m) => m.id === topicMode);
                  const next = COACH_MISSIONS[(idx + 1) % COACH_MISSIONS.length];
                  setTopicMode(next.id);
                }}
                className="px-3 py-1.5 rounded-xl text-[12px] font-bold border-0 cursor-pointer"
                style={{ background: theme.card, color: theme.ink }}
              >
                Sonraki Senaryo
              </button>
            </div>
          </div>
        )}

        {/* Real-Time Streaming Transcript & 20 Hz RMS Waveform Card */}
        {isListening && (
          <div
            className="p-3.5 rounded-2xl flex flex-col items-center gap-2.5"
            style={{ background: theme.surface, border: `1px solid ${theme.accent}` }}
          >
            <div className="flex items-center justify-center gap-1 h-7">
              {[0.55, 0.85, 1.0, 0.72, 0.95, 0.65, 0.48].map((mult, idx) => {
                const barH = Math.max(6, Math.round((0.18 + audioLevel * 0.82) * mult * 26));
                return (
                  <span
                    key={idx}
                    className="w-1.5 rounded-full transition-all duration-75"
                    style={{ height: `${barH}px`, background: theme.accent }}
                  />
                );
              })}
            </div>
            <div className="text-[14px] font-semibold text-center leading-snug min-h-[20px]" style={{ color: theme.ink }}>
              {transcript ? `“${transcript}”` : 'Dinliyorum… rahatça konuş'}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onCancelListening}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[12px] font-bold border-0 cursor-pointer"
                style={{ background: theme.card, color: theme.mute }}
              >
                <X size={13} />
                İptal
              </button>
              <button
                type="button"
                onClick={onStopListening}
                className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full text-[12px] font-bold border-0 cursor-pointer"
                style={{ background: theme.accent, color: theme.accentInk }}
              >
                <Send size={13} />
                Bitir & Gönder
              </button>
            </div>
          </div>
        )}

        <div ref={threadEndRef} />
      </div>

      {/* Dynamic Per-Turn Reply Hints (with Clean Header & Close Button) */}
      {hintOpen && currentHints.length > 0 && (
        <div
          className="shrink-0 p-3 rounded-2xl space-y-1.5 card-elevated sheet-rise"
          style={{ background: theme.card, border: `1px solid ${theme.border}` }}
        >
          <div className="flex items-center justify-between px-1 pb-0.5">
            <span className="text-[11.5px] font-bold uppercase tracking-wide" style={{ color: theme.mute }}>
              Örnek Yanıtlar · Dokunarak Gönder
            </span>
            <button
              type="button"
              aria-label="İpuçlarını kapat"
              onClick={() => setHintOpen(false)}
              className="w-8 h-8 rounded-full flex items-center justify-center border-0 cursor-pointer"
              style={{ background: theme.surface, color: theme.ink }}
            >
              <X size={14} />
            </button>
          </div>
          {currentHints.map((hint, idx) => (
            <button
              key={`${hint}-${idx}`}
              type="button"
              onClick={() => submitLearnerTurn(hint.replace(/^"|"$/g, ''), 'text')}
              className="w-full text-left px-3.5 py-2.5 min-h-[42px] rounded-xl text-[13.5px] font-semibold border-0 cursor-pointer transition active:scale-[0.99]"
              style={{ background: theme.surface, color: theme.ink }}
            >
              {hint}
            </button>
          ))}
        </div>
      )}

      {/* Keyboard-Safe Input & High-Contrast Exact 44x44pt Apple HIG Mic Bar */}
      <div className="shrink-0 flex items-center gap-2 pt-0.5">
        <button
          type="button"
          onClick={() => setHintOpen((o) => !o)}
          aria-label="İpucu"
          className="w-[44px] h-[44px] rounded-full flex items-center justify-center border-0 cursor-pointer shrink-0 transition active:scale-95"
          style={{
            background: hintOpen ? theme.accent : theme.surface,
            color: hintOpen ? theme.accentInk : theme.ink,
          }}
        >
          <HelpCircle size={19} />
        </button>

        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') submitLearnerTurn(input, 'text');
          }}
          placeholder="Yaz veya mikrofona dokun..."
          className="flex-1 min-w-0 h-[44px] px-4 rounded-full text-[16px] font-medium outline-none"
          style={{
            background: theme.card,
            color: theme.ink,
            border: `1px solid ${theme.border}`,
          }}
        />

        {input.trim() ? (
          <button
            type="button"
            aria-label="Gönder"
            onClick={() => submitLearnerTurn(input, 'text')}
            className="w-[44px] h-[44px] rounded-full flex items-center justify-center border-0 cursor-pointer shrink-0 transition active:scale-95"
            style={{ background: theme.accent, color: theme.accentInk }}
          >
            <Send size={18} />
          </button>
        ) : (
          <button
            type="button"
            aria-label={isListening ? 'Durdur' : 'Konuş'}
            onClick={handleToggleMic}
            className="w-[44px] h-[44px] rounded-full flex items-center justify-center border-0 cursor-pointer shrink-0 shadow-sm transition active:scale-95"
            style={{
              background: isListening ? '#EF4444' : theme.accent,
              color: isListening ? '#FFFFFF' : theme.accentInk,
            }}
          >
            {isListening ? <MicOff size={18} /> : <Mic size={18} />}
          </button>
        )}
      </div>
    </div>
  );
};
