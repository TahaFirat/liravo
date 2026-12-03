import { DefaultScheduler, Rating } from 'ts-fsrs';
import type { FsrsCardSnapshot, LexicalChunk, VaultItem, VaultStatus } from './types.js';

type FsrsSchedulerInstance = Awaited<ReturnType<typeof DefaultScheduler>>;

let cachedSchedulerPromise: Promise<FsrsSchedulerInstance> | null = null;

export async function getFsrs7Scheduler(): Promise<FsrsSchedulerInstance> {
  if (!cachedSchedulerPromise) {
    cachedSchedulerPromise = DefaultScheduler({
      version: 'FSRS-7',
      desiredRetention: 0.88,
      enableShortTerm: true,
      enableFuzz: true,
    });
  }
  return cachedSchedulerPromise;
}

export function serializeFsrsCard(card: {
  cardId?: string;
  dueAt: Date;
  lastReviewAt: Date | null;
  stability: number;
  stabilityFast?: number;
  difficulty: number;
  scheduledDays: number;
  learningStep?: number;
  reps: number;
  lapses: number;
  state: number;
  scheduleStatus?: string;
}): FsrsCardSnapshot {
  return {
    cardId: card.cardId ?? `card-${Date.now()}`,
    dueAt: card.dueAt instanceof Date ? card.dueAt.toISOString() : String(card.dueAt),
    lastReviewAt: card.lastReviewAt
      ? card.lastReviewAt instanceof Date
        ? card.lastReviewAt.toISOString()
        : String(card.lastReviewAt)
      : null,
    stability: Number(card.stability ?? 0),
    stabilityFast: Number(card.stabilityFast ?? card.stability ?? 0),
    difficulty: Number(card.difficulty ?? 5.0),
    scheduledDays: Number(card.scheduledDays ?? 0),
    learningStep: Number(card.learningStep ?? 0),
    reps: Number(card.reps ?? 0),
    lapses: Number(card.lapses ?? 0),
    state: Number(card.state ?? 0),
    scheduleStatus: String(card.scheduleStatus ?? 'new'),
  };
}

export function deserializeFsrsCard(snapshot: FsrsCardSnapshot) {
  return {
    cardId: snapshot.cardId,
    dueAt: new Date(snapshot.dueAt),
    lastReviewAt: snapshot.lastReviewAt ? new Date(snapshot.lastReviewAt) : null,
    stability: snapshot.stability,
    stabilityFast: snapshot.stabilityFast,
    difficulty: snapshot.difficulty,
    scheduledDays: snapshot.scheduledDays,
    learningStep: snapshot.learningStep,
    reps: snapshot.reps,
    lapses: snapshot.lapses,
    state: snapshot.state,
    scheduleStatus: snapshot.scheduleStatus,
  };
}

/**
 * Computes real FSRS-7 dual-timescale Retrievability (0..100%) using the model's forgetting curve.
 */
export async function computeRetrievabilityPct(
  snapshot: FsrsCardSnapshot,
  now = new Date()
): Promise<number> {
  if (!snapshot.lastReviewAt || snapshot.stability <= 0) {
    return 92;
  }
  const scheduler = await getFsrs7Scheduler();
  const last = new Date(snapshot.lastReviewAt).getTime();
  const elapsedDays = Math.max(0, (now.getTime() - last) / (1000 * 60 * 60 * 24));
  const raw = scheduler.model.forgettingCurve(
    {
      stability: Math.max(0.1, snapshot.stability),
      stabilityFast: Math.max(0.1, snapshot.stabilityFast || snapshot.stability),
      difficulty: snapshot.difficulty || 5.0,
    } as never,
    elapsedDays
  );
  if (!Number.isFinite(raw)) return 88;
  return Math.max(10, Math.min(100, Math.round(raw * 100)));
}

/**
 * Classifies a Vault item per 03_kelime_ve_kalip_deposu_spec.md:
 * - Leech / Zorlanan: lapses >= 4
 * - Strong / Güçlü: R >= 90%
 * - Due / Tekrar Yakın: R < 90% (or dueAt <= now)
 */
export function classifyVaultStatus(
  retrievabilityPct: number,
  lapses: number,
  dueAtIso: string,
  now = new Date()
): VaultStatus {
  if (lapses >= 4) return 'leech';
  const isDue = new Date(dueAtIso).getTime() <= now.getTime();
  if (retrievabilityPct >= 90 && !isDue) return 'strong';
  return 'due';
}

export interface NaturalReviewInput {
  usedWhisper: boolean;
  fluent: boolean;
  lookedUp?: boolean;
  easy?: boolean;
  now?: Date;
}

/**
 * Invisible FSRS-7 Review per 02_algoritmalar_fsrs7_iplus1_recast.md:
 * - Fluent & fast -> Rating.Easy
 * - Natural usage without lookup -> Rating.Good
 * - Looked up in story or slight hesitation / recast -> Rating.Hard
 * - Used Whisper button / stalled -> Rating.Again
 */
