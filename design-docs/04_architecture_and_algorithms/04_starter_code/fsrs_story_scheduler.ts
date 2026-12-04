// npm install ts-fsrs
import { DefaultScheduler, Rating, type Card } from 'ts-fsrs';

export interface VaultChunk {
  id: string;
  text: string;
  pinnedForStory: boolean;
  card: Card;
}

export async function selectChunksForNextEpisode(vault: VaultChunk[], now = new Date()) {
  const scheduler = await DefaultScheduler({
    version: 'FSRS-7',
    desiredRetention: 0.88,
    enableShortTerm: true,
    enableFuzz: true,
  });

  const pinned = vault.filter(v => v.pinnedForStory).slice(0, 2);
  const due = vault
    .filter(v => !v.pinnedForStory && v.card.due <= now)
    .sort((a, b) => a.card.due.getTime() - b.card.due.getTime())
    .slice(0, 4);

  return { scheduler, injectChunks: [...pinned, ...due] };
}

export async function recordNaturalUsage(card: Card, usedWhisper: boolean, fluent: boolean, now = new Date()) {
  const scheduler = await DefaultScheduler({ version: 'FSRS-7', desiredRetention: 0.88 });
  const grade = usedWhisper ? Rating.Again : (fluent ? Rating.Good : Rating.Hard);
  return scheduler.review({ card, grade, now });
}
