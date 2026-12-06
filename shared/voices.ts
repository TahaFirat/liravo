/**
 * Unified, personal-name-free Voice Profile Catalog for Liravo v1.3.0+.
 * - Zero personal names (no George, Andrew, Michael, Brian, David, Selim, Mert, Kerem, etc.).
 * - 4 genuinely distinct natural voices (2 Male + 2 Female), mapped to Supertonic-3 on-device
 *   speaker IDs (`M1=5`, `M2=6`, `F1=0`, `F2=1`) and corresponding Edge Neural voices.
 */

export type VoicePreset = 'voice_1' | 'voice_2' | 'voice_3' | 'voice_4';

export interface VoiceProfile {
  id: VoicePreset;
  shortLabel: string;
  label: string;
  subtitleTr: string;
  gender: 'male' | 'female';
  /** Speaker ID in `sherpa-onnx-supertonic-3-tts-int8` (`voice.bin` sorted: F1..F5=0..4, M1..M5=5..9) */
  supertonicSid: number;
  previewTr: string;
}

export const VOICE_PROFILES: readonly VoiceProfile[] = [
  {
    id: 'voice_1',
    shortLabel: 'Ses 1',
    label: 'Ses 1 · Sıcak Erkek',
    subtitleTr: 'Doğal & Dengeli',
    gender: 'male',
    supertonicSid: 5, // M1
    previewTr: 'Merhaba, bugün yeni hikâyeni birlikte dinleyelim.',
  },
  {
    id: 'voice_2',
    shortLabel: 'Ses 2',
    label: 'Ses 2 · Derin Erkek',
    subtitleTr: 'Stüdyo & Spiker',
    gender: 'male',
    supertonicSid: 6, // M2
    previewTr: 'Günün öne çıkan haberleri ve doğal anlatımı hazır.',
  },
  {
    id: 'voice_3',
    shortLabel: 'Ses 3',
    label: 'Ses 3 · Akıcı Kadın',
    subtitleTr: 'Net & Canlı',
    gender: 'female',
    supertonicSid: 0, // F1
    previewTr: 'Her gün on beş dakikalık dinleme dil kulağını hızla geliştirir.',
  },
  {
    id: 'voice_4',
    shortLabel: 'Ses 4',
    label: 'Ses 4 · Samimi Kadın',
    subtitleTr: 'Sıcak & Rahat',
    gender: 'female',
    supertonicSid: 1, // F2
    previewTr: 'Rahatla, kendi hızında oku ve yeni kalıpları kolayca keşfet.',
  },
] as const;

const LEGACY_VOICE_MAP: Record<string, VoicePreset> = {
  voice_1: 'voice_1',
  voice_2: 'voice_2',
  voice_3: 'voice_3',
  voice_4: 'voice_4',
  george: 'voice_1',
  andrew: 'voice_2',
  michael: 'voice_3',
  brian: 'voice_4',
};

export function normalizeVoicePreset(raw?: string | null): VoicePreset {
  if (!raw) return 'voice_1';
  const key = raw.trim().toLowerCase();
  return LEGACY_VOICE_MAP[key] ?? 'voice_1';
}

export function getVoiceProfile(id?: string | null): VoiceProfile {
  const normalized = normalizeVoicePreset(id);
  return VOICE_PROFILES.find((v) => v.id === normalized) ?? VOICE_PROFILES[0];
}
