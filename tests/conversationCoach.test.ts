import { describe, expect, it } from 'vitest';
import {
  buildMissionStarter,
  COACH_MISSIONS,
  evaluateCoachTurn,
  type MissionKey,
} from '../shared/conversationCoach.js';
import type { LangCode } from '../shared/types.js';

describe('Multi-Turn AI Conversation Coach & Relevance Analysis (v1.4.0)', () => {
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
    expect(res.pronScore).toBeUndefined();
    expect(res.analysis.relevanceStatus).toBe('partial');
    expect(res.qualityBadge).toBe('Kısmen Uygun');
    expect(res.replyTr.length).toBeGreaterThan(10);
    expect(res.nextHints.length).toBeGreaterThanOrEqual(2);
  });

  it('catches gibberish/nonsense and off-topic replies accurately', () => {
    const gibberish = evaluateCoachTurn({
      learnerText: 'asdfghjkl',
      lang: 'en',
      mission: 'cafe',
      turnIndex: 0,
      usedReplyIds: [],
      inputMode: 'text',
    });
    expect(gibberish.analysis.relevanceStatus).toBe('nonsense');
    expect(gibberish.qualityBadge).toBe('Anlaşılamadı');
    expect(gibberish.stageIndex).toBe(0);

    const offTopic = evaluateCoachTurn({
      learnerText: 'My purple elephant rides a submarine',
      lang: 'en',
      mission: 'cafe',
      lastCoachText: 'Would you like that hot or iced, and any milk preference?',
      turnIndex: 1,
      usedReplyIds: [],
      inputMode: 'text',
    });
    expect(offTopic.analysis.relevanceStatus).toBe('off_topic');
    expect(offTopic.qualityBadge).toBe('Konu Dışı');
    expect(offTopic.stageIndex).toBe(1);
  });

  it('avoids interrogation loops in natural cadence mode (does not end every turn with a question)', () => {
    const resTurn1 = evaluateCoachTurn({
      learnerText: 'I would like an iced oat latte medium size please.',
      lang: 'en',
      mission: 'cafe',
      turnIndex: 1,
      usedReplyIds: [],
      inputMode: 'text',
      cadenceMode: 'natural',
    });
    expect(resTurn1.analysis.relevanceStatus).toBe('appropriate');
    expect(resTurn1.reply.endsWith('?')).toBe(false);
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
    expect(res.analysis.relevanceStatus).toBe('appropriate');
    expect(res.qualityBadge).toBe('Tam Uygun');
  });

  it('answers learner questions directly in-character and catches Turkish L1 mistakes', () => {
    const cafeQ = evaluateCoachTurn({
      learnerText: 'How much is it?',
      lang: 'en',
      mission: 'cafe',
      turnIndex: 1,
      usedReplyIds: [],
      inputMode: 'text',
    });
    expect(cafeQ.reply).toMatch(/\$5\.25|card/i);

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
    expect(grammar.analysis.grammarOk).toBe(false);

    const pastFix = evaluateCoachTurn({
      learnerText: 'Yesterday I go to the park and see my friends.',
      lang: 'en',
      mission: 'free',
      turnIndex: 1,
      usedReplyIds: [],
      inputMode: 'text',
    });
    expect(pastFix.naturalUpgrade).toBe('Yesterday I went to the park and saw my friends.');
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
