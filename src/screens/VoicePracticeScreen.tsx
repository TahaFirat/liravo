import React, { useEffect, useState } from 'react';
import { HelpCircle, Mic, MicOff, Send } from 'lucide-react';
import type { LangCode, StoryEpisode, ThemeTokens } from '../../shared/types.js';
import type { BilingualPodcast } from '../../shared/podcasts.js';

interface ChatTurn {
  id: string;
  role: 'partner' | 'user';
  text: string;
  gentleTip?: string;
  pronScore?: number;
}

type MissionKey = 'news' | 'cafe' | 'travel' | 'work' | 'airport';

interface VoicePracticeScreenProps {
  theme: ThemeTokens;
  lang: LangCode;
  activeArticle: BilingualPodcast;
  episodes: StoryEpisode[];
  isListening: boolean;
  transcript: string;
  onStartListening: (onFinal?: (text: string) => void) => boolean;
  onStopListening: () => void;
  onPlayNatural: (text: string) => void;
  onSubmitTurn: (params: {
    learnerText: string;
    targetChunk: string;
    characterName: string;
    usedWhisper: boolean;
  }) => Promise<{ reply: string; gentleTip?: string; pronScore?: number }>;
  onNotify: (msg: string) => void;
}

const MISSIONS: Array<{
  id: MissionKey;
  label: string;
  starter: string;
  targetChunk: string;
  hints: string[];
}> = [
  {
    id: 'news',
    label: 'Haber',
    starter: 'Did you see today’s top story? What do you think about it?',
    targetChunk: 'in my opinion',
    hints: [
      'In my opinion, this is a really important development.',
      'Honestly, I was surprised to read about that today.',
    ],
  },
  {
    id: 'cafe',
    label: 'Kafe',
    starter: 'Good morning! What can I get started for you today?',
    targetChunk: 'could I grab',
    hints: [
      'Hi, could I grab an iced oat latte to go, please?',
      'Could I also add a warm croissant on the side?',
    ],
  },
  {
    id: 'travel',
    label: 'Seyahat',
    starter: 'Welcome! Are you visiting the city for business or vacation?',
    targetChunk: 'which way to',
    hints: [
      'I’m here for a few days. Could you tell me which way to the train station?',
      'Is there a good local restaurant within walking distance?',
    ],
  },
  {
    id: 'work',
    label: 'İş',
    starter: 'Thanks for joining today. Could you tell me a bit about your recent project?',
    targetChunk: 'worked on',
    hints: [
      'Recently, I worked on improving our product speed and user experience.',
      'My main focus was collaborating with the design team to ship on time.',
    ],
  },
  {
    id: 'airport',
    label: 'Havalimanı',
    starter: 'Hello! May I see your passport and boarding pass, please?',
    targetChunk: 'window seat',
    hints: [
      'Here you go. Is there any chance I could get a window seat?',
      'Which gate does my flight depart from?',
    ],
  },
];

