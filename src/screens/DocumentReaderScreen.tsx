import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  BookmarkPlus,
  Check,
  FilePlus2,
  FileText,
  Loader2,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import type { LangCode, LexicalChunk, ThemeTokens, VaultItem } from '../../shared/types.js';
import { cleanExtractedDocumentText, extractTextFromUploadedFile } from '../utils/pdfExtractor.js';
import {
  analyzeSentenceForReader,
  detectPhrasesInSentence,
  SAMPLE_READER_DOCUMENTS,
  splitParagraphIntoSentences,
  summarizeDocumentTr,
  type DetectedPhrase,
  type SentenceInsight,
  type UserDocument,
} from '../utils/smartPhraseAnalyzer.js';
import { translateTextSmart } from '../native/liravoNative.js';
import { isUntranslatedEcho } from '../../shared/translationUtils.js';

interface DocumentReaderScreenProps {
  theme: ThemeTokens;
  lang: LangCode;
  vault: VaultItem[];
  documents: UserDocument[];
  initialDocId?: string | null;
  onAddDocument: (doc: UserDocument) => void;
  onDeleteDocument: (docId: string) => void;
  onSavePhrase: (chunk: LexicalChunk) => Promise<void>;
  onPlayNatural: (text: string, langCode?: string) => void;
  onBack: () => void;
  onNotify: (msg: string) => void;
}

type SheetTab = 'translate' | 'explain' | 'summary';

/**
 * Book-First AI PDF & Article Reader Studio:
 * Modeled directly after Screenshot 6 (The Great Gatsby.pdf) + LingQ 7.0 + Readlang + Speechify:
 * - Upload real .pdf / .txt files 100% on-device (pdfjs-dist Smart Skip) or paste any article
 * - Auto-detects idioms, phrasal verbs & collocations with subtle dotted underlines
 * - Tap ANY sentence -> violet highlight + floating AI badge + 3-tab bottom sheet:
 *     [ Çeviri | Ne Anlatıyor? | Özet ] + [ Kelime Kaydet ] [ Bölümü Özetle ]
 */
