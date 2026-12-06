import { useCallback, useEffect, useRef, useState } from 'react';
import {
  cancelWebSpeech,
  isNativeApp,
  nativeSpeakSteps,
  nativeStopAudio,
  webSpeakSteps,
} from '../native/liravoNative.js';

import type { VoicePreset } from '../../shared/voices.js';
export type { VoicePreset } from '../../shared/voices.js';

export interface StitchedStep {
  text: string;
  lang: string;
  pauseAfterMs?: number;
}

export interface MediaSessionInfo {
  title: string;
  artist: string;
  artworkUrl?: string;
  onPlay?: () => void;
  onPause?: () => void;
  onPrev?: () => void;
  onNext?: () => void;
}

function buildSingleTtsUrl(text: string, lang: string, voice: VoicePreset, rate: number): string {
  const clamped = Math.max(0.75, Math.min(1.25, rate));
  const params = new URLSearchParams({
    text,
    lang,
    voice,
    rate: clamped.toFixed(2),
  });
  return `/api/tts?${params.toString()}`;
}

function buildSegmentKey(steps: StitchedStep[], voice: VoicePreset, rate: number): string {
  return `seg|${voice}|${rate.toFixed(2)}|${JSON.stringify(steps)}`;
}

/**
 * Production Background-Safe Audio Engine:
 * - Dual HTMLAudioElement Ping-Pong Buffer (`playerA` / `playerB`) for 0ms gapless track handoff.
 * - Stitched Server MP3 Segments (`[English + silence + Native Turkish + silence]` in ONE file) ->
 *   ZERO setTimeout pauses -> 100% immune to background tab throttling!
 * - Real AbortController cancellation for stale prefetches when switching voice or story.
 * - OS Media Session API (`navigator.mediaSession`) for lock screen & headphone hardware controls.
 */