export async function reviewVaultItemNatural(
  item: VaultItem,
  input: NaturalReviewInput
): Promise<VaultItem> {
  const now = input.now ?? new Date();
  const scheduler = await getFsrs7Scheduler();

  let grade: 1 | 2 | 3 | 4 = Rating.Good;
  if (input.usedWhisper) {
    grade = Rating.Again;
  } else if (input.lookedUp || !input.fluent) {
    grade = Rating.Hard;
  } else if (input.easy) {
    grade = Rating.Easy;
  }

  const cardObj = deserializeFsrsCard(item.fsrsCard);
  const safeNow =
    cardObj.lastReviewAt && cardObj.lastReviewAt.getTime() > now.getTime()
      ? new Date(cardObj.lastReviewAt.getTime() + 1000)
      : now;

  const result = scheduler.review({
    card: cardObj as never,
    grade,
    now: safeNow,
  });

  const nextSnap = serializeFsrsCard(result.card as never);
  const retrievability = await computeRetrievabilityPct(nextSnap, now);
  const status = classifyVaultStatus(retrievability, nextSnap.lapses, nextSnap.dueAt, now);

  return {
    ...item,
    fsrsCard: nextSnap,
    retrievability,
    stabilityDays: Math.max(0.5, Number(nextSnap.stability.toFixed(1))),
    difficulty: Number((nextSnap.difficulty || 5).toFixed(2)),
    reps: nextSnap.reps,
    lapses: nextSnap.lapses,
    state: nextSnap.state,
    dueAt: nextSnap.dueAt,
    lastReviewAt: nextSnap.lastReviewAt ?? undefined,
    status,
  };
}

/**
 * Creates a seeded FSRS-7 VaultItem with realistic initial memory state.
 */
export async function createInitialVaultItem(
  chunk: LexicalChunk,
  options: {
    daysAgo?: number;
    reps?: number;
    lapses?: number;
    pinned?: boolean;
    now?: Date;
  } = {}
): Promise<VaultItem> {
  const now = options.now ?? new Date();
  const scheduler = await getFsrs7Scheduler();
  const daysAgo = options.daysAgo ?? 2;
  const start = new Date(now.getTime() - daysAgo * 86_400_000);
  let card = scheduler.newCard({ now: start });

  const reps = options.reps ?? 1;
  const lapses = options.lapses ?? 0;
  const totalSpanMs = Math.max(daysAgo, 1) * 86_400_000;
  const stepMs = totalSpanMs / Math.max(reps + lapses + 1, 2);

  for (let i = 0; i < reps; i++) {
    const revTime = new Date(Math.min(now.getTime() - 60_000, start.getTime() + i * stepMs));
    card = scheduler.review({ card: card as never, grade: Rating.Good, now: revTime }).card as typeof card;
  }

  for (let l = 0; l < lapses; l++) {
    const lapseTime = new Date(
      Math.min(now.getTime() - 30_000, start.getTime() + (reps + l) * stepMs)
    );
    card = scheduler.review({ card: card as never, grade: Rating.Again, now: lapseTime }).card as typeof card;
  }

  const snap = serializeFsrsCard(card as never);
  if (lapses > 0) {
    snap.lapses = Math.max(snap.lapses, lapses);
  }
  const retrievability = await computeRetrievabilityPct(snap, now);
  const status = classifyVaultStatus(retrievability, snap.lapses, snap.dueAt, now);

  return {
    ...chunk,
    fsrsCard: snap,
    retrievability,
    stabilityDays: Math.max(0.5, Number((snap.stability || 1.2).toFixed(1))),
    difficulty: Number((snap.difficulty || 5.0).toFixed(2)),
    reps: snap.reps,
    lapses: snap.lapses,
    state: snap.state,
    dueAt: snap.dueAt,
    lastReviewAt: snap.lastReviewAt ?? undefined,
    pinnedForStory: options.pinned ?? false,
    status,
  };
}

/**
 * Selects chunks to weave into tomorrow's invisible-SRS story episode
 * per 02_algoritmalar_fsrs7_iplus1_recast.md & fsrs_story_scheduler.ts:
 * 1. Up to 2 pinned chunks (`pinnedForStory === true`)
 * 2. Up to 4 due / approaching-forgetting chunks (`retrievability <= 86` or `dueAt <= now`)
 * 3. Up to 2 leech rescue chunks if not already included
 */
export function selectChunksForNextEpisode(vault: VaultItem[], now = new Date()) {
  const pinned = vault.filter((v) => v.pinnedForStory).slice(0, 2);
  const pinnedIds = new Set(pinned.map((v) => v.id));

  const due = vault
    .filter(
      (v) =>
        !pinnedIds.has(v.id) &&
        (v.retrievability <= 86 || new Date(v.dueAt).getTime() <= now.getTime() || v.status === 'leech')
    )
    .sort((a, b) => a.retrievability - b.retrievability)
    .slice(0, 4);

  return {
    pinned,
    due,
    injectChunks: [...pinned, ...due],
  };
}
