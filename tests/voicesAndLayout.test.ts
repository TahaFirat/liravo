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

  it('generates valid Sherpa-ONNX Kokoro metadata, tokens.txt space syntax, and 4 distinct blended voices', async () => {
    const bundlerPath = '../scripts/bundle_ci_turkish_tts.mjs';
    const bundler = (await import(/* @vite-ignore */ bundlerPath)) as {
      buildOnnxMetadataPropsBuffer: (entries: Record<string, string>) => Buffer;
      buildSherpaKokoroTokensTxt: (vocab: Record<string, number>) => string;
      blendVoiceBuffers: (a: Buffer, b: Buffer, alpha: number) => Buffer;
    };

    const metaBuf = bundler.buildOnnxMetadataPropsBuffer({
      sample_rate: '24000',
      n_speakers: '4',
      style_dim: '510,1,256',
      version: '2',
    });
    expect(metaBuf[0]).toBe(0x72); // ModelProto.metadata_props field 14 wire type 2
    const metaStr = metaBuf.toString('utf8');
    expect(metaStr).toContain('sample_rate');
    expect(metaStr).toContain('24000');
    expect(metaStr).toContain('style_dim');
    expect(metaStr).toContain('510,1,256');
    expect(metaStr).toContain('n_speakers');

    const tokensTxt = bundler.buildSherpaKokoroTokensTxt({
      ' ': 16,
      a: 43,
      'ʧ': 133,
      'ʤ': 82,
      'ˈ': 156,
    });
    expect(tokensTxt).toContain('  16\n');
    expect(tokensTxt).toContain('a 43\n');
    expect(tokensTxt).toContain('ʧ 133\n');
    expect(tokensTxt).toContain('ˈ 156\n');

    const a = Buffer.alloc(16);
    const b = Buffer.alloc(16);
    for (let i = 0; i < 4; i += 1) {
      a.writeFloatLE(1.0, i * 4);
      b.writeFloatLE(-1.0, i * 4);
    }
    const mixed = bundler.blendVoiceBuffers(a, b, 0.85);
    expect(mixed.readFloatLE(0)).toBeCloseTo(0.7, 5);
    expect(Buffer.compare(a, mixed)).not.toBe(0);
    expect(Buffer.compare(b, mixed)).not.toBe(0);

    const swift = fs.readFileSync(path.resolve(process.cwd(), 'ios/App/App/CapacitorView.swift'), 'utf8');
    expect(swift).toContain('import Network');
    expect(swift).toContain('NWProtocolWebSocket.Options()');
    expect(swift).toContain('en-US-BrianMultilingualNeural');
    expect(swift).toContain('en-US-EmmaMultilingualNeural');
    expect(swift).toContain('en-AU-WilliamMultilingualNeural');
    expect(swift).toContain('en-US-AvaMultilingualNeural');
    expect(swift).not.toContain('"-7Hz"');
    expect(swift).not.toContain('"-6Hz"');
    expect(swift).not.toContain('case .failed, .waiting:');
    expect(swift).toContain('sherpaOnnxOfflineTtsKokoroModelConfig');
    expect(swift).toContain('CanoraOfflineTurkishEngine');
    expect(swift).toContain('CanoraTurkishPhonemizer');
    expect(swift).toContain('"engine": engineName');
  });
});