export function useNaturalAudio(voicePreset: VoicePreset) {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [loadingAudio, setLoadingAudio] = useState(false);
  const [ambientOn, setAmbientOn] = useState(false);

  const playerARef = useRef<HTMLAudioElement | null>(null);
  const playerBRef = useRef<HTMLAudioElement | null>(null);
  const activeSlotRef = useRef<'A' | 'B'>('A');

  const blobCacheRef = useRef<Map<string, string>>(new Map());
  const pendingFetchRef = useRef<Map<string, Promise<string>>>(new Map());
  const prefetchControllersRef = useRef<Set<AbortController>>(new Set());
  const activeFetchAbortRef = useRef<AbortController | null>(null);
  const playbackTokenRef = useRef(0);

  // Ambient Web Audio warm pad nodes
  const audioCtxRef = useRef<AudioContext | null>(null);
  const ambientGainRef = useRef<GainNode | null>(null);
  const ambientOscsRef = useRef<OscillatorNode[]>([]);

  const ensurePlayers = () => {
    if (!playerARef.current) {
      playerARef.current = new Audio();
      playerARef.current.preload = 'auto';
    }
    if (!playerBRef.current) {
      playerBRef.current = new Audio();
      playerBRef.current.preload = 'auto';
    }
    return {
      active: activeSlotRef.current === 'A' ? playerARef.current : playerBRef.current,
      standby: activeSlotRef.current === 'A' ? playerBRef.current : playerARef.current,
    };
  };

  const abortPrefetches = useCallback(() => {
    prefetchControllersRef.current.forEach((ctrl) => {
      try {
        ctrl.abort();
      } catch {
        // ignore
      }
    });
    prefetchControllersRef.current.clear();
  }, []);

  const clearStandbyBuffer = useCallback(() => {
    const { standby } = ensurePlayers();
    standby.pause();
    standby.onended = null;
    standby.onerror = null;
    if (standby.src) {
      standby.removeAttribute('src');
      standby.load();
    }
  }, []);

  // When voice changes, cancel stale background prefetches and flush standby audio so old voice never replays!
  useEffect(() => {
    abortPrefetches();
    clearStandbyBuffer();
  }, [voicePreset, abortPrefetches, clearStandbyBuffer]);

  const fetchSingleUrl = useCallback(
    async (
      text: string,
      lang: string,
      rate: number,
      overrideVoice?: VoicePreset,
      signal?: AbortSignal
    ): Promise<string> => {
      const url = buildSingleTtsUrl(text, lang, overrideVoice ?? voicePreset, rate);
      const cached = blobCacheRef.current.get(url);
      if (cached) return cached;

      const inflight = pendingFetchRef.current.get(url);
      if (inflight) return inflight;

      const p = (async () => {
        try {
          const res = await fetch(url, { signal });
          if (!res.ok) throw new Error(`TTS HTTP ${res.status}`);
          const blob = await res.blob();
          const objUrl = URL.createObjectURL(blob);
          blobCacheRef.current.set(url, objUrl);
          return objUrl;
        } finally {
          pendingFetchRef.current.delete(url);
        }
      })();
      pendingFetchRef.current.set(url, p);
      return p;
    },
    [voicePreset]
  );

  const fetchStitchedSegmentUrl = useCallback(
    async (
      steps: StitchedStep[],
      rate: number,
      overrideVoice?: VoicePreset,
      signal?: AbortSignal,
      priority: 'high' | 'low' = 'high'
    ): Promise<string> => {
      const targetVoice = overrideVoice ?? voicePreset;
      const key = buildSegmentKey(steps, targetVoice, rate);
      const cached = blobCacheRef.current.get(key);
      if (cached) return cached;

      const inflight = pendingFetchRef.current.get(key);
      if (inflight) return inflight;

      const p = (async () => {
        try {
          const res = await fetch('/api/tts/segment', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ steps, voice: targetVoice, rate, priority }),
            signal,
          });
          if (!res.ok) throw new Error(`Segment TTS HTTP ${res.status}`);
          const blob = await res.blob();
          const objUrl = URL.createObjectURL(blob);
          blobCacheRef.current.set(key, objUrl);
          return objUrl;
        } finally {
          pendingFetchRef.current.delete(key);
        }
      })();
      pendingFetchRef.current.set(key, p);
      return p;
    },
    [voicePreset]
  );

  const prefetchStitchedSegment = useCallback(
    (steps: StitchedStep[], rate = 0.98, primeStandby = false) => {
      if (steps.length === 0 || isNativeApp()) return;
      const ctrl = new AbortController();
      prefetchControllersRef.current.add(ctrl);
      const snapshotVoice = voicePreset;

      fetchStitchedSegmentUrl(steps, rate, snapshotVoice, ctrl.signal, 'low')
        .then((objUrl) => {
          if (ctrl.signal.aborted) return;
          if (primeStandby) {
            const { standby } = ensurePlayers();
            if (standby.src !== objUrl) {
              standby.src = objUrl;
              standby.load();
            }
          }
        })
        .catch(() => undefined)
        .finally(() => {
          prefetchControllersRef.current.delete(ctrl);
        });
    },
    [fetchStitchedSegmentUrl, voicePreset]
  );

  const warmServerSegments = useCallback(
    (segmentBatch: StitchedStep[][], rate = 0.98) => {
      if (segmentBatch.length === 0 || isNativeApp()) return;
      fetch('/api/tts/warm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ segments: segmentBatch.slice(0, 2), voice: voicePreset, rate }),
      }).catch(() => undefined);
    },
    [voicePreset]
  );

  const updateMediaSession = useCallback((info: MediaSessionInfo, playingState: boolean) => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: info.title,
        artist: info.artist,
        album: 'Liravo',
        artwork: info.artworkUrl
          ? [{ src: info.artworkUrl, sizes: '512x512', type: 'image/jpeg' }]
          : [],
      });
      navigator.mediaSession.playbackState = playingState ? 'playing' : 'paused';
      navigator.mediaSession.setActionHandler('play', info.onPlay ?? null);
      navigator.mediaSession.setActionHandler('pause', info.onPause ?? null);
      navigator.mediaSession.setActionHandler('previoustrack', info.onPrev ?? null);
      navigator.mediaSession.setActionHandler('nexttrack', info.onNext ?? null);
    } catch {
      // ignore unsupported MediaSession handlers
    }
  }, []);

  const stop = useCallback(() => {
    playbackTokenRef.current += 1;
    if (activeFetchAbortRef.current) {
      try {
        activeFetchAbortRef.current.abort();
      } catch {
        // ignore
      }
      activeFetchAbortRef.current = null;
    }
    nativeStopAudio();
    cancelWebSpeech();
    [playerARef.current, playerBRef.current].forEach((el) => {
      if (el) {
        el.pause();
        try {
          el.currentTime = 0;
        } catch {
          // ignore if no media loaded
        }
        el.onended = null;
        el.onerror = null;
      }
    });
    if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
      try {
        navigator.mediaSession.playbackState = 'paused';
      } catch {
        // ignore
      }
    }
    setIsSpeaking(false);
    setLoadingAudio(false);
  }, []);

  const playElement = (el: HTMLAudioElement, objUrl: string, token: number): Promise<boolean> => {
    return new Promise<boolean>((resolve) => {
      if (token !== playbackTokenRef.current) {
        resolve(false);
        return;
      }

      if (el.src !== objUrl) {
        el.src = objUrl;
      } else {
        try {
          el.currentTime = 0;
        } catch {
          // ignore
        }
      }

      let settled = false;
      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        el.onended = null;
        el.onerror = null;
        if (token === playbackTokenRef.current) setIsSpeaking(false);
        resolve(ok);
      };

      el.onended = () => finish(token === playbackTokenRef.current);
      el.onerror = () => finish(false);

      el.play()
        .then(() => {
          if (token !== playbackTokenRef.current) {
            el.pause();
            finish(false);
          } else {
            setIsSpeaking(true);
          }
        })
        .catch(() => finish(false));
    });
  };

  /**
   * Plays a single short clip (word pronunciation, chat turn).
   */
  const playClip = useCallback(
    async (text: string, lang: string, rate = 0.98, overrideVoice?: VoicePreset): Promise<boolean> => {
      const token = ++playbackTokenRef.current;
      if (!text.trim()) return false;

      if (activeFetchAbortRef.current) {
        try {
          activeFetchAbortRef.current.abort();
        } catch {
          // ignore
        }
      }
      const ctrl = new AbortController();
      activeFetchAbortRef.current = ctrl;

      const { active, standby } = ensurePlayers();
      active.pause();
      active.onended = null;
      standby.pause();
      standby.onended = null;

      if (isNativeApp()) {
        setLoadingAudio(false);
        setIsSpeaking(true);
        try {
          const ok = await nativeSpeakSteps([{ text, lang }], overrideVoice ?? voicePreset, rate);
          if (token === playbackTokenRef.current) setIsSpeaking(false);
          return ok && token === playbackTokenRef.current;
        } catch {
          if (token === playbackTokenRef.current) setIsSpeaking(false);
          return false;
        }
      }

      setLoadingAudio(true);
      try {
        const objUrl = await fetchSingleUrl(text, lang, rate, overrideVoice, ctrl.signal);
        if (token !== playbackTokenRef.current) return false;
        setLoadingAudio(false);
        return await playElement(active, objUrl, token);
      } catch {
        if (token !== playbackTokenRef.current) return false;
        setLoadingAudio(false);
        setIsSpeaking(true);
        const fallbackOk = await webSpeakSteps([{ text, lang }], rate);
        if (token === playbackTokenRef.current) setIsSpeaking(false);
        return fallbackOk && token === playbackTokenRef.current;
      } finally {
        if (activeFetchAbortRef.current === ctrl) activeFetchAbortRef.current = null;
      }
    },
    [fetchSingleUrl, voicePreset]
  );

  /**
   * Plays a stitched bilingual segment on the pre-warmed Ping-Pong player.
   * Immediately swaps active/standby slots for gapless background playback.
   */
  const playStitchedSegment = useCallback(
    async (
      steps: StitchedStep[],
      rate = 0.98,
      nextStepsToPrime?: StitchedStep[],
      overrideVoice?: VoicePreset
    ): Promise<boolean> => {
      const token = ++playbackTokenRef.current;
      if (steps.length === 0) return false;

      if (activeFetchAbortRef.current) {
        try {
          activeFetchAbortRef.current.abort();
        } catch {
          // ignore
        }
      }
      const ctrl = new AbortController();
      activeFetchAbortRef.current = ctrl;

      const { active, standby } = ensurePlayers();
      const targetVoice = overrideVoice ?? voicePreset;

      if (isNativeApp()) {
        setLoadingAudio(false);
        setIsSpeaking(true);
        try {
          const ok = await nativeSpeakSteps(steps, targetVoice, rate);
          if (token === playbackTokenRef.current) setIsSpeaking(false);
          return ok && token === playbackTokenRef.current;
        } catch {
          if (token === playbackTokenRef.current) setIsSpeaking(false);
          return false;
        }
      }

      const key = buildSegmentKey(steps, targetVoice, rate);
      const alreadyCached = blobCacheRef.current.has(key);

      if (!alreadyCached) setLoadingAudio(true);

      try {
        const objUrl = await fetchStitchedSegmentUrl(steps, rate, targetVoice, ctrl.signal, 'high');
        if (token !== playbackTokenRef.current) return false;
        setLoadingAudio(false);

        // If standby already buffered this exact URL, swap slots for 0ms instant start!
        let targetEl = active;
        if (standby.src === objUrl) {
          active.pause();
          active.onended = null;
          activeSlotRef.current = activeSlotRef.current === 'A' ? 'B' : 'A';
          targetEl = standby;
        } else {
          active.pause();
          active.onended = null;
          standby.pause();
          standby.onended = null;
        }

        // Prime the NEXT segment into the opposite standby player while this one plays!
        if (nextStepsToPrime && nextStepsToPrime.length > 0 && !overrideVoice) {
          prefetchStitchedSegment(nextStepsToPrime, rate, true);
        }

        return await playElement(targetEl, objUrl, token);
      } catch {
        if (token !== playbackTokenRef.current) return false;
        setLoadingAudio(false);
        setIsSpeaking(true);
        const fallbackOk = await webSpeakSteps(steps, rate);
        if (token === playbackTokenRef.current) setIsSpeaking(false);
        return fallbackOk && token === playbackTokenRef.current;
      } finally {
        if (activeFetchAbortRef.current === ctrl) activeFetchAbortRef.current = null;
      }
    },
    [fetchStitchedSegmentUrl, prefetchStitchedSegment, voicePreset]
  );

  const toggleAmbient = useCallback(
    (forceState?: boolean) => {
      const next = typeof forceState === 'boolean' ? forceState : !ambientOn;
      if (!next) {
        if (ambientGainRef.current && audioCtxRef.current) {
          try {
            ambientGainRef.current.gain.exponentialRampToValueAtTime(
              0.0001,
              audioCtxRef.current.currentTime + 0.5
            );
          } catch {
            // ignore
          }
        }
        window.setTimeout(() => {
          ambientOscsRef.current.forEach((o) => {
            try {
              o.stop();
            } catch {
              // ignore
            }
          });
          ambientOscsRef.current = [];
        }, 550);
        setAmbientOn(false);
        return;
      }

      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!audioCtxRef.current) audioCtxRef.current = new AudioCtx();
        const ctx = audioCtxRef.current;
        if (ctx.state === 'suspended') ctx.resume().catch(() => undefined);

        const master = ctx.createGain();
        master.gain.setValueAtTime(0.0001, ctx.currentTime);
        master.gain.exponentialRampToValueAtTime(0.02, ctx.currentTime + 1.2);

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(420, ctx.currentTime);
        filter.connect(master);
        master.connect(ctx.destination);

        const freqs = [174.61, 220.0, 261.63, 329.63];
        ambientOscsRef.current = freqs.map((f, idx) => {
          const osc = ctx.createOscillator();
          osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
          osc.frequency.setValueAtTime(f, ctx.currentTime);
          osc.detune.setValueAtTime((idx - 1.5) * 4, ctx.currentTime);
          osc.connect(filter);
          osc.start();
          return osc;
        });
        ambientGainRef.current = master;
        setAmbientOn(true);
      } catch {
        setAmbientOn(false);
      }
    },
    [ambientOn]
  );

  useEffect(() => {
    return () => {
      abortPrefetches();
      stop();
      ambientOscsRef.current.forEach((o) => {
        try {
          o.stop();
        } catch {
          // ignore
        }
      });
      blobCacheRef.current.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [stop, abortPrefetches]);

  return {
    playClip,
    playStitchedSegment,
    prefetchStitchedSegment,
    warmServerSegments,
    updateMediaSession,
    stop,
    abortPrefetches,
    isSpeaking,
    loadingAudio,
    ambientOn,
    toggleAmbient,
  };
}
