import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { getVoiceProfile, normalizeVoicePreset, VOICE_PROFILES } from '../shared/voices.js';

const FORBIDDEN_VOICE_TERMS = [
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
  'sıcak erkek',
  'derin erkek',
  'akıcı kadın',
  'samimi kadın',
  'erkek',
  'kadın',
];

describe('4 Distinct Neutral Voices & Safe-Area Layout Guard (v1.4.0)', () => {
  it('exposes exactly 4 distinct voice profiles with zero personal names and zero awkward labels', () => {
    expect(VOICE_PROFILES).toHaveLength(4);

    const tones = new Set(VOICE_PROFILES.map((v) => v.toneCode));
    expect(tones.size).toBe(4);

    for (const profile of VOICE_PROFILES) {
      const combined = `${profile.id} ${profile.shortLabel} ${profile.label} ${profile.subtitleTr}`.toLowerCase();
      for (const banned of FORBIDDEN_VOICE_TERMS) {
        expect(combined).not.toContain(banned);
      }
      expect(profile.label).toMatch(/^Ses [1-4]$/);
    }
  });

  it('migrates legacy voice preset IDs transparently', () => {
    expect(normalizeVoicePreset('george')).toBe('voice_1');
    expect(normalizeVoicePreset('andrew')).toBe('voice_2');
    expect(normalizeVoicePreset('michael')).toBe('voice_3');
    expect(normalizeVoicePreset('brian')).toBe('voice_4');
    expect(getVoiceProfile('voice_2').label).toBe('Ses 2');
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
