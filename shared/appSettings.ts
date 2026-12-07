import type { CefrLevel } from './types.js';

export type FontScaleId = 'sm' | 'md' | 'lg';
export type CoachCadenceMode = 'natural' | 'guided';
export type CoachCorrectionMode = 'balanced' | 'minimal';

export interface AppSettings {
  defaultRate: number; // 0.8 | 0.9 | 1.0 | 1.15
  fontScale: FontScaleId;
  autoAdvance: boolean;
  showTranslations: boolean;
  autoSendVoice: boolean;
  coachCadence: CoachCadenceMode;
  coachCorrection: CoachCorrectionMode;
  hapticsEnabled: boolean;
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  defaultRate: 0.98,
  fontScale: 'md',
  autoAdvance: true,
  showTranslations: true,
  autoSendVoice: true,
  coachCadence: 'natural',
  coachCorrection: 'balanced',
  hapticsEnabled: true,
};

export const LS_APP_SETTINGS_KEY = 'liravo_app_settings_v1';

export function loadAppSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(LS_APP_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_APP_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      defaultRate:
        typeof parsed.defaultRate === 'number' && parsed.defaultRate >= 0.75 && parsed.defaultRate <= 1.25
          ? parsed.defaultRate
          : DEFAULT_APP_SETTINGS.defaultRate,
      fontScale: parsed.fontScale === 'sm' || parsed.fontScale === 'lg' ? parsed.fontScale : 'md',
      autoAdvance: typeof parsed.autoAdvance === 'boolean' ? parsed.autoAdvance : true,
      showTranslations: typeof parsed.showTranslations === 'boolean' ? parsed.showTranslations : true,
      autoSendVoice: typeof parsed.autoSendVoice === 'boolean' ? parsed.autoSendVoice : true,
      coachCadence: parsed.coachCadence === 'guided' ? 'guided' : 'natural',
      coachCorrection: parsed.coachCorrection === 'minimal' ? 'minimal' : 'balanced',
      hapticsEnabled: typeof parsed.hapticsEnabled === 'boolean' ? parsed.hapticsEnabled : true,
    };
  } catch {
    return { ...DEFAULT_APP_SETTINGS };
  }
}

export function saveAppSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(LS_APP_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage quota errors
  }
}

export const DAILY_GOAL_OPTIONS = [5, 10, 15, 20, 30] as const;
export const SPEED_OPTIONS = [
  { value: 0.8, label: '0.8x' },
  { value: 0.9, label: '0.9x' },
  { value: 0.98, label: '1.0x' },
  { value: 1.15, label: '1.15x' },
] as const;
export const CEFR_OPTIONS: readonly CefrLevel[] = ['A1', 'A2', 'B1', 'B2'] as const;
