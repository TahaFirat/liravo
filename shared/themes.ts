import type { LangCode, LangMeta, ThemeId, ThemeTokens } from './types.js';

/**
 * Exact design tokens from 01_design_assets/design_tokens.json
 * and 05_ux_and_ios_guidelines/ios_liquid_glass_navbar_ve_tipografi.md
 * WCAG AAA >= 7:1 contrast target, min body 15px, min weight 500.
 */
export const THEMES: Record<ThemeId, ThemeTokens> = {
  paper: {
    id: 'paper',
    label: 'Kâğıt',
    subtitle: 'Sıcak alabaster dinginlik ve yumuşak derinlik',
    dark: false,
    bg: '#F7F5F0',
    surface: '#ECE8DF',
    card: '#FFFFFF',
    border: 'rgba(24, 22, 19, 0.075)',
    ink: '#161513',
    mute: '#635E56',
    accent: '#C24D27',
    accentSoft: 'rgba(194, 77, 39, 0.11)',
    slider: 'rgba(194, 77, 39, 0.14)',
    accentInk: '#FFFFFF',
  },
  night: {
    id: 'night',
    label: 'Gece',
    subtitle: 'OLED derin karanlık, cam katmanlar ve nane ışığı',
    dark: true,
    bg: '#080A0F',
    surface: '#141821',
    card: '#1A1F2B',
    border: 'rgba(255, 255, 255, 0.09)',
    ink: '#F8FAFC',
    mute: '#9AA5B8',
    accent: '#34D399',
    accentSoft: 'rgba(52, 211, 153, 0.15)',
    slider: 'rgba(52, 211, 153, 0.2)',
    accentInk: '#07110D',
  },
  swiss: {
    id: 'swiss',
    label: 'İsviçre',
    subtitle: 'Endüstriyel hassasiyet ve keskin kontrast',
    dark: false,
    bg: '#F3F4F6',
    surface: '#E5E7EB',
    card: '#FFFFFF',
    border: 'rgba(17, 24, 39, 0.075)',
    ink: '#0F172A',
    mute: '#5B6472',
    accent: '#E04413',
    accentSoft: 'rgba(224, 68, 19, 0.11)',
    slider: 'rgba(224, 68, 19, 0.14)',
    accentInk: '#FFFFFF',
  },
  botanic: {
    id: 'botanic',
    label: 'Botanik',
    subtitle: 'Adaçayı zemini, derin çam yeşili ve dingin odak',
    dark: false,
    bg: '#F2F6F2',
    surface: '#E4ECE5',
    card: '#FFFFFF',
    border: 'rgba(20, 44, 36, 0.075)',
    ink: '#132A22',
    mute: '#50645B',
    accent: '#0E7A6D',
    accentSoft: 'rgba(14, 122, 109, 0.11)',
    slider: 'rgba(14, 122, 109, 0.15)',
    accentInk: '#FFFFFF',
  },
};

export const IOS_LIQUID_GLASS = {
  containerRadiusPx: 999,
  horizontalMarginPx: 14,
  bottomOffsetPx: 16,
  blurPx: 24,
  saturatePct: 190,
  lightBg: 'rgba(255, 255, 255, 0.72)',
  lightBorder: 'rgba(255, 255, 255, 0.85)',
  darkBg: 'rgba(20, 24, 34, 0.72)',
  darkBorder: 'rgba(255, 255, 255, 0.16)',
  springCurve: 'cubic-bezier(0.32, 0.72, 0, 1)',
  durationMs: 360,
} as const;

export const LANG_META: Record<LangCode, LangMeta> = {
  en: {
    code: 'en',
    shortLabel: 'EN',
    nameTr: 'İngilizce',
    nativeName: 'English',
    speechLocale: 'en-US',
    recognitionLocale: 'en-US',
  },
  es: {
    code: 'es',
    shortLabel: 'ES',
    nameTr: 'İspanyolca',
    nativeName: 'Español',
    speechLocale: 'es-ES',
    recognitionLocale: 'es-ES',
  },
  de: {
    code: 'de',
    shortLabel: 'DE',
    nameTr: 'Almanca',
    nativeName: 'Deutsch',
    speechLocale: 'de-DE',
    recognitionLocale: 'de-DE',
  },
  ja: {
    code: 'ja',
    shortLabel: 'JA',
    nameTr: 'Japonca',
    nativeName: '日本語',
    speechLocale: 'ja-JP',
    recognitionLocale: 'ja-JP',
  },
};

export const CAMBRIDGE_CEFR_HOURS = [
  { level: 'A1' as const, minHours: 0, targetHours: 100, label: 'A1 · Başlangıç (90–100 sa)' },
  { level: 'A2' as const, minHours: 100, targetHours: 200, label: 'A2 · Günlük Yaşam (180–200 sa)' },
  { level: 'B1' as const, minHours: 200, targetHours: 400, label: 'B1 · Bağımsız (350–400 sa)' },
  { level: 'B2' as const, minHours: 400, targetHours: 600, label: 'B2 · Akıcı (500–600 sa)' },
];