export const DocumentReaderScreen: React.FC<DocumentReaderScreenProps> = ({
  theme,
  lang,
  vault,
  documents,
  initialDocId,
  onAddDocument,
  onDeleteDocument,
  onSavePhrase,
  onPlayNatural,
  onBack,
  onNotify,
}) => {
  const allDocs = useMemo(() => {
    const custom = documents.filter((d) => !d.isSample);
    return [...custom, ...SAMPLE_READER_DOCUMENTS];
  }, [documents]);

  const [activeDocId, setActiveDocId] = useState<string>(initialDocId || allDocs[0]?.id || 'doc-sample-gatsby');
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importTitle, setImportTitle] = useState('');
  const [importBody, setImportBody] = useState('');
  const [extractingPdf, setExtractingPdf] = useState(false);

  // Selected sentence + AI insight sheet state
  const [selectedSentence, setSelectedSentence] = useState<string | null>(null);
  const [sheetTab, setSheetTab] = useState<SheetTab>('explain');
  const [insight, setInsight] = useState<SentenceInsight | null>(null);
  const [loadingInsight, setLoadingInsight] = useState(false);
  const [insightError, setInsightError] = useState(false);
  const [docSummary, setDocSummary] = useState<string>('');
  const [loadingSummary, setLoadingSummary] = useState(false);
  const [tappedWord, setTappedWord] = useState<{ word: string; tr: string; hasTranslation: boolean } | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (importOpen && !extractingPdf) setImportOpen(false);
      else if (libraryOpen) setLibraryOpen(false);
      else if (selectedSentence) setSelectedSentence(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [importOpen, extractingPdf, libraryOpen, selectedSentence]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeDoc = useMemo(
    () => allDocs.find((d) => d.id === activeDocId) ?? allDocs[0],
    [allDocs, activeDocId]
  );

  // Pre-select the iconic sentence on The Great Gatsby sample so users see the AI magic immediately if they tap ✨
  useEffect(() => {
    setSelectedSentence(null);
    setInsight(null);
    setDocSummary(activeDoc?.summaryTr || '');
    setTappedWord(null);
  }, [activeDoc?.id]);

  // Extract all phrases across the whole document for the Özet tab
  const documentPhrases = useMemo(() => {
    if (!activeDoc) return [] as DetectedPhrase[];
    const map = new Map<string, DetectedPhrase>();
    for (const para of activeDoc.paragraphs) {
      for (const s of splitParagraphIntoSentences(para)) {
        for (const p of detectPhrasesInSentence(s)) {
          if (!map.has(p.phrase)) map.set(p.phrase, p);
        }
      }
    }
    return Array.from(map.values()).slice(0, 8);
  }, [activeDoc]);

  // Readability coverage badge (LingQ-style familiar word match %)
  const savedSet = useMemo(
    () => new Set(vault.map((v) => v.chunkText.toLowerCase())),
    [vault]
  );

  const handleSelectSentence = async (sentence: string, defaultTab: SheetTab = 'explain') => {
    setImportOpen(false);
    setLibraryOpen(false);
    setSelectedSentence(sentence);
    setSheetTab(defaultTab);
    setTappedWord(null);
    setInsightError(false);
    setLoadingInsight(true);
    try {
      const res = await analyzeSentenceForReader(sentence, activeDoc?.lang || lang);
      setInsight(res);
    } catch {
      setInsightError(true);
    } finally {
      setLoadingInsight(false);
    }
  };

  const handleOpenSummary = async () => {
    if (!activeDoc) return;
    if (!selectedSentence) {
      const firstSent = splitParagraphIntoSentences(activeDoc.paragraphs[0] || '')[0] || '';
      if (firstSent) {
        setSelectedSentence(firstSent);
        analyzeSentenceForReader(firstSent, activeDoc.lang).then(setInsight).catch(() => undefined);
      }
    }
    setSheetTab('summary');
    if (!docSummary) {
      setLoadingSummary(true);
      try {
        const sum = await summarizeDocumentTr(activeDoc);
        setDocSummary(sum);
      } finally {
        setLoadingSummary(false);
      }
    }
  };

  const handleTapWordChip = async (word: string) => {
    const docLang = activeDoc?.lang || lang;
    onPlayNatural(word, docLang);
    const rawTr = await translateTextSmart(word, docLang, 'tr');
    const valid = Boolean(rawTr) && !isUntranslatedEcho(word, rawTr, docLang, 'tr');
    setTappedWord({ word, tr: valid ? rawTr : 'Çeviri alınamadı', hasTranslation: valid });
  };

  const handleSaveBestItem = async (overridePhrase?: string, overrideTr?: string) => {
    const docLang = activeDoc?.lang || lang;
    const phrase =
      overridePhrase ||
      tappedWord?.word ||
      insight?.phrases[0]?.phrase ||
      insight?.words[0] ||
      '';
    const candidateTr =
      overrideTr ||
      (tappedWord?.hasTranslation ? tappedWord.tr : '') ||
      insight?.phrases[0]?.meaningTr ||
      (phrase ? await translateTextSmart(phrase, docLang, 'tr') : '');

    if (!phrase) {
      onNotify('Kaydetmek için bir cümle seç');
      return;
    }
    if (!candidateTr || candidateTr === 'Çeviri alınamadı' || isUntranslatedEcho(phrase, candidateTr, docLang, 'tr')) {
      onNotify('Çeviri alınamadı');
      return;
    }

    await onSavePhrase({
      id: `docword-${Date.now()}`,
      lang: docLang,
      cefrLevel: 'B1',
      chunkText: phrase,
      ipa: '',
      translationTr: candidateTr,
      patternNoteTr: activeDoc?.title || 'Okuyucu',
      sceneId: activeDoc?.id || 'reader',
      sceneTitle: activeDoc?.title || 'Okuyucu',
      sceneImage: '',
      exampleSentence: selectedSentence || phrase,
      frequencyRank: 350,
    });
    setSavedNotice(phrase);
    window.setTimeout(() => setSavedNotice(null), 1800);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setExtractingPdf(true);
    try {
      const extracted = await extractTextFromUploadedFile(file);
      if (!extracted.text || extracted.text.length < 20) {
        onNotify('Dosyadan metin çıkarılamadı');
        return;
      }
      const paragraphs = extracted.text
        .split(/\n{2,}/)
        .map((p) => p.trim())
        .filter((p) => p.length >= 12);
      const newDoc: UserDocument = {
        id: `doc-${Date.now()}`,
        title: extracted.title,
        author: extracted.pageCount > 1 ? `PDF · ${extracted.pageCount} sayfa` : 'Yüklenen Belge',
        lang,
        createdAt: 'Az önce',
        paragraphs: paragraphs.length > 0 ? paragraphs : [extracted.text],
      };
      onAddDocument(newDoc);
      setActiveDocId(newDoc.id);
      setImportOpen(false);
      setLibraryOpen(false);
      onNotify(`Yüklendi: ${newDoc.title}`);
    } catch {
      onNotify('PDF okunurken hata oluştu');
    } finally {
      setExtractingPdf(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handlePasteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = cleanExtractedDocumentText(importBody);
    if (cleaned.length < 15) {
      onNotify('Biraz daha uzun metin yapıştır');
      return;
    }
    const paragraphs = cleaned
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter((p) => p.length >= 10);
    const title =
      importTitle.trim() ||
      (paragraphs[0]?.slice(0, 42).replace(/[.!?]+$/, '') || 'Makalem');
    const newDoc: UserDocument = {
      id: `doc-${Date.now()}`,
      title,
      author: 'Kendi Makalen',
      lang,
      createdAt: 'Az önce',
      paragraphs: paragraphs.length > 0 ? paragraphs : [cleaned],
    };
    onAddDocument(newDoc);
    setActiveDocId(newDoc.id);
    setImportTitle('');
    setImportBody('');
    setImportOpen(false);
    setLibraryOpen(false);
    onNotify('Makale hazır');
  };

  // Cohesive Liravo brand accent (matches Paper terracotta & Night mint — ZERO off-brand purple clash!)
  const brandAccent = theme.accent;
  const brandAccentSoft = theme.accentSoft;
  const brandAccentInk = theme.accentInk;
  const bookCanvasBg = theme.dark ? '#0B0E15' : '#FAF6EE';

  const openImportExclusive = () => {
    setSelectedSentence(null);
    setLibraryOpen(false);
    setImportOpen(true);
  };

  return (
    <div className="h-full flex flex-col overflow-hidden" style={{ background: bookCanvasBg }}>
      {/* Clean Book Reader Top Bar (Single Upload CTA, Apple HIG 44pt Targets) */}
      <div
        className="shrink-0 px-3.5 pb-2.5 flex items-center justify-between gap-2"
        style={{
          paddingTop: 'calc(var(--safe-top, 0px) + 10px)',
          borderBottom: `1px solid ${theme.border}`,
          background: bookCanvasBg,
        }}
      >
        <button
          type="button"
          aria-label="Geri"
          onClick={onBack}
          className="w-11 h-11 rounded-full flex items-center justify-center border-0 cursor-pointer shrink-0 transition active:scale-95"
          style={{ background: theme.surface, color: theme.ink }}
        >
          <ArrowLeft size={18} />
        </button>

        <button
          type="button"
          onClick={() => {
            setSelectedSentence(null);
            setImportOpen(false);
            setLibraryOpen(true);
          }}
          className="flex-1 min-w-0 min-h-[44px] flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-xl border-0 bg-transparent cursor-pointer"
          style={{ color: theme.ink }}
        >
          <span className="f-head text-[15.5px] truncate">{activeDoc?.title || 'Okuyucu'}</span>
          <BookOpen size={14} className="shrink-0 opacity-60" />
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            aria-label="PDF veya Makale Ekle"
            onClick={openImportExclusive}
            className="w-11 h-11 rounded-xl flex items-center justify-center border-0 cursor-pointer transition active:scale-95"
            style={{ background: theme.surface, color: theme.ink }}
          >
            <FilePlus2 size={17} />
          </button>

          <button
            type="button"
            aria-label="AI Özet ve Analiz"
            onClick={handleOpenSummary}
            className="w-11 h-11 rounded-xl flex items-center justify-center border-0 cursor-pointer shadow-sm transition active:scale-95"
            style={{ background: brandAccent, color: brandAccentInk }}
          >
            <Sparkles size={17} />
          </button>
        </div>
      </div>

      {/* Calm Book Reading Canvas (Tap Any Sentence for AI Breakdown!) */}
      <div
        className="flex-1 min-h-0 app-scroll no-scrollbar px-5 sm:px-8 py-5"
        style={{
          paddingBottom: selectedSentence ? '365px' : 'calc(var(--safe-bottom, 0px) + 96px)',
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget) setSelectedSentence(null);
        }}
      >
        <div className="max-w-xl mx-auto space-y-5">
          {/* Compact Book Meta (No Duplicate Upload Button!) */}
          <div className="flex items-center justify-between gap-2 pb-2.5" style={{ borderBottom: `1px solid ${theme.border}` }}>
            <div className="min-w-0">
              <div className="text-[12.5px] font-bold truncate" style={{ color: theme.ink }}>
                {activeDoc?.author || 'Belge'}
              </div>
              <div className="text-[12px] font-medium mt-0.5" style={{ color: theme.mute }}>
                Çeviri ve açıklama için herhangi bir cümleye dokun
              </div>
            </div>
          </div>

          {/* Interactive Book Paragraphs (Zero Shorthand CSS Conflicts, Uniform Clean Highlight!) */}
          {(activeDoc?.paragraphs || []).map((para, pIdx) => {
            const sentences = splitParagraphIntoSentences(para);
            return (
              <p
                key={pIdx}
                className="f-book text-[19px] sm:text-[20.5px] leading-[1.78] m-0"
                style={{ color: theme.ink }}
              >
                {sentences.map((sent, sIdx) => {
                  const isSelected = selectedSentence === sent;

                  return (
                    <span key={sIdx} className="relative inline">
                      {isSelected && (
                        <span
                          className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[10px] font-extrabold mr-1 align-middle select-none"
                          style={{
                            fontFamily: 'Plus Jakarta Sans, sans-serif',
                            background: brandAccent,
                            color: brandAccentInk,
                          }}
                        >
                          <Sparkles size={9} /> AI
                        </span>
                      )}
                      <span
                        role="button"
                        tabIndex={0}
                        onClick={() => handleSelectSentence(sent, 'explain')}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') handleSelectSentence(sent, 'explain');
                        }}
                        className="cursor-pointer rounded-md px-0.5 transition-colors duration-150"
                        style={{
                          background: isSelected ? brandAccentSoft : 'transparent',
                          textDecorationLine: isSelected ? 'underline' : 'none',
                          textDecorationStyle: 'solid',
                          textDecorationColor: brandAccent,
                          textUnderlineOffset: '5px',
                        }}
                      >
                        {sent}
                      </span>{' '}
                    </span>
                  );
                })}
              </p>
            );
          })}
        </div>
      </div>

      {/* 3-Tab AI Explanation Bottom Sheet (`Çeviri | Ne Anlatıyor? | Özet`) */}
      {selectedSentence && (
        <div
          className="fixed inset-x-0 bottom-0 z-50 flex justify-center pointer-events-none"
          style={{ paddingBottom: '0px' }}
        >
          <div
            className="pointer-events-auto w-full max-w-2xl rounded-t-[28px] shadow-2xl sheet-rise flex flex-col max-h-[58dvh]"
            style={{
              background: theme.card,
              color: theme.ink,
              borderTop: `1px solid ${theme.border}`,
              paddingBottom: 'calc(var(--safe-bottom, 0px) + 14px)',
            }}
          >
            {/* Drag Handle + Close */}
            <div className="pt-2.5 px-4 flex items-center justify-between">
              <div className="w-10" />
              <div className="w-10 h-1 rounded-full opacity-20" style={{ background: theme.ink }} />
              <button
                type="button"
                aria-label="Kapat"
                onClick={() => setSelectedSentence(null)}
                className="w-10 h-10 rounded-full flex items-center justify-center border-0 cursor-pointer"
                style={{ background: theme.surface, color: theme.ink }}
              >
                <X size={16} />
              </button>
            </div>

            {/* 3 Tabs: Çeviri | Ne Anlatıyor? | Özet */}
            <div
              className="grid grid-cols-3 px-4 pt-1 shrink-0"
              style={{ borderBottom: `1px solid ${theme.border}` }}
            >
              {(
                [
                  { id: 'translate', label: 'Çeviri' },
                  { id: 'explain', label: 'Ne Anlatıyor?' },
                  { id: 'summary', label: 'Özet' },
                ] as const
              ).map((tab) => {
                const active = sheetTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      if (tab.id === 'summary') {
                        handleOpenSummary();
                      } else {
                        setSheetTab(tab.id);
                      }
                    }}
                    className="min-h-[42px] py-2 text-[14px] font-bold bg-transparent border-0 cursor-pointer relative transition"
                    style={{ color: active ? brandAccent : theme.mute }}
                  >
                    {tab.label}
                    {active && (
                      <span
                        className="absolute inset-x-4 bottom-0 h-[2.5px] rounded-full"
                        style={{ background: brandAccent }}
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Sheet Scrollable Content */}
            <div className="flex-1 min-h-0 app-scroll px-5 py-3.5 space-y-3.5">
              {insightError && (
                <div
                  className="p-3 rounded-2xl flex items-center justify-between gap-2 text-[13px] font-semibold"
                  style={{ background: theme.surface, color: theme.ink }}
                >
                  <span>Çeviri şu an alınamadı.</span>
                  <button
                    type="button"
                    onClick={() => handleSelectSentence(selectedSentence, sheetTab)}
                    className="px-3 py-1.5 rounded-full text-[12px] font-bold border-0 cursor-pointer"
                    style={{ background: brandAccent, color: brandAccentInk }}
                  >
                    Tekrar Dene
                  </button>
                </div>
              )}

              {sheetTab === 'explain' && (
                <>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span
                        className="inline-block px-2.5 py-0.5 rounded-lg text-[11.5px] font-bold"
                        style={{ background: brandAccentSoft, color: brandAccent }}
                      >
                        Anlık Çeviri
                      </span>
                      <button
                        type="button"
                        onClick={() => onPlayNatural(selectedSentence, activeDoc?.lang || lang)}
                        className="inline-flex items-center gap-1.5 px-3 min-h-[36px] rounded-full text-[12.5px] font-bold border-0 cursor-pointer"
                        style={{ background: theme.surface, color: theme.ink }}
                      >
                        <Volume2 size={14} />
                        <span>Dinle</span>
                      </button>
                    </div>
                    <p className="text-[15.5px] font-semibold leading-relaxed m-0" style={{ color: theme.ink }}>
                      {loadingInsight ? (
                        <span className="inline-flex items-center gap-2 opacity-75">
                          <Loader2 size={14} className="animate-spin" /> Çevriliyor…
                        </span>
                      ) : (
                        insight?.translationTr || 'Çeviri hazırlanamadı.'
                      )}
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <span
                      className="inline-block px-2.5 py-0.5 rounded-lg text-[11.5px] font-bold"
                      style={{ background: theme.surface, color: theme.mute }}
                    >
                      AI Açıklaması
                    </span>
                    <p className="text-[14.5px] font-medium leading-relaxed m-0" style={{ color: theme.mute }}>
                      {loadingInsight ? 'Analiz ediliyor…' : insight?.explanationTr}
                    </p>
                  </div>
                </>
              )}

              {sheetTab === 'translate' && (
                <>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span
                        className="inline-block px-2.5 py-0.5 rounded-lg text-[11.5px] font-bold"
                        style={{ background: brandAccentSoft, color: brandAccent }}
                      >
                        Tam Çeviri
                      </span>
                      <button
                        type="button"
                        onClick={() => onPlayNatural(selectedSentence, activeDoc?.lang || lang)}
                        className="inline-flex items-center gap-1.5 px-3 min-h-[36px] rounded-full text-[12.5px] font-bold border-0 cursor-pointer"
                        style={{ background: theme.surface, color: theme.ink }}
                      >
                        <Volume2 size={14} />
                        <span>Cümleyi Dinle</span>
                      </button>
                    </div>
                    <p className="text-[15.5px] font-semibold leading-relaxed m-0" style={{ color: theme.ink }}>
                      {loadingInsight ? 'Çevriliyor…' : insight?.translationTr}
                    </p>
                  </div>

                  {/* Auto-Detected Idioms & Fixed Phrases */}
                  {insight && insight.phrases.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-[12px] font-bold" style={{ color: theme.mute }}>
                        Kalıplaşmış İfadeler
                      </div>
                      <div className="space-y-1.5">
                        {insight.phrases.map((ph) => (
                          <div
                            key={ph.phrase}
                            className="p-2.5 rounded-2xl flex items-center justify-between gap-2"
                            style={{ background: theme.surface }}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-[14px] font-bold truncate" style={{ color: theme.ink }}>
                                  {ph.phrase}
                                </span>
                                <span
                                  className="text-[10.5px] font-bold px-1.5 py-0.5 rounded-md shrink-0"
                                  style={{ background: brandAccentSoft, color: brandAccent }}
                                >
                                  {ph.kind}
                                </span>
                              </div>
                              <div className="text-[13px] font-medium mt-0.5" style={{ color: theme.mute }}>
                                {ph.meaningTr}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleSaveBestItem(ph.phrase, ph.meaningTr)}
                              className="px-3 min-h-[34px] rounded-full text-[12px] font-bold border-0 cursor-pointer shrink-0"
                              style={{ background: brandAccent, color: brandAccentInk }}
                            >
                              Kaydet
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Interactive Tappable Words */}
                  {insight && insight.words.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[12px] font-bold" style={{ color: theme.mute }}>
                        Kelimeye Dokun
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {insight.words.map((w) => {
                          const isSaved = savedSet.has(w.toLowerCase());
                          const isPicked = tappedWord?.word === w;
                          return (
                            <button
                              key={w}
                              type="button"
                              onClick={() => handleTapWordChip(w)}
                              className="px-3 min-h-[34px] rounded-full text-[13px] font-bold border-0 cursor-pointer transition"
                              style={{
                                background: isPicked ? brandAccent : theme.surface,
                                color: isPicked ? brandAccentInk : theme.ink,
                                borderBottom: isSaved ? `2px solid ${theme.accent}` : 'none',
                              }}
                            >
                              {w}
                            </button>
                          );
                        })}
                      </div>
                      {tappedWord && (
                        <div
                          className="mt-1.5 px-3 py-2.5 rounded-xl flex items-center justify-between text-[13.5px] font-semibold"
                          style={{ background: brandAccentSoft, color: theme.ink }}
                        >
                          <span>
                            <strong>{tappedWord.word}</strong> → {tappedWord.tr}
                          </span>
                          {tappedWord.hasTranslation && (
                            <button
                              type="button"
                              onClick={() => handleSaveBestItem(tappedWord.word, tappedWord.tr)}
                              className="px-2.5 py-1 text-[12.5px] font-bold bg-transparent border-0 cursor-pointer"
                              style={{ color: brandAccent }}
                            >
                              + Kaydet
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}

              {sheetTab === 'summary' && (
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <span
                      className="inline-block px-2.5 py-0.5 rounded-lg text-[11.5px] font-bold"
                      style={{ background: brandAccentSoft, color: brandAccent }}
                    >
                      Bölüm Özeti
                    </span>
                    <p className="text-[14.5px] font-medium leading-relaxed m-0" style={{ color: theme.ink }}>
                      {loadingSummary ? 'Bölüm özetleniyor…' : docSummary || 'Özet hazırlanıyor…'}
                    </p>
                  </div>

                  {documentPhrases.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[12px] font-bold" style={{ color: theme.mute }}>
                        Bölümdeki Önemli Kalıplar ({documentPhrases.length})
                      </div>
                      <div className="space-y-1.5">
                        {documentPhrases.map((dp) => (
                          <div
                            key={dp.phrase}
                            className="px-3 py-2 rounded-xl flex items-center justify-between gap-2"
                            style={{ background: theme.surface }}
                          >
                            <div className="min-w-0">
                              <div className="text-[13.5px] font-bold truncate">{dp.phrase}</div>
                              <div className="text-[12px] truncate" style={{ color: theme.mute }}>
                                {dp.meaningTr}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleSaveBestItem(dp.phrase, dp.meaningTr)}
                              className="px-3 min-h-[34px] rounded-full text-[12px] font-bold border-0 cursor-pointer shrink-0"
                              style={{ background: theme.card, color: brandAccent }}
                            >
                              + Ekle
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Bottom Twin Action Buttons */}
            <div className="shrink-0 px-5 pt-2.5 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => handleSaveBestItem()}
                className="min-h-[44px] py-3 rounded-full text-[14px] font-bold border-0 cursor-pointer inline-flex items-center justify-center gap-1.5 transition active:scale-[0.98]"
                style={{ background: theme.surface, color: theme.ink }}
              >
                {savedNotice ? <Check size={15} /> : <BookmarkPlus size={15} />}
                <span>{savedNotice ? 'Kaydedildi' : 'Kelime Kaydet'}</span>
              </button>

              <button
                type="button"
                onClick={handleOpenSummary}
                className="min-h-[44px] py-3 rounded-full text-[14px] font-bold border-0 cursor-pointer inline-flex items-center justify-center gap-1.5 shadow-sm transition active:scale-[0.98]"
                style={{ background: brandAccent, color: brandAccentInk }}
              >
                <Sparkles size={15} />
                <span>{sheetTab === 'summary' && docSummary ? 'Yeniden Özetle' : 'Bölümü Özetle'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Library Switcher Bottom Sheet */}
      {libraryOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
          onClick={() => setLibraryOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md rounded-t-[28px] sm:rounded-[28px] p-5 pb-7 sm:pb-5 space-y-3.5 shadow-2xl max-h-[75dvh] flex flex-col sheet-rise"
            style={{ background: theme.card, color: theme.ink }}
          >
            <div className="w-9 h-1 rounded-full mx-auto sm:hidden opacity-20" style={{ background: theme.ink }} />
            <div className="flex items-center justify-between">
              <h2 className="f-head text-[19px] m-0">Kitaplık & PDF</h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={openImportExclusive}
                  className="inline-flex items-center gap-1.5 px-3.5 min-h-[38px] rounded-full text-[12.5px] font-bold border-0 cursor-pointer"
                  style={{ background: brandAccent, color: brandAccentInk }}
                >
                  <FilePlus2 size={14} />
                  <span>Yeni Ekle</span>
                </button>
                <button
                  type="button"
                  aria-label="Kapat"
                  onClick={() => setLibraryOpen(false)}
                  className="w-10 h-10 rounded-full flex items-center justify-center border-0 cursor-pointer"
                  style={{ background: theme.surface, color: theme.ink }}
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-0 app-scroll space-y-2">
              {allDocs.map((doc) => {
                const active = doc.id === activeDoc?.id;
                return (
                  <div
                    key={doc.id}
                    className="p-3 rounded-2xl flex items-center justify-between gap-2"
                    style={{
                      background: active ? brandAccentSoft : theme.surface,
                      border: active ? `1px solid ${brandAccent}` : '1px solid transparent',
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setActiveDocId(doc.id);
                        setLibraryOpen(false);
                      }}
                      className="flex-1 min-w-0 text-left bg-transparent border-0 p-0 cursor-pointer flex items-center gap-3"
                      style={{ color: theme.ink }}
                    >
                      <FileText size={18} style={{ color: brandAccent }} className="shrink-0" />
                      <div className="min-w-0">
                        <div className="text-[14.5px] font-bold truncate">{doc.title}</div>
                        <div className="text-[12px] truncate" style={{ color: theme.mute }}>
                          {doc.author || doc.createdAt}
                        </div>
                      </div>
                    </button>
                    {!doc.isSample && (
                      <button
                        type="button"
                        aria-label="Belgeyi sil"
                        onClick={() => onDeleteDocument(doc.id)}
                        className="w-10 h-10 rounded-full flex items-center justify-center border-0 bg-transparent cursor-pointer shrink-0"
                        style={{ color: theme.mute }}
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Upload PDF / Paste Article Bottom Sheet */}
      {importOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
          onClick={() => !extractingPdf && setImportOpen(false)}
        >
          <form
            onSubmit={handlePasteSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md rounded-t-[28px] sm:rounded-[28px] p-5 pb-7 sm:pb-5 space-y-3.5 shadow-2xl sheet-rise"
            style={{ background: theme.card, color: theme.ink }}
          >
            <div className="w-9 h-1 rounded-full mx-auto sm:hidden opacity-20" style={{ background: theme.ink }} />
            <div className="flex items-center justify-between">
              <h2 className="f-head text-[19px] m-0">PDF veya Makale Ekle</h2>
              <button
                type="button"
                aria-label="Kapat"
                onClick={() => !extractingPdf && setImportOpen(false)}
                className="w-10 h-10 rounded-full flex items-center justify-center border-0 cursor-pointer"
                style={{ background: theme.surface, color: theme.ink }}
              >
                <X size={16} />
              </button>
            </div>

            {/* 1-Tap On-Device PDF / TXT Picker */}
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.txt,.md,application/pdf,text/plain"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              disabled={extractingPdf}
              onClick={() => fileInputRef.current?.click()}
              className="w-full min-h-[46px] py-3.5 px-4 rounded-2xl border-0 cursor-pointer flex items-center justify-center gap-2 text-[14px] font-bold transition active:scale-[0.98]"
              style={{ background: brandAccentSoft, color: brandAccent }}
            >
              {extractingPdf ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Upload size={16} />
              )}
              <span>{extractingPdf ? 'PDF Okunuyor…' : 'Cihazdan PDF veya TXT Seç'}</span>
            </button>

            <div className="flex items-center gap-2 text-[11.5px] font-bold" style={{ color: theme.mute }}>
              <span className="flex-1 h-px opacity-20" style={{ background: theme.ink }} />
              <span>veya metin yapıştır</span>
              <span className="flex-1 h-px opacity-20" style={{ background: theme.ink }} />
            </div>

            <input
              type="text"
              value={importTitle}
              onChange={(e) => setImportTitle(e.target.value)}
              placeholder="Başlık (opsiyonel)"
              className="w-full px-3.5 py-2.5 rounded-2xl text-[15px] font-semibold outline-none border-0"
              style={{ background: theme.surface, color: theme.ink }}
            />

            <textarea
              value={importBody}
              onChange={(e) => setImportBody(e.target.value)}
              placeholder="İngilizce makale, kitap bölümü veya not yapıştır..."
              rows={4}
              className="w-full px-3.5 py-2.5 rounded-2xl text-[15px] font-medium outline-none border-0 resize-none"
              style={{ background: theme.surface, color: theme.ink }}
            />

            <button
              type="submit"
              disabled={importBody.trim().length < 15}
              className="w-full min-h-[46px] py-3 rounded-full text-[14.5px] font-bold border-0 cursor-pointer disabled:opacity-45"
              style={{ background: brandAccent, color: brandAccentInk }}
            >
              Okuyucuda Aç
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