export const VoicePracticeScreen: React.FC<VoicePracticeScreenProps> = ({
  theme,
  lang,
  activeArticle,
  episodes,
  isListening,
  transcript,
  onStartListening,
  onStopListening,
  onPlayNatural,
  onSubmitTurn,
  onNotify,
}) => {
  const [topicMode, setTopicMode] = useState<MissionKey>('news');
  const mission = MISSIONS.find((m) => m.id === topicMode) ?? MISSIONS[0];
  const scenario =
    topicMode === 'cafe' ? episodes[0] : topicMode === 'travel' ? episodes[1] ?? episodes[0] : episodes[2] ?? episodes[0];

  const [messages, setMessages] = useState<ChatTurn[]>([]);
  const [input, setInput] = useState('');
  const [hintOpen, setHintOpen] = useState(false);
  const [usedHint, setUsedHint] = useState(false);
  const [sending, setSending] = useState(false);

  const starterText =
    topicMode === 'news' && activeArticle.titleTarget
      ? `Did you see the headline: "${activeArticle.titleTarget}"? What do you think about it?`
      : topicMode === 'cafe' || topicMode === 'travel'
      ? scenario?.roleplayStarter || mission.starter
      : mission.starter;

  const targetChunk =
    topicMode === 'news'
      ? activeArticle.segments[0]?.keyPhrase ?? mission.targetChunk
      : mission.targetChunk;

  const hints =
    topicMode === 'cafe' || topicMode === 'travel'
      ? scenario?.whisperHints?.length
        ? scenario.whisperHints
        : mission.hints
      : mission.hints;

  useEffect(() => {
    setMessages([{ id: `init-${topicMode}-${activeArticle.id}`, role: 'partner', text: starterText }]);
    setHintOpen(false);
    setInput('');
  }, [topicMode, activeArticle.id, lang]);

  const sendMessage = async (raw: string) => {
    const clean = raw.trim();
    if (!clean || sending) return;
    setSending(true);
    setInput('');
    setHintOpen(false);

    const userMsgId = `u-${Date.now()}`;
    setMessages((prev) => [...prev, { id: userMsgId, role: 'user', text: clean }]);

    try {
      const res = await onSubmitTurn({
        learnerText: clean,
        targetChunk,
        characterName: scenario?.characterName || 'George',
        usedWhisper: usedHint,
      });
      setUsedHint(false);
      setMessages((prev) => [
        ...prev.map((m) => (m.id === userMsgId && res.pronScore ? { ...m, pronScore: res.pronScore } : m)),
        { id: `a-${Date.now()}`, role: 'partner', text: res.reply, gentleTip: res.gentleTip },
      ]);
      onPlayNatural(res.reply);
    } finally {
      setSending(false);
    }
  };

  const toggleMic = () => {
    if (isListening) {
      onStopListening();
      if (transcript.trim()) sendMessage(transcript);
      return;
    }
    const ok = onStartListening((finalText) => sendMessage(finalText));
    if (!ok) {
      onNotify('Yazarak veya ipucuyla devam edebilirsin');
    }
  };

  return (
    <div className="flex flex-col gap-2.5 h-[calc(100dvh-146px)] min-h-[420px]">
      {/* Full-Width Scrollable Mission Selector Ribbon */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0 py-0.5">
        {MISSIONS.map((m) => {
          const active = topicMode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => setTopicMode(m.id)}
              className="px-3.5 py-1.5 rounded-full text-[12.5px] font-bold border-0 cursor-pointer transition shrink-0"
              style={{
                background: active ? theme.ink : theme.card,
                color: active ? theme.bg : theme.ink,
                border: active ? '1px solid transparent' : `1px solid ${theme.border}`,
              }}
            >
              {m.label}
            </button>
          );
        })}
      </div>

      {/* Full-Height Sculpted Chat Thread */}
      <div
        className="flex-1 min-h-0 p-3.5 sm:p-4 rounded-[24px] space-y-2.5 overflow-y-auto no-scrollbar card-elevated"
        style={{ background: theme.card, border: `1px solid ${theme.border}` }}
      >
        {messages.map((m) => {
          const isUser = m.role === 'user';
          return (
            <div key={m.id} className={`flex flex-col ${isUser ? 'items-end' : 'items-start'} gap-1`}>
              <div className="flex items-end gap-1.5 max-w-[90%]">
                {isUser && typeof m.pronScore === 'number' && (
                  <span
                    className="f-mono text-[11px] px-1.5 py-0.5 rounded-md shrink-0"
                    style={{
                      background: m.pronScore >= 80 ? 'rgba(16,185,129,0.16)' : theme.surface,
                      color: m.pronScore >= 80 ? '#10B981' : theme.mute,
                    }}
                  >
                    %{m.pronScore}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => !isUser && onPlayNatural(m.text)}
                  className={`px-4 py-2.5 rounded-2xl text-left text-[15.5px] font-medium leading-snug border-0 ${
                    isUser ? 'rounded-br-md' : 'rounded-bl-md cursor-pointer'
                  }`}
                  style={{
                    background: isUser ? theme.ink : theme.surface,
                    color: isUser ? theme.bg : theme.ink,
                  }}
                >
                  {m.text}
                </button>
              </div>
              {m.gentleTip && (
                <div
                  className="max-w-[90%] px-3.5 py-2 rounded-xl text-[13.5px] font-medium leading-relaxed"
                  style={{ background: theme.accentSoft, color: theme.ink }}
                >
                  {m.gentleTip}
                </div>
              )}
            </div>
          );
        })}

        {isListening && (
          <div className="flex flex-col items-center gap-2 py-2">
            <div className="bars-live flex items-center gap-1 h-5">
              {[0, 0.12, 0.24, 0.36, 0.18].map((delay, idx) => (
                <span
                  key={idx}
                  className="vbar w-1 h-5 rounded-full"
                  style={{ background: theme.accent, animationDelay: `${delay}s` }}
                />
              ))}
            </div>
            {transcript && (
              <div className="text-[13.5px] font-bold text-center" style={{ color: theme.accent }}>
                “{transcript}”
              </div>
            )}
          </div>
        )}
      </div>

      {hintOpen && (
        <div
          className="shrink-0 p-2.5 rounded-2xl space-y-1.5 card-elevated"
          style={{ background: theme.card, border: `1px solid ${theme.border}` }}
        >
          {hints.map((hint, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => sendMessage(hint.replace(/^"|"$/g, ''))}
              className="w-full text-left px-3 py-2 rounded-xl text-[13.5px] font-semibold border-0 cursor-pointer"
              style={{ background: theme.surface, color: theme.ink }}
            >
              {hint}
            </button>
          ))}
        </div>
      )}

      <div className="shrink-0 flex items-center gap-2 pt-0.5">
        <button
          type="button"
          onClick={() => {
            setHintOpen((o) => !o);
            setUsedHint(true);
          }}
          aria-label="İpucu"
          className="w-10 h-10 rounded-full flex items-center justify-center border-0 cursor-pointer shrink-0"
          style={{
            background: hintOpen ? theme.accent : theme.surface,
            color: hintOpen ? theme.accentInk : theme.ink,
          }}
        >
          <HelpCircle size={18} />
        </button>

        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') sendMessage(input);
          }}
          placeholder="Yaz veya konuş..."
          className="flex-1 px-4 py-2.5 rounded-full text-[15px] font-medium outline-none"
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
            onClick={() => sendMessage(input)}
            className="w-10 h-10 rounded-full flex items-center justify-center border-0 cursor-pointer shrink-0"
            style={{ background: theme.accent, color: theme.accentInk }}
          >
            <Send size={17} />
          </button>
        ) : (
          <button
            type="button"
            aria-label={isListening ? 'Durdur' : 'Konuş'}
            onClick={toggleMic}
            className="w-10 h-10 rounded-full flex items-center justify-center border-0 cursor-pointer shrink-0"
            style={{
              background: isListening ? theme.accent : theme.ink,
              color: isListening ? theme.accentInk : theme.bg,
            }}
          >
            {isListening ? <MicOff size={17} /> : <Mic size={17} />}
          </button>
        )}
      </div>
    </div>
  );
};
