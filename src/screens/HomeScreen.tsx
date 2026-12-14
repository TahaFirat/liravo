import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  FilePlus2,
  Headphones,
  Loader2,
  Play,
  RefreshCw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import type { CefrLevel, LangCode, ThemeTokens } from '../../shared/types.js';
import { REAL_PHOTOS, type BilingualPodcast, type PodcastCategory } from '../../shared/podcasts.js';

export interface ResumeProgress {
  podcastId: string;
  title: string;
  segmentIdx: number;
  totalSegments: number;
}

interface HomeScreenProps {
  theme: ThemeTokens;
  lang: LangCode;
  podcasts: BilingualPodcast[];
  loadingLiveNews: boolean;
  currentCefr: CefrLevel;
  onRefreshLiveNews: () => void;
  onStartPodcast: (podcastId: string, sleepMode?: boolean, startSegmentIdx?: number) => void;
  onOpenReader: () => void;
  onImportCustomText: (params: { title: string; text: string; level: CefrLevel }) => Promise<void>;
}

type FeedFilter = 'all' | PodcastCategory;

const FEED_TABS: Array<{ key: FeedFilter; label: string }> = [
  { key: 'all', label: 'Tümü' },
  { key: 'stories', label: 'Dünya Hikâyeleri' },
  { key: 'tech', label: 'Teknoloji' },
  { key: 'world', label: 'Dünya' },
  { key: 'science', label: 'Bilim' },
  { key: 'business', label: 'Ekonomi' },
  { key: 'culture', label: 'Kültür' },
  { key: 'sport', label: 'Spor' },
  { key: 'classics', label: 'Klasikler' },
  { key: 'daily', label: 'Günlük' },
  { key: 'sleep', label: 'Gece' },
];

const CEFR_LEVELS: CefrLevel[] = ['A1', 'A2', 'B1', 'B2'];
const PAGE_SIZE = 6;

/**
 * Dedicated Explore Catalog (`Keşfet`):
 * - 2-column Magazine Hero + Briefing & Side Picks
 * - Horizontal Dünya Hikâyeleri carousel shelf
 * - Bounded 6-card paginated Haberler grid (never scrolls endlessly!)
 */
