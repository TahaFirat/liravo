import { describe, expect, it } from 'vitest';
import {
  buildMissionStarter,
  COACH_MISSIONS,
  evaluateCoachTurn,
  type MissionKey,
} from '../shared/conversationCoach.js';
import type { LangCode } from '../shared/types.js';

describe('Multi-Turn AI Conversation Coach (v1.3.0)', () => {
  it('never returns "watched the sheep" or fake %71 when user says "Yes"', () => {
    const res = evaluateCoachTurn({
      learnerText: 'Yes',
      lang: 'en',
      mission: 'news',
      articleTitle: 'Global AI chips hit new efficiency milestone',
      turnIndex: 0,
      usedReplyIds: [],
      inputMode: 'text',
    });

    expect(res.reply.toLowerCase()).not.toContain('watched the sheep');
    expect(res.feedbackTr?.toLowerCase() ?? '').not.toContain('watched the sheep');
    // Typed text must NEVER show a fake pronunciation percentage
    expect(res.pronScore).toBeUndefined();
    expect(res.qualityBadge).toBe('Kısa');
    expect(res.replyTr.length).toBeGreaterThan(10);
    expect(res.nextHints.length).toBeGreaterThanOrEqual(2);
  });

  it('produces strictly non-repeating replies even if user says "Yes" 4 times in a row', () => {
    const usedIds: string[] = [];
    const replies: string[] = [];

    for (let turn = 0; turn < 4; turn++) {
      const res = evaluateCoachTurn({
        learnerText: 'Yes',
        lang: 'en',
        mission: 'news',
        turnIndex: turn,
        usedReplyIds: usedIds,
        inputMode: 'text',
      });
      usedIds.push(res.replyId);
      replies.push(res.reply);
    }

    expect(new Set(usedIds).size).toBe(4);
    expect(new Set(replies).size).toBe(4);
  });

  it('computes honest acoustic clarity and per-word chips on voice turns', () => {
    const res = evaluateCoachTurn({
      learnerText: 'Yes, I think this is a great step forward',
      lang: 'en',
      mission: 'news',
      turnIndex: 0,
      usedReplyIds: [],
      inputMode: 'voice',
      speechTelemetry: {
        avgConfidence: 95,
        wpm: 124,
        durationSec: 3.8,
        source: 'native-ios',
        segments: [
          { text: 'Yes,', confidence: 0.98, timestampSec: 0, durationSec: 0.3 },
          { text: 'I', confidence: 0.96, timestampSec: 0.35, durationSec: 0.2 },
          { text: 'think', confidence: 0.94, timestampSec: 0.6, durationSec: 0.3 },
          { text: 'this', confidence: 0.95, timestampSec: 0.95, durationSec: 0.25 },
          { text: 'is', confidence: 0.97, timestampSec: 1.25, durationSec: 0.2 },
          { text: 'great', confidence: 0.92, timestampSec: 1.5, durationSec: 0.4 },
        ],
      },
    });

    expect(res.pronScore).toBe(95);
    expect(res.wpm).toBe(124);
    expect(res.wordChips?.length).toBe(6);
    expect(res.qualityBadge).toBe('Harika');
  });

  it('answers learner questions directly in-character instead of ignoring them', () => {
    const cafeQ = evaluateCoachTurn({
      learnerText: 'How much is it?',
      lang: 'en',
      mission: 'cafe',
      turnIndex: 1,
      usedReplyIds: [],
      inputMode: 'text',
    });
    expect(cafeQ.reply).toMatch(/\$5\.25|card/i);

    const airQ = evaluateCoachTurn({
      learnerText: 'Could I get a window seat?',
      lang: 'en',
      mission: 'airport',
      turnIndex: 0,
      usedReplyIds: [],
      inputMode: 'text',
    });
    expect(airQ.reply).toMatch(/14A|window/i);
  });

  it('catches Turkish L1 interference mistakes and Turkish code-switching', () => {
    const grammar = evaluateCoachTurn({
      learnerText: 'I am agree with that and I go to home early.',
      lang: 'en',
      mission: 'free',
      turnIndex: 0,
      usedReplyIds: [],
      inputMode: 'text',
    });
    expect(grammar.qualityBadge).toBe('İpucu');
    expect(grammar.naturalUpgrade).toBe('I totally agree');
    expect(grammar.feedbackTr).toContain('Agree');

    const trSwitch = evaluateCoachTurn({
      learnerText: 'Kahve istiyorum',
      lang: 'en',
      mission: 'cafe',
      turnIndex: 0,
      usedReplyIds: [],
      inputMode: 'text',
    });
    expect(trSwitch.reply.toLowerCase()).toContain('coffee');
    expect(trSwitch.naturalUpgrade).toBeTruthy();
  });

  it('supports all 6 missions across all 4 languages cleanly', () => {
    const langs: LangCode[] = ['en', 'es', 'de', 'ja'];
    const missions: MissionKey[] = COACH_MISSIONS.map((m) => m.id);

    for (const lang of langs) {
      for (const mission of missions) {
        const starter = buildMissionStarter(mission, lang, 'Test Headline');
        expect(starter.text.length).toBeGreaterThan(5);
        expect(starter.textTr.length).toBeGreaterThan(5);
        expect(starter.hints.length).toBeGreaterThanOrEqual(2);

        const turn = evaluateCoachTurn({
          learnerText: starter.hints[0],
          lang,
          mission,
          turnIndex: 0,
          usedReplyIds: [],
          inputMode: 'text',
        });
        expect(turn.reply.length).toBeGreaterThan(5);
        expect(turn.replyTr.length).toBeGreaterThan(5);
        expect(turn.nextHints.length).toBeGreaterThanOrEqual(2);
      }
    }
  });
});
