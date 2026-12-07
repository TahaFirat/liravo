/**
 * Clean, neutral, professional Voice Profile Catalog for Liravo v1.4.0+.
 * - Zero personal names (no George, Andrew, Michael, Brian, David, Selim, Mert, Kerem, etc.).
 * - Zero awkward gender adjectives (no "Sıcak Erkek", "Samimi Kadın", etc.).
 * - 4 distinct studio voice tones: Ses 1..Ses 4.
 */

export type VoicePreset = 'voice_1' | 'voice_2' | 'voice_3' | 'voice_4';

export interface VoiceProfile {
  id: VoicePreset;
  shortLabel: string;
  label: string;
  subtitleTr: string;
  toneCode: 'A' | 'B' | 'C' | 'D';
  previewTr: string;
}

export const VOICE_PROFILES: readonly VoiceProfile[] = [
  {
    id: 'voice_1',
    shortLabel: 'Ses 1',
    label: 'Ses 1',
    subtitleTr: 'Klasik Ton',
    toneCode: 'A',
    previewTr: 'Merhaba, bugün yeni hikâyeni birlikte dinleyelim.',
  },
  {
    id: 'voice_2',
    shortLabel: 'Ses 2',
    label: 'Ses 2',
    subtitleTr: 'Berrak Ton',
    toneCode: 'B',
    previewTr: 'Günün öne çıkan haberleri ve Türkçe anlatımı hazır.',
  },
  {
    id: 'voice_3',
    shortLabel: 'Ses 3',
    label: 'Ses 3',
    subtitleTr: 'Derin Ton',
    toneCode: 'C',
    previewTr: 'Her gün kısa bir okuma rutini dil becerini hızla geliştirir.',
  },
  {
    id: 'voice_4',
    shortLabel: 'Ses 4',
    label: 'Ses 4',
    subtitleTr: 'Sakin Ton',
    toneCode: 'D',
    previewTr: 'Kendi hızında dinle, kelimelere dokun ve kolayca öğren.',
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