export const HomeScreen: React.FC<HomeScreenProps> = ({
  theme,
  lang,
  podcasts,
  loadingLiveNews,
  currentCefr,
  onRefreshLiveNews,
  onStartPodcast,
  onOpenReader,
  onImportCustomText,
}) => {
  const [filter, setFilter] = useState<FeedFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [importOpen, setImportOpen] = useState(false);
  const [importTitle, setImportTitle] = useState('');
  const [importText, setImportText] = useState('');
  const [importLevel, setImportLevel] = useState<CefrLevel>(currentCefr);
  const [importing, setImporting] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const storiesShelfRef = useRef<HTMLDivElement | null>(null);
  const gridTopRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setPage(1);
  }, [filter, lang, searchQuery]);

  useEffect(() => {
    if (!importOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !importing) setImportOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [importOpen, importing]);

  const resolveCover = (item: BilingualPodcast) =>
    failedImages[item.id] || !item.coverImage ? REAL_PHOTOS.library : item.coverImage;

  useEffect(() => {
    setImportLevel(currentCefr);
  }, [currentCefr]);

  const briefing = useMemo(() => podcasts.find((p) => p.isBriefing), [podcasts]);
  const nonBriefing = useMemo(() => podcasts.filter((p) => !p.isBriefing), [podcasts]);
  const visibleTabs = useMemo(
    () =>
      FEED_TABS.filter(
        (t) => t.key === 'all' || lang === 'en' || nonBriefing.some((p) => p.category === t.key)
      ),
    [lang, nonBriefing]
  );
  const worldStories = useMemo(
    () => nonBriefing.filter((p) => p.category === 'stories'),
    [nonBriefing]
  );

  const newsAndOther = useMemo(
    () => nonBriefing.filter((p) => p.category !== 'stories'),
    [nonBriefing]
  );

  const heroStory = useMemo(() => {
    if (filter !== 'all') return null;
    return newsAndOther[0] ?? nonBriefing[0] ?? null;
  }, [filter, newsAndOther, nonBriefing]);

  const sidePicks = useMemo(() => {
    if (filter !== 'all' || !heroStory) return [];
    return newsAndOther.filter((p) => p.id !== heroStory.id).slice(0, 2);
  }, [filter, heroStory, newsAndOther]);

  const trimmedSearch = searchQuery.trim().toLowerCase();

  const paginatedSource = useMemo(() => {
    if (trimmedSearch) {
      return nonBriefing.filter(
        (p) =>
          p.title.toLowerCase().includes(trimmedSearch) ||
          (p.titleTarget || '').toLowerCase().includes(trimmedSearch) ||
          p.sourceLabel.toLowerCase().includes(trimmedSearch) ||
          p.level.toLowerCase().includes(trimmedSearch)
      );
    }
    if (filter === 'all') {
      const excluded = new Set<string>([
        ...(heroStory ? [heroStory.id] : []),
        ...sidePicks.map((p) => p.id),
      ]);
      const base = newsAndOther.filter((p) => !excluded.has(p.id));
      return base.length > 0 ? base : nonBriefing.filter((p) => !excluded.has(p.id));
    }
    return nonBriefing.filter((p) => p.category === filter);
  }, [trimmedSearch, filter, heroStory, sidePicks, newsAndOther, nonBriefing]);

  const totalPages = Math.max(1, Math.ceil(paginatedSource.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const visibleGridItems = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return paginatedSource.slice(start, start + PAGE_SIZE);
  }, [paginatedSource, safePage]);

  const changePage = (nextPage: number) => {
    const bounded = Math.max(1, Math.min(totalPages, nextPage));
    setPage(bounded);
    gridTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const scrollStoriesShelf = (dir: -1 | 1) => {
    const el = storiesShelfRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * 520, behavior: 'smooth' });
  };

  const handleSubmitImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importText.trim() || importing) return;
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
    <div className="space-y-3.5 pt-1 pb-2">
      {/* Row 1: Search Bar + Quick Action Controls (Apple Books / LingQ 7 standard) */}
      <section className="flex items-center gap-2 min-w-0">
        <div className="relative flex-1 min-w-0">
          <Search
            size={15}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            style={{ color: theme.mute }}
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Hikâye, haber veya konu ara..."
            className="w-full h-11 pl-10 pr-9 rounded-full text-[15px] font-medium outline-none"
            style={{
              background: theme.card,
              color: theme.ink,
              border: `1px solid ${theme.border}`,
            }}
          />
          {searchQuery && (
            <button
              type="button"
              aria-label="Aramayı temizle"
              onClick={() => setSearchQuery('')}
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
            aria-label="PDF ve Makale AI Okuyucu"
            onClick={onOpenReader}
            className="h-11 px-3.5 rounded-full inline-flex items-center justify-center gap-1.5 text-[12.5px] font-bold border-0 cursor-pointer transition active:scale-95"
            style={{ background: theme.accentSoft, color: theme.accent }}
          >
            <BookOpen size={15} />
            <span>PDF</span>
          </button>

          <button
            type="button"
            aria-label="Metin Ekle"
            onClick={() => setImportOpen(true)}
            className="w-11 h-11 sm:w-auto sm:px-3.5 rounded-full inline-flex items-center justify-center gap-1.5 text-[12.5px] font-bold border-0 cursor-pointer transition active:scale-95"
            style={{ background: theme.card, color: theme.ink, border: `1px solid ${theme.border}` }}
          >
            <FilePlus2 size={15} />
            <span className="hidden sm:inline">Sesli Metin</span>
          </button>

          <button
            type="button"
            aria-label="Yenile"
            onClick={onRefreshLiveNews}
            disabled={loadingLiveNews}
            className="w-11 h-11 rounded-full flex items-center justify-center border-0 cursor-pointer transition active:scale-95"
            style={{ background: theme.card, color: theme.ink, border: `1px solid ${theme.border}` }}
          >
            <RefreshCw size={15} className={loadingLiveNews ? 'animate-spin' : ''} />
          </button>
        </div>
      </section>

      {/* Row 2: Full-Width Category Pill Ribbon (Zero Mid-Word Clipping!) */}
      <nav
        aria-label="Kategoriler"
        className="w-full flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 pr-6 fade-edge-r"
      >
        {visibleTabs.map((cat) => {
          const active = filter === cat.key && !trimmedSearch;
          return (
            <button
              key={cat.key}
              type="button"
              onClick={() => {
                setSearchQuery('');
                setFilter(cat.key);
              }}
              className="px-3.5 min-h-[38px] rounded-full text-[12.5px] font-bold border-0 cursor-pointer transition shrink-0"
              style={{
                background: active ? theme.accent : theme.card,
                color: active ? theme.accentInk : theme.ink,
                border: active ? '1px solid transparent' : `1px solid ${theme.border}`,
              }}
            >
              {cat.label}
            </button>
          );
        })}
      </nav>

      {/* FRONT PAGE MAGAZINE LAYOUT (`Tümü`) */}
      {filter === 'all' && !trimmedSearch && heroStory && (
        <>
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            <article
              onClick={() => onStartPodcast(heroStory.id, Boolean(heroStory.isSleepFriendly))}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  onStartPodcast(heroStory.id, Boolean(heroStory.isSleepFriendly));
                }
              }}
              className="lg:col-span-7 group rounded-3xl overflow-hidden cursor-pointer flex flex-col transition-transform active:scale-[0.99]"
              style={{ background: theme.card, border: `1px solid ${theme.border}` }}
            >
              <div
                className="relative h-52 sm:h-60 overflow-hidden shrink-0"
                style={{
                  background: theme.dark
                    ? 'linear-gradient(135deg, #1E293B 0%, #0F172A 100%)'
                    : 'linear-gradient(135deg, #E7E2D8 0%, #D8D1C4 100%)',
                }}
              >
                <img
                  src={resolveCover(heroStory)}
                  alt={heroStory.titleTarget || heroStory.title}
                  loading="eager"
                  referrerPolicy="no-referrer"
                  onError={() => setFailedImages((prev) => ({ ...prev, [heroStory.id]: true }))}
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
                <div className="absolute top-3.5 left-3.5 flex items-center gap-2">
                  <span className="px-3 py-1 rounded-full bg-black/70 backdrop-blur-md text-white text-[12.5px] font-bold">
                    {heroStory.sourceLabel}
                  </span>
                  {heroStory.publishedAt && (
                    <span className="px-2.5 py-1 rounded-full bg-black/55 backdrop-blur-md text-white text-[12.5px] font-semibold">
                      {heroStory.publishedAt}
                    </span>
                  )}
                </div>
                <div className="absolute bottom-3.5 right-3.5 w-11 h-11 rounded-full bg-white text-slate-900 flex items-center justify-center shadow-lg">
                  <Play size={18} fill="currentColor" className="ml-0.5" />
                </div>
              </div>

              <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-2">
                <div className="space-y-1.5">
                  <h2
                    className="f-head text-[20px] sm:text-[22px] leading-snug m-0 line-clamp-2"
                    style={{ color: theme.ink }}
                  >
                    {heroStory.titleTarget || heroStory.title}
                  </h2>
                  {heroStory.titleTarget && (
                    <p
                      className="text-[14.5px] font-semibold leading-snug m-0 line-clamp-2"
                      style={{ color: theme.mute }}
                    >
                      {heroStory.title}
                    </p>
                  )}
                </div>
                <div className="pt-1 flex items-center gap-2 text-[12.5px] font-bold" style={{ color: theme.accent }}>
                  <span className="f-mono">{heroStory.level}</span>
                  <span className="opacity-40">·</span>
                  <span style={{ color: theme.mute }}>{heroStory.durationMin} dk</span>
                </div>
              </div>
            </article>

            {/* Right Column: Audio Briefing + 2 Editor Picks */}
            <div className="lg:col-span-5 flex flex-col gap-3">
              {briefing && (
                <button
                  type="button"
                  onClick={() => onStartPodcast(briefing.id, false)}
                  className="w-full p-4 rounded-2xl text-left border-0 cursor-pointer flex items-center justify-between gap-3 transition active:scale-[0.99]"
                  style={{ background: theme.ink, color: theme.bg }}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-10 h-10 rounded-full flex items-center justify-center shrink-0"
                      style={{ background: theme.accent, color: theme.accentInk }}
                    >
                      <Headphones size={18} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[15px] font-bold leading-snug truncate">{briefing.title}</div>
                      <div className="text-[12.5px] opacity-80 truncate">
                        {briefing.sourceLabel} · {briefing.durationMin} dk
                      </div>
                    </div>
                  </div>
                  <Play size={16} fill="currentColor" className="shrink-0" />
                </button>
              )}

              <button
                type="button"
                onClick={onOpenReader}
                className="w-full p-3.5 rounded-2xl text-left border-0 cursor-pointer flex items-center justify-between gap-3 transition active:scale-[0.99]"
                style={{
                  background: theme.card,
                  color: theme.ink,
                  border: `1px solid ${theme.border}`,
                }}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                    style={{ background: theme.accentSoft, color: theme.accent }}
                  >
                    <Sparkles size={17} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[14.5px] font-bold leading-snug">
                      PDF & Makale AI Okuyucu
                    </div>
                    <div className="text-[12px] leading-snug mt-0.5 line-clamp-1" style={{ color: theme.mute }}>
                      Kendi PDF veya makaleni ekle, dokunarak çevir
                    </div>
                  </div>
                </div>
                <ChevronRight size={16} className="shrink-0 opacity-65" />
              </button>

              {sidePicks.map((item) => (
                <article
                  key={item.id}
                  onClick={() => onStartPodcast(item.id, Boolean(item.isSleepFriendly))}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      onStartPodcast(item.id, Boolean(item.isSleepFriendly));
                    }
                  }}
                  className="flex-1 p-3.5 rounded-2xl cursor-pointer flex items-center gap-3.5 transition hover:opacity-95 active:scale-[0.99]"
                  style={{ background: theme.card, border: `1px solid ${theme.border}` }}
                >
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center gap-1.5 text-[12px] font-bold">
                      <span style={{ color: theme.accent }} className="truncate">
                        {item.sourceLabel}
                      </span>
                      <span className="opacity-35">·</span>
                      <span className="f-mono" style={{ color: theme.mute }}>
                        {item.level}
                      </span>
                    </div>
                    <h3
                      className="text-[15.5px] font-bold leading-snug m-0 line-clamp-2"
                      style={{ color: theme.ink }}
                    >
                      {item.titleTarget || item.title}
                    </h3>
                    {item.titleTarget && (
                      <p
                        className="text-[13px] font-medium leading-snug m-0 line-clamp-1"
                        style={{ color: theme.mute }}
                      >
                        {item.title}
                      </p>
                    )}
                  </div>
                  <div
                    className="w-20 h-20 rounded-xl overflow-hidden shrink-0"
                    style={{
                      background: theme.dark
                        ? 'linear-gradient(135deg, #1E293B 0%, #0F172A 100%)'
                        : theme.surface,
                    }}
                  >
                    <img
                      src={resolveCover(item)}
                      alt={item.title}
                      loading="eager"
                      referrerPolicy="no-referrer"
                      onError={() => setFailedImages((prev) => ({ ...prev, [item.id]: true }))}
                      className="w-full h-full object-cover"
                    />
                  </div>
                </article>
              ))}
            </div>
          </section>

          {/* Horizontal World Stories Carousel Shelf */}
          {worldStories.length > 0 && (
            <section className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-baseline gap-2.5">
                  <h2 className="f-head text-[20px] m-0" style={{ color: theme.ink }}>
                    Dünya Hikâyeleri
                  </h2>
                  <button
                    type="button"
                    onClick={() => setFilter('stories')}
                    className="text-[13px] font-bold bg-transparent border-0 p-0 cursor-pointer"
                    style={{ color: theme.accent }}
                  >
                    Tümü →
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="Hikâyeleri sola kaydır"
                    onClick={() => scrollStoriesShelf(-1)}
                    className="w-10 h-10 rounded-full flex items-center justify-center border-0 cursor-pointer transition active:scale-95"
                    style={{ background: theme.surface, color: theme.ink }}
                  >
                    <ChevronLeft size={17} />
                  </button>
                  <button
                    type="button"
                    aria-label="Hikâyeleri sağa kaydır"
                    onClick={() => scrollStoriesShelf(1)}
                    className="w-10 h-10 rounded-full flex items-center justify-center border-0 cursor-pointer transition active:scale-95"
                    style={{ background: theme.surface, color: theme.ink }}
                  >
                    <ChevronRight size={17} />
                  </button>
                </div>
              </div>

              <div
                ref={storiesShelfRef}
                className="flex gap-3 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-1 pr-6 fade-edge-r"
              >
                {worldStories.map((story) => (
                  <article
                    key={story.id}
                    onClick={() => onStartPodcast(story.id, Boolean(story.isSleepFriendly))}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        onStartPodcast(story.id, Boolean(story.isSleepFriendly));
                      }
                    }}
                    className="w-[232px] sm:w-[248px] shrink-0 snap-start rounded-2xl overflow-hidden cursor-pointer transition hover:opacity-95 active:scale-[0.99] flex flex-col"
                    style={{ background: theme.card, border: `1px solid ${theme.border}` }}
                  >
                    <div
                      className="relative h-32 overflow-hidden"
                      style={{
                        background: theme.dark
                          ? 'linear-gradient(135deg, #1E293B 0%, #0F172A 100%)'
                          : theme.surface,
                      }}
                    >
                      <img
                        src={resolveCover(story)}
                        alt={story.titleTarget || story.title}
                        loading="eager"
                        referrerPolicy="no-referrer"
                        onError={() => setFailedImages((prev) => ({ ...prev, [story.id]: true }))}
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-transparent" />
                      <span className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full bg-black/65 backdrop-blur-sm text-white text-[11.5px] font-bold">
                        {story.sourceLabel}
                      </span>
                      <span className="f-mono absolute bottom-2 right-2.5 px-2 py-0.5 rounded-full bg-white/90 text-slate-900 text-[11px] font-bold">
                        {story.level}
                      </span>
                    </div>
                    <div className="p-3 space-y-0.5 flex-1">
                      <h3
                        className="text-[15px] font-bold leading-snug m-0 line-clamp-1"
                        style={{ color: theme.ink }}
                      >
                        {story.titleTarget || story.title}
                      </h3>
                      <p
                        className="text-[13px] font-medium leading-snug m-0 line-clamp-1"
                        style={{ color: theme.mute }}
                      >
                        {story.title}
                      </p>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {/* BOUNDED 2-COLUMN PAGINATED GRID (MAX 6 CARDS PER PAGE) */}
      <section ref={gridTopRef} className="space-y-3 scroll-mt-4">
        <h2 className="f-head text-[20px] m-0" style={{ color: theme.ink }}>
          {trimmedSearch
            ? `Arama Sonuçları (${paginatedSource.length})`
            : filter === 'all'
            ? 'Haberler'
            : FEED_TABS.find((t) => t.key === filter)?.label ?? 'Haberler'}
        </h2>

        {visibleGridItems.length === 0 ? (
          <div
            className="p-8 rounded-2xl text-center space-y-2.5 text-[14.5px] font-semibold"
            style={{ background: theme.card, color: theme.mute, border: `1px solid ${theme.border}` }}
          >
            <div>{loadingLiveNews ? 'Yükleniyor...' : 'Eşleşen içerik bulunamadı.'}</div>
            {trimmedSearch && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="px-4 py-2 rounded-full text-[13px] font-bold border-0 cursor-pointer"
                style={{ background: theme.accentSoft, color: theme.accent }}
              >
                Aramayı Temizle
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {visibleGridItems.map((item) => (
              <article
                key={item.id}
                onClick={() => onStartPodcast(item.id, Boolean(item.isSleepFriendly))}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    onStartPodcast(item.id, Boolean(item.isSleepFriendly));
                  }
                }}
                className="p-3.5 rounded-2xl cursor-pointer flex items-center gap-3.5 transition hover:opacity-95 active:scale-[0.99]"
                style={{ background: theme.card, border: `1px solid ${theme.border}` }}
              >
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5 text-[12px] font-bold">
                    <span style={{ color: theme.accent }}>{item.sourceLabel}</span>
                    {item.publishedAt && (
                      <>
                        <span className="opacity-35">·</span>
                        <span style={{ color: theme.mute }}>{item.publishedAt}</span>
                      </>
                    )}
                    <span className="opacity-35">·</span>
                    <span className="f-mono" style={{ color: theme.mute }}>
                      {item.level}
                    </span>
                  </div>

                  <h3
                    className="text-[16px] font-bold leading-snug m-0 line-clamp-2"
                    style={{ color: theme.ink }}
                  >
                    {item.titleTarget || item.title}
                  </h3>

                  {item.titleTarget && (
                    <p
                      className="text-[13.5px] font-medium leading-snug m-0 line-clamp-2"
                      style={{ color: theme.mute }}
                    >
                      {item.title}
                    </p>
                  )}
                </div>

                <div
                  className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl overflow-hidden shrink-0"
                  style={{
                    background: theme.dark
                      ? 'linear-gradient(135deg, #1E293B 0%, #0F172A 100%)'
                      : theme.surface,
                  }}
                >
                  <img
                    src={resolveCover(item)}
                    alt={item.title}
                    loading="eager"
                    referrerPolicy="no-referrer"
                    onError={() => setFailedImages((prev) => ({ ...prev, [item.id]: true }))}
                    className="w-full h-full object-cover"
                  />
                </div>
              </article>
            ))}
          </div>
        )}

        {totalPages > 1 && (
          <div className="pt-1.5 flex items-center justify-center gap-2">
            <button
              type="button"
              aria-label="Önceki sayfa"
              disabled={safePage <= 1}
              onClick={() => changePage(safePage - 1)}
              className="inline-flex items-center gap-1 px-3.5 min-h-[40px] rounded-full text-[13px] font-bold border-0 cursor-pointer transition disabled:opacity-40 disabled:cursor-default"
              style={{ background: theme.surface, color: theme.ink }}
            >
              <ChevronLeft size={15} />
              <span>Önceki</span>
            </button>

            <div className="flex items-center gap-1">
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((pNum) => {
                const active = pNum === safePage;
                return (
                  <button
                    key={pNum}
                    type="button"
                    aria-label={`Sayfa ${pNum}`}
                    aria-current={active ? 'page' : undefined}
                    onClick={() => changePage(pNum)}
                    className="w-10 h-10 rounded-full text-[13px] font-bold border-0 cursor-pointer transition"
                    style={{
                      background: active ? theme.accent : theme.surface,
                      color: active ? theme.accentInk : theme.ink,
                    }}
                  >
                    {pNum}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              aria-label="Sonraki sayfa"
              disabled={safePage >= totalPages}
              onClick={() => changePage(safePage + 1)}
              className="inline-flex items-center gap-1 px-3.5 min-h-[40px] rounded-full text-[13px] font-bold border-0 cursor-pointer transition disabled:opacity-40 disabled:cursor-default"
              style={{ background: theme.surface, color: theme.ink }}
            >
              <span>Sonraki</span>
              <ChevronRight size={15} />
            </button>
          </div>
        )}
      </section>

      {/* LingQ / Readlang-Style Custom Text Importer Bottom Sheet */}
      {importOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
          onClick={() => !importing && setImportOpen(false)}
        >
            <form
              onSubmit={handleSubmitImport}
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-md rounded-t-[28px] sm:rounded-[28px] p-5 sm:pb-5 space-y-3.5 shadow-2xl sheet-rise"
              style={{
                background: theme.card,
                color: theme.ink,
                paddingBottom: 'calc(var(--safe-bottom, 0px) + 22px)',
              }}
            >
            <div className="w-9 h-1 rounded-full mx-auto sm:hidden opacity-20" style={{ background: theme.ink }} />
            <div className="flex items-center justify-between">
              <h2 className="f-head text-[20px] m-0">Metin Ekle</h2>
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
              placeholder="Başlık"
              className="w-full px-3.5 py-2 rounded-xl text-[14.5px] font-semibold outline-none"
              style={{ background: theme.surface, color: theme.ink, border: `1px solid ${theme.border}` }}
            />

            <textarea
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder="Makale, hikâye veya altyazı metnini yapıştır..."
              rows={5}
              required
              className="w-full px-3.5 py-2.5 rounded-xl text-[14px] font-medium outline-none resize-none"
              style={{ background: theme.surface, color: theme.ink, border: `1px solid ${theme.border}` }}
            />

            <div className="flex items-center justify-between gap-2">
              <div className="flex gap-1.5">
                {CEFR_LEVELS.map((lv) => (
                  <button
                    key={lv}
                    type="button"
                    onClick={() => setImportLevel(lv)}
                    className="f-mono px-2.5 py-1.5 rounded-lg text-[12px] border-0 cursor-pointer"
                    style={{
                      background: importLevel === lv ? theme.ink : theme.surface,
                      color: importLevel === lv ? theme.bg : theme.ink,
                    }}
                  >
                    {lv}
                  </button>
                ))}
              </div>

              <button
                type="submit"
                disabled={importing || importText.trim().length < 10}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full text-[14px] font-bold border-0 cursor-pointer disabled:opacity-45"
                style={{ background: theme.accent, color: theme.accentInk }}
              >
                {importing && <Loader2 size={14} className="animate-spin" />}
                <span>{importing ? 'Hazırlanıyor' : 'Dinle'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
