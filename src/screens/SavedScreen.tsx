import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpenCheck,
  Check,
  ChevronLeft,
  ChevronRight,
  MoreHorizontal,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Star,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import type { CefrLevel, LangCode, LexicalChunk, ThemeTokens, VaultItem } from '../../shared/types.js';
import { exportVaultToAnkiTsv, exportVaultToCsv } from '../../shared/exportUtils.js';
import { translateTextSmart } from '../native/liravoNative.js';

interface SavedScreenProps {
  theme: ThemeTokens;
  lang: LangCode;
  vault: VaultItem[];
  autoStartQuiz?: boolean;
  onConsumeAutoQuiz?: () => void;
  onPlayNatural: (text: string) => void;
  onAddCustomWord: (chunk: LexicalChunk) => Promise<void>;
  onUpdateWord: (
    item: VaultItem,
    updates: Partial<
      Pick<VaultItem, 'chunkText' | 'translationTr' | 'cefrLevel' | 'exampleSentence' | 'patternNoteTr'>
    >
  ) => Promise<void>;
  onDeleteWord: (id: string) => Promise<void>;
  onToggleStar: (item: VaultItem) => Promise<void>;
  onRecallGrade: (item: VaultItem, grade: 'again' | 'hard' | 'good') => Promise<void>;
  onRestoreSamples?: () => Promise<void>;
  onNotify: (msg: string) => void;
}

type FilterKey = 'all' | 'pinned' | CefrLevel;

const FILTERS: Array<{ k: FilterKey; label: string }> = [
  { k: 'all', label: 'Tümü' },
  { k: 'pinned', label: 'Favori' },
  { k: 'A1', label: 'A1' },
  { k: 'A2', label: 'A2' },
  { k: 'B1', label: 'B1' },
  { k: 'B2', label: 'B2' },
];

const LEVELS: CefrLevel[] = ['A1', 'A2', 'B1', 'B2'];
const WORDS_PER_PAGE = 10;
const SWIPE_DELETE_THRESHOLD = 88;

