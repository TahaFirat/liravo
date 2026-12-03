export type ThemeId = 'paper' | 'night' | 'swiss' | 'botanic';
export type LangCode = 'en' | 'es' | 'de' | 'ja';
export type CefrLevel = 'A1' | 'A2' | 'B1' | 'B2';
export type TabId = 0 | 1 | 2 | 3 | 4; // 0:Bugün, 1:Hikâye, 2:Konuş, 3:Depo, 4:Cep

export type VaultStatus = 'strong' | 'due' | 'leech';
export type VoiceMode = 'shadowing' | 'completion' | 'roleplay' | 'fluency_432';

export interface ThemeTokens {
  id: ThemeId;
  label: string;
  subtitle: string;
  dark: boolean;
  bg: string;
  surface: string;
  card: string;
  border: string;
  ink: string;
  mute: string;
  accent: string;
  accentSoft: string;
  slider: string;
  accentInk: string;
}

export interface LangMeta {
  code: LangCode;
  shortLabel: string;
  nameTr: string;
  nativeName: string;
  speechLocale: string;
  recognitionLocale: string;
}

export interface FsrsCardSnapshot {
  cardId: string;
  dueAt: string; // ISO string
  lastReviewAt: string | null;
  stability: number;
  stabilityFast: number;
  difficulty: number;
  scheduledDays: number;
  learningStep: number;
  reps: number;
  lapses: number;
  state: number; // 0:New, 1:Learning, 2:Review, 3:Relearning
  scheduleStatus: string;
}

export interface LexicalChunk {
  id: string;
  lang: LangCode;
  cefrLevel: CefrLevel;
  chunkText: string;
  ipa: string;
  translationTr: string;
  patternNoteTr: string;
  sceneId: string;
  sceneTitle: string;
  sceneImage: string;
  exampleSentence: string;
  frequencyRank: number;
}

export interface VaultItem extends LexicalChunk {
  retrievability: number; // 0..100 integer percentage
  stabilityDays: number;
  difficulty: number;
  reps: number;
  lapses: number;
  state: number;
  dueAt: string;
  lastReviewAt?: string;
  pinnedForStory: boolean;
  status: VaultStatus;
  fsrsCard: FsrsCardSnapshot;
}

export interface StoryTurn {
  id: string;
  speaker: string;
  speakerRole: string;
  text: string;
  targetChunk?: string;
  chunkId?: string;
  meaningTr?: string;
  patternNoteTr?: string;
  ipa?: string;
  startSec: number;
  endSec: number;
}

export interface StoryEpisode {
  id: string;
  lang: LangCode;
  cefrLevel: CefrLevel;
  seasonNo: number;
  episodeNo: number;
  title: string;
  subtitle: string;
  sceneImage: string;
  characterName: string;
  characterRole: string;
  durationSec: number;
  isPersonalizedTomorrow?: boolean;
  injectedChunkIds?: string[];
  turns: StoryTurn[];
  whisperHints: [string, string];
  roleplayStarter: string;
  completionPrompt: {
    before: string;
    expectedChunk: string;
    after: string;
    hintTr: string;
  };
  fluency432Topic: {
    promptTr: string;
    promptTarget: string;
    recommendedChunks: string[];
  };
}

export interface CoverageReport {
  totalTokens: number;
  knownTokens: number;
  targetNewTokens: number;
  unknownTokens: string[];
  coveragePct: number; // e.g., 96.4
  inOptimalBand: boolean; // 95-98%
  simplifiedText?: string;
  simplifications: Array<{ from: string; to: string }>;
}

export interface PhonemeScore {
  symbol: string;
  score: number; // 0..100
  tipTr?: string;
}

export interface WordPronunciationScore {
  word: string;
  ipa: string;
  score: number; // 0..100
  phonemes: PhonemeScore[];
}

export interface PronunciationReport {
  overallScore: number; // 0..100
  rhythmScore: number;
  fluencyLabelTr: string;
  words: WordPronunciationScore[];
  spokenText: string;
  targetText: string;
}

export interface RecastEvent {
  id: string;
  original: string;
  recastPhrase: string;
  fullAiReply: string;
  whyTr: string;
  uptakePromptTr: string;
  chunkText: string;
  autoFsrsGrade: 'Hard' | 'Good' | 'Again';
  wpm: number;
  fillerWordsFound: string[];
  timestamp: string;
}

export interface FourStrandsStats {
  inputMinutes: number; // Meaning-focused input (Hikâye)
  outputMinutes: number; // Meaning-focused output (Konuş)
  fluencyMinutes: number; // Fluency development (4/3/2 & Cep Modu)
  languageFocusMinutes: number; // Language-focused learning (Depo & Recast)
}

export interface Fluency432Round {
  round: 1 | 2 | 3;
  targetSec: number;
  actualSec: number;
  wordCount: number;
  wpm: number;
  transcript: string;
}

export interface Fluency432SessionResult {
  id: string;
  lang: LangCode;
  cefrLevel: CefrLevel;
  topic: string;
  rounds: Fluency432Round[];
  wpmGainPct: number;
  selfAssessment: {
    lessHesitation: boolean;
    usedChunks: boolean;
    noMentalTranslation: boolean;
  };
  createdAt: string;
}

export interface UserProfile {
  id: string;
  email: string;
  nativeLang: string;
  targetLang: LangCode;
  currentCefr: CefrLevel;
  themePref: ThemeId;
  totalComprehensionMinutes: number;
  weeklyDaysDone: number[]; // indices 0..6 (Mon..Sun)
  strands: FourStrandsStats;
}

export interface AppBootstrapState {
  user: UserProfile;
  episodes: StoryEpisode[];
  tomorrowEpisode: StoryEpisode | null;
  vault: VaultItem[];
  recentRecasts: RecastEvent[];
  recent432Sessions: Fluency432SessionResult[];
}
