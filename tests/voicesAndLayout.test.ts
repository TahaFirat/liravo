import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { getVoiceProfile, normalizeVoicePreset, VOICE_PROFILES } from '../shared/voices.js';

const FORBIDDEN_PERSONAL_NAMES = [
  'george',
  'andrew',
  'michael',
  'brian',
  'david',
  'selim',
  'mert',
  'kerem',
  'demir',
  'kaan',
  'elif',
  'emre',
  'zeynep',
];

describe('4 Distinct Nameless Voices & Safe-Area Layout Guard (v1.3.0)', () => {
  it('exposes exactly 4 distinct voice profiles (2 Male + 2 Female) with zero personal names', () => {
    expect(VOICE_PROFILES).toHaveLength(4);

    const sids = new Set(VOICE_PROFILES.map((v) => v.supertonicSid));
    expect(sids.size).toBe(4);

    const males = VOICE_PROFILES.filter((v) => v.gender === 'male');
    const females = VOICE_PROFILES.filter((v) => v.gender === 'female');
    expect(males).toHaveLength(2);
    expect(females).toHaveLength(2);

    for (const profile of VOICE_PROFILES) {
      const combined = `${profile.id} ${profile.shortLabel} ${profile.label} ${profile.subtitleTr} ${profile.previewTr}`.toLowerCase();
      for (const banned of FORBIDDEN_PERSONAL_NAMES) {
        expect(combined).not.toContain(banned);
      }
    }
  });

  it('migrates legacy voice preset IDs transparently', () => {
    expect(normalizeVoicePreset('george')).toBe('voice_1');
    expect(normalizeVoicePreset('andrew')).toBe('voice_2');
    expect(normalizeVoicePreset('michael')).toBe('voice_3');
    expect(normalizeVoicePreset('brian')).toBe('voice_4');
    expect(getVoiceProfile('voice_3').gender).toBe('female');
    expect(getVoiceProfile('unknown').id).toBe('voice_1');
  });

  it('protects iOS safe-area top/bottom and prevents WKWebView auto-zoom on inputs', () => {
    const css = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8');
    expect(css).toContain('max(var(--native-safe-top, 0px), env(safe-area-inset-top, 0px))');
    expect(css).toContain('max(var(--native-safe-bottom, 0px), env(safe-area-inset-bottom, 0px))');
    expect(css).toContain('font-size: 16px');
    expect(css).toContain('--keyboard-height');

    const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
    expect(html).toContain('viewport-fit=cover');
    expect(html).toContain('maximum-scale=1.0');
  });
});