function downloadFile(name: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

interface SwipeableWordRowProps {
  item: VaultItem;
  theme: ThemeTokens;
  isLast: boolean;
  onPlay: () => void;
  onEdit: () => void;
  onSwipeDelete: (item: VaultItem) => void;
}

/**
 * Sleek Tech-Minimalist Swipeable Row:
 * - Drag LEFT or RIGHT (mouse or touch) past 88px to smoothly dismiss & delete with instant Undo!
 * - Tap the row to hear natural studio pronunciation; single compact Pencil button to edit.
 */
const SwipeableWordRow: React.FC<SwipeableWordRowProps> = ({
  item,
  theme,
  isLast,
  onPlay,
  onEdit,
  onSwipeDelete,
}) => {
  const [offsetX, setOffsetX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [dismissing, setDismissing] = useState<'left' | 'right' | null>(null);

  const startXRef = useRef(0);
  const startYRef = useRef(0);
  const lockedAxisRef = useRef<'x' | 'y' | null>(null);
  const movedRef = useRef(false);
  const crossedThresholdRef = useRef(false);

  const absX = Math.abs(offsetX);
  const armed = absX >= SWIPE_DELETE_THRESHOLD;
  const revealOpacity = Math.min(1, absX / SWIPE_DELETE_THRESHOLD);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dismissing) return;
    if ((e.target as HTMLElement).closest('button')) return;
    startXRef.current = e.clientX;
    startYRef.current = e.clientY;
    lockedAxisRef.current = null;
    movedRef.current = false;
    crossedThresholdRef.current = false;
    setDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore synthetic events
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || dismissing) return;
    const dx = e.clientX - startXRef.current;
    const dy = e.clientY - startYRef.current;

    if (!lockedAxisRef.current) {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
      lockedAxisRef.current = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
    }

    if (lockedAxisRef.current === 'y') {
      setDragging(false);
      setOffsetX(0);
      return;
    }

    movedRef.current = true;
    const clamped = Math.max(-220, Math.min(220, dx));
    setOffsetX(clamped);

    const nowArmed = Math.abs(clamped) >= SWIPE_DELETE_THRESHOLD;
    if (nowArmed && !crossedThresholdRef.current) {
      crossedThresholdRef.current = true;
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate(10);
        } catch {
          // ignore
        }
      }
    } else if (!nowArmed) {
      crossedThresholdRef.current = false;
    }
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || dismissing) return;
    setDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    if (Math.abs(offsetX) >= SWIPE_DELETE_THRESHOLD) {
      const dir = offsetX > 0 ? 'right' : 'left';
      setDismissing(dir);
      setOffsetX(dir === 'right' ? 420 : -420);
      window.setTimeout(() => {
        onSwipeDelete(item);
      }, 200);
    } else {
      setOffsetX(0);
    }
  };

  const strengthColor =
    item.retrievability >= 85 ? '#10B981' : item.retrievability >= 65 ? theme.accent : '#F59E0B';

  return (
    <div
      data-word-row={item.id}
      className="relative overflow-hidden transition-all duration-200"
      style={{
        maxHeight: dismissing ? 0 : 120,
        opacity: dismissing ? 0 : 1,
        borderBottom: isLast || dismissing ? 'none' : `1px solid ${theme.border}`,
      }}
    >
      {/* Sleek Left & Right Red Swipe-to-Delete Backdrop */}
      <div
        aria-hidden="true"
        className="absolute inset-0 flex items-center justify-between px-4 select-none pointer-events-none transition-colors duration-150"
        style={{
          background: armed ? '#DC2626' : 'rgba(220, 38, 38, 0.84)',
          color: '#FFFFFF',
          opacity: revealOpacity,
        }}
      >
        <div className="flex items-center gap-1.5 text-[12.5px] font-bold">
          <Trash2 size={15} />
          <span>{armed && offsetX > 0 ? 'Bırak · Sil' : 'Sil'}</span>
        </div>
        <div className="flex items-center gap-1.5 text-[12.5px] font-bold">
          <span>{armed && offsetX < 0 ? 'Bırak · Sil' : 'Sil'}</span>
          <Trash2 size={15} />
        </div>
      </div>

      {/* Foreground Compact Tech Row */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onClick={() => {
          if (!movedRef.current && !dismissing) onPlay();
        }}
        className="relative px-3.5 py-2.5 flex items-center justify-between gap-3 cursor-grab active:cursor-grabbing select-none"
        style={{
          background: theme.card,
          touchAction: 'pan-y',
          transform: `translate3d(${offsetX}px, 0, 0)`,
          transition: dragging ? 'none' : 'transform 240ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        <div className="flex items-center gap-3 min-w-0 flex-1">
          {/* Minimal 3px Memory Strength Rail */}
          <span
            className="w-[3px] h-7 rounded-full shrink-0"
            style={{ background: strengthColor, opacity: 0.85 }}
          />

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="text-[15.5px] font-bold leading-snug truncate"
                style={{ color: theme.ink }}
              >
                {item.chunkText}
              </span>
              <span
                className="f-mono text-[10.5px] px-1.5 py-0.5 rounded-md shrink-0"
                style={{ background: theme.surface, color: theme.mute }}
              >
                {item.cefrLevel}
              </span>
              {item.pinnedForStory && (
                <Star size={12} fill={theme.accent} className="shrink-0" style={{ color: theme.accent }} />
              )}
            </div>
            <div
              className="text-[13.5px] font-medium leading-snug truncate mt-0.5"
              style={{ color: theme.mute }}
            >
              {item.translationTr}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            aria-label={`${item.chunkText} sesli dinle`}
            onClick={(e) => {
              e.stopPropagation();
              onPlay();
            }}
            className="w-10 h-10 rounded-full flex items-center justify-center border-0 cursor-pointer transition active:scale-95 shrink-0"
            style={{ background: theme.accentSoft, color: theme.accent }}
          >
            <Volume2 size={15} />
          </button>
          <button
            type="button"
            aria-label={`${item.chunkText} düzenle`}
            onClick={(e) => {
              e.stopPropagation();
              onEdit();
            }}
            className="w-10 h-10 rounded-full flex items-center justify-center border-0 cursor-pointer transition active:scale-95 shrink-0"
            style={{ background: theme.surface, color: theme.mute }}
          >
            <Pencil size={14} />
          </button>
        </div>
      </div>
    </div>
  );
};

/**
 * Compact Tech-Minimalist Vocabulary Studio (`Kelimelerim`):
 * - Swipe left OR right to delete any word with instant Undo bar.
 * - Compact hairline-divided rows, inline search + level filter, FSRS-7 Active Recall flashcards.
 */
export const SavedScreen: React.FC<SavedScreenProps> = ({
  theme,
  lang,
  vault,
  autoStartQuiz = false,
  onConsumeAutoQuiz,
  onPlayNatural,
  onAddCustomWord,
  onUpdateWord,
  onDeleteWord,
  onToggleStar,
  onRecallGrade,
  onRestoreSamples,
  onNotify,
}) => {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterKey>('all');
  const [page, setPage] = useState(1);
  const [menuOpen, setMenuOpen] = useState(false);

  // Undo snackbar after swipe-to-delete
  const [undoItem, setUndoItem] = useState<VaultItem | null>(null);
  const undoTimerRef = useRef<number | null>(null);

  // Add / Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<VaultItem | null>(null);
  const [formWord, setFormWord] = useState('');
  const [formTr, setFormTr] = useState('');
  const [formExample, setFormExample] = useState('');
  const [formLevel, setFormLevel] = useState<CefrLevel>('B1');
  const [translating, setTranslating] = useState(false);

  // Active Recall Study Session state (Kart Flashcard | Test 4-Option Quiz)
  const [studyOpen, setStudyOpen] = useState(false);
  const [studyMode, setStudyMode] = useState<'flashcard' | 'quiz'>('flashcard');
  const [studyQueue, setStudyQueue] = useState<VaultItem[]>([]);
  const [studyIdx, setStudyIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [quizPicked, setQuizPicked] = useState<string | null>(null);
  const [quizCorrectCount, setQuizCorrectCount] = useState(0);
  const [sessionDone, setSessionDone] = useState(false);

  useEffect(() => {
    setPage(1);
  }, [search, filter, lang]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (modalOpen) setModalOpen(false);
      else if (menuOpen) setMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modalOpen, menuOpen]);

  useEffect(() => {
    return () => {
      if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    };
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return vault.filter((item) => {
      const matchQ =
        !q ||
        item.chunkText.toLowerCase().includes(q) ||
        item.translationTr.toLowerCase().includes(q);
      const matchF =
        filter === 'all' ||
        (filter === 'pinned' && item.pinnedForStory) ||
        filter === item.cefrLevel;
      return matchQ && matchF;
    });
  }, [vault, search, filter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / WORDS_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const visibleWords = useMemo(() => {
    const start = (safePage - 1) * WORDS_PER_PAGE;
    return filtered.slice(start, start + WORDS_PER_PAGE);
  }, [filtered, safePage]);

  const handleSwipeDelete = async (item: VaultItem) => {
    setUndoItem(item);
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    undoTimerRef.current = window.setTimeout(() => setUndoItem(null), 5000);
    await onDeleteWord(item.id);
  };

  const handleUndoDelete = async () => {
    if (!undoItem) return;
    const restore = undoItem;
    setUndoItem(null);
    if (undoTimerRef.current) window.clearTimeout(undoTimerRef.current);
    await onAddCustomWord({
      id: restore.id,
      lang: restore.lang,
      cefrLevel: restore.cefrLevel,
      chunkText: restore.chunkText,
      ipa: restore.ipa || '',
      translationTr: restore.translationTr,
      patternNoteTr: restore.patternNoteTr || 'Geri yüklendi.',
      sceneId: restore.sceneId || 'custom',
      sceneTitle: restore.sceneTitle || 'Kelimelerim',
      sceneImage: restore.sceneImage || '',
      exampleSentence: restore.exampleSentence || restore.chunkText,
      frequencyRank: restore.frequencyRank || 400,
    });
  };

  const openAddModal = () => {
    setEditingItem(null);
    setFormWord('');
    setFormTr('');
    setFormExample('');
    setFormLevel('B1');
    setModalOpen(true);
  };

  const openEditModal = (item: VaultItem) => {
    setEditingItem(item);
    setFormWord(item.chunkText);
    setFormTr(item.translationTr);
    setFormExample(item.exampleSentence);
    setFormLevel(item.cefrLevel);
    setModalOpen(true);
  };

  const handleAutoTranslate = async () => {
    const clean = formWord.trim();
    if (!clean) return;
    setTranslating(true);
    try {
      const tr = await translateTextSmart(clean, lang, 'tr');
      if (tr) {
        setFormTr(tr);
      } else {
        onNotify('Çeviri alınamadı');
      }
    } catch {
      onNotify('Çeviri alınamadı');
    } finally {
      setTranslating(false);
    }
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    const word = formWord.trim();
    const tr = formTr.trim();
    if (!word || !tr) {
      onNotify('Kelime ve Türkçe anlamı gerekli');
      return;
    }

    if (editingItem) {
      await onUpdateWord(editingItem, {
        chunkText: word,
        translationTr: tr,
        cefrLevel: formLevel,
        exampleSentence: formExample.trim() || editingItem.exampleSentence,
      });
    } else {
      await onAddCustomWord({
        id: `custom-${Date.now()}`,
        lang,
        cefrLevel: formLevel,
        chunkText: word,
        ipa: '',
        translationTr: tr,
        patternNoteTr: 'Kelimelerim listesine eklendi.',
        sceneId: 'custom',
        sceneTitle: 'Kelimelerim',
        sceneImage: '',
        exampleSentence: formExample.trim() || word,
        frequencyRank: 500,
      });
    }
    setModalOpen(false);
  };

  const startStudySession = (initialMode: 'flashcard' | 'quiz' = 'flashcard') => {
    const pool = filtered.length > 0 ? filtered : vault;
    if (pool.length === 0) {
      onNotify('Önce kelime ekle');
      return;
    }
    const prioritized = [...pool].sort((a, b) => a.retrievability - b.retrievability).slice(0, 8);
    setStudyMode(initialMode);
    setStudyQueue(prioritized);
    setStudyIdx(0);
    setFlipped(false);
    setQuizPicked(null);
    setQuizCorrectCount(0);
    setSessionDone(false);
    setStudyOpen(true);
  };

  // Triggered ONLY once when user explicitly clicks "2 dk Quiz" on Ana Sayfa
  useEffect(() => {
    if (autoStartQuiz && vault.length > 0) {
      onConsumeAutoQuiz?.();
      startStudySession('quiz');
    }
  }, [autoStartQuiz, vault.length]);

  const buildQuizChoices = (target: VaultItem): string[] => {
    const fallback = ['günlük alışkanlık', 'yeni bir başlangıç', 'hızlı bir karar', 'sakin bir an'];
    const pool = Array.from(
      new Set([
        ...vault.filter((v) => v.id !== target.id).map((v) => v.translationTr),
        ...fallback,
      ])
    ).filter((t) => t !== target.translationTr);
    const seed = target.chunkText.length + studyIdx;
    const pickedWrongs = pool.slice(0, 3);
    const all = [target.translationTr, ...pickedWrongs];
    return all.map((_, i) => all[(i + seed) % all.length]);
  };

  const handleQuizChoice = async (choice: string, card: VaultItem) => {
    if (quizPicked) return;
    setQuizPicked(choice);
    const isCorrect = choice === card.translationTr;
    if (isCorrect) setQuizCorrectCount((c) => c + 1);
    await onRecallGrade(card, isCorrect ? 'good' : 'again');
  };

  const advanceQuizCard = () => {
    if (studyIdx + 1 < studyQueue.length) {
      const next = studyIdx + 1;
      setStudyIdx(next);
      setQuizPicked(null);
      setFlipped(false);
    } else {
      setSessionDone(true);
    }
  };

  const handleGrade = async (grade: 'again' | 'hard' | 'good') => {
    const current = studyQueue[studyIdx];
    if (!current) return;

    await onRecallGrade(current, grade);

    let nextQueue = studyQueue;
    if (grade === 'again') {
      nextQueue = [...studyQueue, current];
      setStudyQueue(nextQueue);
    }

    if (studyIdx + 1 < nextQueue.length) {
      const nextIdx = studyIdx + 1;
      setStudyIdx(nextIdx);
      setFlipped(false);
    } else {
      setSessionDone(true);
    }
  };

  const maskPhraseInSentence = (sentence: string, phrase: string) => {
    if (!sentence || sentence.toLowerCase() === phrase.toLowerCase()) return null;
    const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const replaced = sentence.replace(new RegExp(escaped, 'gi'), '_____');
    return replaced !== sentence ? replaced : null;
  };

  // ==================== ACTIVE RECALL STUDY VIEW ====================
  if (studyOpen) {
    const card = studyQueue[studyIdx];
    const studyProgressPct = sessionDone
      ? 100
      : Math.round(((studyIdx + 1) / Math.max(1, studyQueue.length)) * 100);

    return (
      <div className="space-y-4">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="f-mono text-[13px]" style={{ color: theme.mute }}>
              {sessionDone
                ? studyMode === 'quiz'
                  ? `${quizCorrectCount}/${studyQueue.length}`
                  : 'TAMAMLANDI'
                : `${studyIdx + 1} / ${studyQueue.length}`}
            </div>

            {!sessionDone && (
              <div className="flex p-1 rounded-full" style={{ background: theme.surface }}>
                {(
                  [
                    ['flashcard', 'Kart'],
                    ['quiz', 'Test'],
                  ] as const
                ).map(([m, label]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setStudyMode(m);
                      setFlipped(false);
                      setQuizPicked(null);
                    }}
                    className="px-4 min-h-[34px] rounded-full text-[12.5px] font-bold border-0 cursor-pointer transition"
                    style={{
                      background: studyMode === m ? theme.card : 'transparent',
                      color: studyMode === m ? theme.ink : theme.mute,
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => setStudyOpen(false)}
              className="w-10 h-10 rounded-full flex items-center justify-center border-0 cursor-pointer"
              style={{ background: theme.surface, color: theme.ink }}
              aria-label="Çalışmayı kapat"
            >
              <X size={17} />
            </button>
          </div>

          <div className="h-1.5 w-full rounded-full overflow-hidden" style={{ background: theme.surface }}>
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{ width: `${studyProgressPct}%`, background: theme.accent }}
            />
          </div>
        </div>

        {sessionDone ? (
          <div
            className="p-7 rounded-2xl text-center space-y-3.5"
            style={{ background: theme.card, border: `1px solid ${theme.border}` }}
          >
            <div
              className="w-12 h-12 rounded-full mx-auto flex items-center justify-center"
              style={{ background: theme.accentSoft, color: theme.accent }}
            >
              <Check size={24} />
            </div>
            <h2 className="f-head text-[24px] m-0" style={{ color: theme.ink }}>
              {studyMode === 'quiz' ? `${quizCorrectCount} / ${studyQueue.length}` : 'Harika İş!'}
            </h2>
            <button
              type="button"
              onClick={() => setStudyOpen(false)}
              className="px-6 min-h-[44px] py-2.5 rounded-full text-[14px] font-bold border-0 cursor-pointer"
              style={{ background: theme.accent, color: theme.accentInk }}
            >
              Tamam
            </button>
          </div>
        ) : studyMode === 'quiz' && card ? (
          <div className="space-y-3.5">
            <div
              className="p-6 rounded-2xl text-center space-y-3"
              style={{ background: theme.card, border: `1px solid ${theme.border}` }}
            >
              <span
                className="f-mono px-2.5 py-0.5 rounded-md text-[11.5px]"
                style={{ background: theme.surface, color: theme.mute }}
              >
                {card.cefrLevel}
              </span>
              <div className="f-head text-[26px] leading-snug" style={{ color: theme.ink }}>
                {card.chunkText}
              </div>
              <button
                type="button"
                onClick={() => onPlayNatural(card.chunkText)}
                className="inline-flex items-center gap-1.5 px-4 min-h-[40px] rounded-full text-[13.5px] font-bold border-0 cursor-pointer"
                style={{ background: theme.accentSoft, color: theme.accent }}
              >
                <Volume2 size={15} /> Dinle
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2">
              {buildQuizChoices(card).map((opt) => {
                const isPicked = quizPicked === opt;
                const isRight = opt === card.translationTr;
                let bg = theme.card;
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
                    onClick={() => handleQuizChoice(opt, card)}
                    className="px-4 min-h-[48px] py-3 rounded-xl text-left text-[15px] font-semibold cursor-pointer transition"
                    style={{
                      background: bg,
                      color: fg,
                      border: `1px solid ${quizPicked && (isRight || isPicked) ? 'transparent' : theme.border}`,
                    }}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>

            {quizPicked && (
              <button
                type="button"
                onClick={advanceQuizCard}
                className="w-full min-h-[46px] py-3 rounded-xl text-[14.5px] font-bold border-0 cursor-pointer"
                style={{ background: theme.accent, color: theme.accentInk }}
              >
                {studyIdx + 1 >= studyQueue.length ? 'Bitir' : 'Sonraki'}
              </button>
            )}
          </div>
        ) : (
          card && (
            <div className="space-y-3.5">
              {/* Zero Nested Buttons + Fixed Height + Unspoiled Active Recall Front */}
              <div
                className="p-6 rounded-2xl min-h-[290px] flex flex-col items-center justify-between text-center gap-4 card-elevated"
                style={{ background: theme.card, border: `1px solid ${theme.border}` }}
              >
                <div className="w-full flex items-center justify-between">
                  <span
                    className="f-mono px-2.5 py-0.5 rounded-md text-[11.5px]"
                    style={{ background: theme.surface, color: theme.mute }}
                  >
                    {card.cefrLevel}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onPlayNatural(flipped ? card.exampleSentence || card.chunkText : card.chunkText)
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 min-h-[38px] rounded-full text-[13px] font-bold border-0 cursor-pointer transition active:scale-95"
                    style={{ background: theme.accentSoft, color: theme.accent }}
                  >
                    <Volume2 size={15} /> Dinle
                  </button>
                </div>

                <div className="flex-1 flex flex-col items-center justify-center gap-3 w-full py-2">
                  <div className="f-head text-[28px] leading-snug" style={{ color: theme.ink }}>
                    {card.chunkText}
                  </div>

                  {flipped ? (
                    <div
                      className="w-full pt-4 mt-1 space-y-2"
                      style={{ borderTop: `1px solid ${theme.border}` }}
                    >
                      <div className="text-[20px] font-bold" style={{ color: theme.accent }}>
                        {card.translationTr}
                      </div>
                      {card.exampleSentence &&
                        card.exampleSentence.toLowerCase() !== card.chunkText.toLowerCase() && (
                          <p className="text-[14.5px] m-0 leading-relaxed" style={{ color: theme.mute }}>
                            “{card.exampleSentence}”
                          </p>
                        )}
                    </div>
                  ) : (
                    <p className="text-[13px] font-medium m-0" style={{ color: theme.mute }}>
                      Türkçe anlamını aklından tahmin et
                    </p>
                  )}
                </div>

                <div className="h-1" />
              </div>

              {flipped ? (
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => handleGrade('again')}
                    className="min-h-[54px] py-2.5 rounded-xl border-0 cursor-pointer flex flex-col items-center justify-center gap-0.5 transition active:scale-95"
                    style={{ background: theme.surface, color: theme.ink }}
                  >
                    <span className="text-[14px] font-bold">Tekrar</span>
                    <span className="text-[11px] font-medium opacity-65">10 dk</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleGrade('hard')}
                    className="min-h-[54px] py-2.5 rounded-xl border-0 cursor-pointer flex flex-col items-center justify-center gap-0.5 transition active:scale-95"
                    style={{ background: theme.accentSoft, color: theme.accent }}
                  >
                    <span className="text-[14px] font-bold">Zor</span>
                    <span className="text-[11px] font-semibold opacity-80">1 gün</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleGrade('good')}
                    className="min-h-[54px] py-2.5 rounded-xl border-0 cursor-pointer flex flex-col items-center justify-center gap-0.5 transition active:scale-95"
                    style={{ background: theme.accent, color: theme.accentInk }}
                  >
                    <span className="text-[14px] font-bold">Biliyorum</span>
                    <span className="text-[11px] font-semibold opacity-85">4 gün</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setFlipped(true)}
                  className="w-full min-h-[48px] py-3 rounded-xl text-[15px] font-bold border-0 cursor-pointer transition active:scale-[0.99]"
                  style={{ background: theme.accent, color: theme.accentInk }}
                >
                  Cevabı Göster
                </button>
              )}
            </div>
          )
        )}
      </div>
    );
  }

  // ==================== COMPACT MINIMALIST KELİMELERİM VIEW ====================
  return (
    <div className="space-y-3 pt-1">
      {/* Unified Mobile-Safe Action + Search Toolbar (Zero Overflow on 360px+) */}
      <div className="flex items-center gap-2 min-w-0">
        <div className="relative flex-1 min-w-0">
          <Search
            size={15}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            style={{ color: theme.mute }}
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Kelime veya anlam ara..."
            className="w-full h-11 pl-10 pr-9 rounded-full text-[15px] font-medium outline-none"
            style={{
              background: theme.card,
              color: theme.ink,
              border: `1px solid ${theme.border}`,
            }}
          />
          {search && (
            <button
              type="button"
              aria-label="Aramayı temizle"
              onClick={() => setSearch('')}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full flex items-center justify-center border-0 cursor-pointer"
              style={{ background: theme.surface, color: theme.ink }}
            >
              <X size={13} />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            aria-label="Yeni kelime ekle"
            onClick={openAddModal}
            className="w-11 h-11 sm:w-auto sm:px-3.5 rounded-full inline-flex items-center justify-center gap-1 text-[13px] font-bold border-0 cursor-pointer transition active:scale-95"
            style={{ background: theme.card, color: theme.ink, border: `1px solid ${theme.border}` }}
          >
            <Plus size={16} />
            <span className="hidden sm:inline">Ekle</span>
          </button>

          <button
            type="button"
            onClick={() => startStudySession('flashcard')}
            className="inline-flex items-center gap-1.5 px-4 h-11 rounded-full text-[13.5px] font-bold border-0 cursor-pointer transition active:scale-95"
            style={{ background: theme.accent, color: theme.accentInk }}
          >
            <BookOpenCheck size={15} />
            <span>Çalış</span>
          </button>

          <div className="relative">
            <button
              type="button"
              aria-label="Diğer seçenekler"
              onClick={() => setMenuOpen((o) => !o)}
              className="w-11 h-11 rounded-full flex items-center justify-center border-0 cursor-pointer transition active:scale-95"
              style={{ background: theme.card, color: theme.ink, border: `1px solid ${theme.border}` }}
            >
              <MoreHorizontal size={17} />
            </button>
            {menuOpen && (
              <div
                className="absolute right-0 mt-1.5 w-40 p-1 rounded-2xl shadow-xl z-30 space-y-0.5"
                style={{ background: theme.card, border: `1px solid ${theme.border}` }}
              >
                <button
                  type="button"
                  onClick={() => {
                    downloadFile('sarmal-kelimelerim.csv', exportVaultToCsv(filtered), 'text/csv;charset=utf-8');
                    setMenuOpen(false);
                    onNotify('CSV indirildi');
                  }}
                  className="w-full text-left px-3 py-1.5 rounded-xl text-[13px] font-bold border-0 cursor-pointer bg-transparent"
                  style={{ color: theme.ink }}
                >
                  CSV indir
                </button>
                <button
                  type="button"
                  onClick={() => {
                    downloadFile(
                      'sarmal-anki.tsv',
                      exportVaultToAnkiTsv(filtered),
                      'text/tab-separated-values;charset=utf-8'
                    );
                    setMenuOpen(false);
                    onNotify('Anki indirildi');
                  }}
                  className="w-full text-left px-3 py-1.5 rounded-xl text-[13px] font-bold border-0 cursor-pointer bg-transparent"
                  style={{ color: theme.ink }}
                >
                  Anki’ye aktar
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Single-Line Scrollable Filter Strip + Mastery Legend */}
      <div className="space-y-2">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pr-6 fade-edge-r">
          {FILTERS.map((f) => {
            const active = filter === f.k;
            return (
              <button
                key={f.k}
                type="button"
                onClick={() => setFilter(f.k)}
                className="px-3.5 min-h-[36px] rounded-full text-[12.5px] font-bold border-0 cursor-pointer transition shrink-0"
                style={{
                  background: active ? theme.accent : theme.card,
                  color: active ? theme.accentInk : theme.ink,
                  border: active ? '1px solid transparent' : `1px solid ${theme.border}`,
                }}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        {vault.length > 0 && (
          <div className="flex items-center justify-between px-1 text-[11px] font-semibold" style={{ color: theme.mute }}>
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                Öğrenildi
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full" style={{ background: theme.accent }} />
                Tekrar
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-amber-500" />
                Yeni
              </span>
            </div>
            <span>Silmek için kaydır</span>
          </div>
        )}
      </div>

      {/* Unified Compact Swipeable Word List */}
      {visibleWords.length === 0 ? (
        <div
          className="p-7 rounded-2xl text-center space-y-3"
          style={{ background: theme.card, color: theme.mute, border: `1px solid ${theme.border}` }}
        >
          <div className="text-[14.5px] font-bold" style={{ color: theme.ink }}>
            {vault.length === 0 ? 'Kelime listen henüz boş' : 'Eşleşen kelime yok'}
          </div>
          <p className="text-[12.5px] m-0 leading-relaxed" style={{ color: theme.mute }}>
            {vault.length === 0
              ? 'Hikâyelerde veya PDF okuyucuda dokunduğun kelimeler burada toplanır.'
              : 'Arama filtresini temizleyebilir veya yeni kelime ekleyebilirsin.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {(search || filter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setFilter('all');
                }}
                className="inline-flex items-center gap-1.5 px-4 min-h-[42px] rounded-full text-[13px] font-bold border-0 cursor-pointer"
                style={{ background: theme.surface, color: theme.ink }}
              >
                <X size={14} /> Aramayı Temizle
              </button>
            )}
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center gap-1.5 px-4 min-h-[42px] rounded-full text-[13px] font-bold border-0 cursor-pointer"
              style={{ background: theme.accent, color: theme.accentInk }}
            >
              <Plus size={14} /> Kelime Ekle
            </button>
            {vault.length === 0 && onRestoreSamples && (
              <button
                type="button"
                onClick={onRestoreSamples}
                className="inline-flex items-center gap-1.5 px-4 min-h-[42px] rounded-full text-[13px] font-bold border-0 cursor-pointer"
                style={{ background: theme.surface, color: theme.ink }}
              >
                <Sparkles size={13} /> Örnekleri Yükle
              </button>
            )}
          </div>
        </div>
      ) : (
        <div
          className="rounded-2xl overflow-hidden"
          style={{ background: theme.card, border: `1px solid ${theme.border}` }}
        >
          {visibleWords.map((item, idx) => (
            <SwipeableWordRow
              key={item.id}
              item={item}
              theme={theme}
              isLast={idx === visibleWords.length - 1}
              onPlay={() => onPlayNatural(item.chunkText)}
              onEdit={() => openEditModal(item)}
              onSwipeDelete={handleSwipeDelete}
            />
          ))}
        </div>
      )}

      {/* Compact Pagination when > 10 words */}
      {totalPages > 1 && (
        <div className="pt-1 flex items-center justify-center gap-2">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="w-8 h-8 rounded-full flex items-center justify-center border-0 cursor-pointer disabled:opacity-35"
            style={{ background: theme.surface, color: theme.ink }}
            aria-label="Önceki sayfa"
          >
            <ChevronLeft size={15} />
          </button>
          <span className="f-mono text-[12px]" style={{ color: theme.mute }}>
            {safePage} / {totalPages}
          </span>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="w-8 h-8 rounded-full flex items-center justify-center border-0 cursor-pointer disabled:opacity-35"
            style={{ background: theme.surface, color: theme.ink }}
            aria-label="Sonraki sayfa"
          >
            <ChevronRight size={15} />
          </button>
        </div>
      )}

      {/* Instant Floating Undo Bar after Swipe-to-Delete (Always Strictly Above Floating Dock!) */}
      {undoItem && (
        <div
          data-testid="undo-snackbar"
          className="fixed left-1/2 -translate-x-1/2 z-50 px-3.5 py-2 rounded-full shadow-2xl flex items-center gap-2.5 text-[13px] font-bold max-w-[calc(100%-24px)]"
          style={{
            background: theme.ink,
            color: theme.bg,
            bottom: 'calc(max(10px, var(--safe-bottom, 0px)) + 68px)',
          }}
        >
          <span className="max-w-[185px] truncate">“{undoItem.chunkText}” silindi</span>
          <button
            type="button"
            onClick={handleUndoDelete}
            className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[12.5px] font-bold border-0 cursor-pointer whitespace-nowrap shrink-0"
            style={{ background: theme.accent, color: theme.accentInk }}
          >
            <RotateCcw size={12} /> Geri Al
          </button>
        </div>
      )}

      {/* Tactile iOS Bottom Sheet Add / Edit */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
          onClick={() => setModalOpen(false)}
        >
          <form
            onSubmit={handleSaveForm}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md rounded-t-[28px] sm:rounded-[28px] p-5 pb-7 sm:pb-5 space-y-3.5 shadow-2xl sheet-rise"
            style={{ background: theme.card, color: theme.ink }}
          >
            <div className="w-9 h-1 rounded-full mx-auto sm:hidden opacity-20" style={{ background: theme.ink }} />
            <div className="flex items-center justify-between">
              <h2 className="f-head text-[20px] m-0">
                {editingItem ? 'Kelimeyi Düzenle' : 'Yeni Kelime'}
              </h2>
              <button
                type="button"
                aria-label="Kapat"
                onClick={() => setModalOpen(false)}
                className="w-10 h-10 rounded-full flex items-center justify-center border-0 cursor-pointer"
                style={{ background: theme.surface, color: theme.ink }}
              >
                <X size={16} />
              </button>
            </div>

            <div className="space-y-1">
              <label className="text-[12px] font-bold block" style={{ color: theme.mute }}>
                Kelime veya Kalıp
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={formWord}
                  onChange={(e) => setFormWord(e.target.value)}
                  placeholder="Örn: get the hang of it"
                  className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl text-[15px] font-semibold outline-none"
                  style={{ background: theme.surface, color: theme.ink, border: `1px solid ${theme.border}` }}
                  required
                />
                <button
                  type="button"
                  disabled={translating}
                  onClick={handleAutoTranslate}
                  className="px-3.5 min-h-[44px] rounded-xl text-[13px] font-bold border-0 cursor-pointer inline-flex items-center gap-1.5 shrink-0"
                  style={{ background: theme.accentSoft, color: theme.accent }}
                >
                  <Sparkles size={14} /> {translating ? '...' : 'Çevir'}
                </button>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[12px] font-bold block" style={{ color: theme.mute }}>
                Türkçe Anlamı
              </label>
              <input
                type="text"
                value={formTr}
                onChange={(e) => setFormTr(e.target.value)}
                placeholder="Örn: elini alıştırmak, kavramak"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl text-[15px] font-medium outline-none"
                style={{ background: theme.surface, color: theme.ink, border: `1px solid ${theme.border}` }}
                required
              />
            </div>

            <div className="space-y-1">
              <label className="text-[12px] font-bold block" style={{ color: theme.mute }}>
                Örnek Cümle (opsiyonel)
              </label>
              <input
                type="text"
                value={formExample}
                onChange={(e) => setFormExample(e.target.value)}
                placeholder="Bağlam içinde kullanım..."
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl text-[15px] font-medium outline-none"
                style={{ background: theme.surface, color: theme.ink, border: `1px solid ${theme.border}` }}
              />
            </div>

            <div className="space-y-1">
              <span className="text-[12px] font-bold block" style={{ color: theme.mute }}>
                Seviye
              </span>
              <div className="grid grid-cols-4 gap-1.5">
                {LEVELS.map((lv) => (
                  <button
                    key={lv}
                    type="button"
                    onClick={() => setFormLevel(lv)}
                    className="f-mono min-h-[40px] py-1.5 rounded-xl text-[13px] border-0 cursor-pointer transition"
                    style={{
                      background: formLevel === lv ? theme.accent : theme.surface,
                      color: formLevel === lv ? theme.accentInk : theme.ink,
                    }}
                  >
                    {lv}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-1.5 flex items-center justify-between gap-2">
              {editingItem ? (
                <>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        await onToggleStar(editingItem);
                        setEditingItem((prev) =>
                          prev ? { ...prev, pinnedForStory: !prev.pinnedForStory } : null
                        );
                      }}
                      className="px-3.5 min-h-[44px] rounded-xl text-[13px] font-bold border-0 cursor-pointer inline-flex items-center gap-1.5"
                      style={{
                        background: editingItem.pinnedForStory ? theme.accentSoft : theme.surface,
                        color: editingItem.pinnedForStory ? theme.accent : theme.ink,
                      }}
                    >
                      <Star size={14} fill={editingItem.pinnedForStory ? 'currentColor' : 'none'} />
                      Favori
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await onDeleteWord(editingItem.id);
                        setModalOpen(false);
                      }}
                      className="px-3.5 min-h-[44px] rounded-xl text-[13px] font-bold border-0 cursor-pointer inline-flex items-center gap-1.5"
                      style={{ background: theme.surface, color: '#DC2626' }}
                    >
                      <Trash2 size={14} /> Sil
                    </button>
                  </div>
                  <button
                    type="submit"
                    className="px-6 min-h-[44px] rounded-full text-[14px] font-bold border-0 cursor-pointer"
                    style={{ background: theme.accent, color: theme.accentInk }}
                  >
                    Kaydet
                  </button>
                </>
              ) : (
                <button
                  type="submit"
                  className="w-full min-h-[46px] rounded-full text-[15px] font-bold border-0 cursor-pointer"
                  style={{ background: theme.accent, color: theme.accentInk }}
                >
                  Kelimeyi Kaydet
                </button>
              )}
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
