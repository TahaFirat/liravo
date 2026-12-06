import { useCallback, useEffect, useRef, useState } from 'react';
import type { LangCode } from '../../shared/types.js';
import { LANG_META } from '../../shared/themes.js';
import {
  isNativeApp,
  nativeCancelSpeech,
  nativeStartSpeech,
  nativeStopSpeech,
  subscribeNativeSpeech,
  type SpeechFinalResult,
  type SpeechSegmentTelemetry,
} from '../native/liravoNative.js';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

declare global {
  interface Window {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  }
}

export interface StartListeningOptions {
  contextualStrings?: string[];
  autoStopSilenceMs?: number;
  onFinal?: (result: SpeechFinalResult) => void;
  onError?: (msg: string) => void;
}

export function useSpeech(lang: LangCode) {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [liveSegments, setLiveSegments] = useState<SpeechSegmentTelemetry[]>([]);
  const [audioLevel, setAudioLevel] = useState(0);
  const [speechSupported, setSpeechSupported] = useState(false);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const finalCallbackRef = useRef<((result: SpeechFinalResult) => void) | null>(null);
  const errorCallbackRef = useRef<((msg: string) => void) | null>(null);
  const startedAtRef = useRef<number>(Date.now());
  const latestWebTranscriptRef = useRef<string>('');
  const latestWebConfRef = useRef<number>(0);

  useEffect(() => {
    const supported =
      isNativeApp() ||
      (typeof window !== 'undefined' &&
        Boolean(window.SpeechRecognition || window.webkitSpeechRecognition));
    setSpeechSupported(supported);
  }, []);

  // Subscribe to native iOS SFSpeechRecognizer + AVAudioEngine streaming events
  useEffect(() => {
    if (!isNativeApp()) return;
    let cleanup: (() => void) | null = null;
    let cancelled = false;

    subscribeNativeSpeech({
      onPartial: (text, segs) => {
        if (cancelled) return;
        setTranscript(text);
        setLiveSegments(segs);
      },
      onLevel: (lvl) => {
        if (cancelled) return;
        setAudioLevel(Math.max(0, Math.min(1, lvl)));
      },
      onFinal: (result) => {
        if (cancelled) return;
        setIsListening(false);
        setAudioLevel(0);
        setTranscript(result.transcript);
        setLiveSegments(result.segments ?? []);
        const cb = finalCallbackRef.current;
        finalCallbackRef.current = null;
        if (result.transcript.trim()) {
          cb?.(result);
        }
      },
      onError: (msg) => {
        if (cancelled) return;
        setIsListening(false);
        setAudioLevel(0);
        const errCb = errorCallbackRef.current;
        errorCallbackRef.current = null;
        finalCallbackRef.current = null;
        if (msg) errCb?.(msg);
      },
    }).then((unsub) => {
      if (cancelled) {
        unsub();
      } else {
        cleanup = unsub;
      }
    });

    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, []);

  const cancelSpeech = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, []);

  const speak = useCallback(
    (text: string, rate = 1.0, onEnd?: () => void) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        onEnd?.();
        return false;
      }
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = LANG_META[lang].speechLocale;
        utterance.rate = rate;
        utterance.onstart = () => setIsSpeaking(true);
        utterance.onend = () => {
          setIsSpeaking(false);
          onEnd?.();
        };
        utterance.onerror = () => {
          setIsSpeaking(false);
          onEnd?.();
        };
        window.speechSynthesis.speak(utterance);
        return true;
      } catch {
        setIsSpeaking(false);
        onEnd?.();
        return false;
      }
    },
    [lang]
  );

  const stopListening = useCallback(() => {
    if (isNativeApp()) {
      nativeStopSpeech();
      setAudioLevel(0);
      return;
    }
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    setIsListening(false);
    setAudioLevel(0);
  }, []);

  const cancelListening = useCallback(() => {
    finalCallbackRef.current = null;
    errorCallbackRef.current = null;
    if (isNativeApp()) {
      nativeCancelSpeech();
    } else {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
    }
    setIsListening(false);
    setAudioLevel(0);
    setTranscript('');
    setLiveSegments([]);
  }, []);

  const startListening = useCallback(
    (options?: StartListeningOptions | ((text: string) => void)): boolean => {
      const opts: StartListeningOptions =
        typeof options === 'function'
          ? { onFinal: (res) => options(res.transcript) }
          : options ?? {};

      finalCallbackRef.current = opts.onFinal ?? null;
      errorCallbackRef.current = opts.onError ?? null;
      setTranscript('');
      setLiveSegments([]);
      setAudioLevel(0);
      startedAtRef.current = Date.now();

      if (isNativeApp()) {
        setIsListening(true);
        nativeStartSpeech({
          lang: LANG_META[lang].recognitionLocale,
          contextualStrings: opts.contextualStrings,
          autoStopSilenceMs: opts.autoStopSilenceMs ?? 1900,
        }).then((res) => {
          if (!res.started) {
            setIsListening(false);
            setAudioLevel(0);
            finalCallbackRef.current = null;
            if (res.error) opts.onError?.(res.error);
          }
        });
        return true;
      }

      if (typeof window === 'undefined') return false;
      const Ctor = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!Ctor) return false;

      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }

      const rec = new Ctor();
      rec.lang = LANG_META[lang].recognitionLocale;
      rec.continuous = false;
      rec.interimResults = true;
      latestWebTranscriptRef.current = '';
      latestWebConfRef.current = 0;

      const emitWebFinal = (text: string, conf: number) => {
        const clean = text.trim();
        const cb = finalCallbackRef.current;
        finalCallbackRef.current = null;
        if (!clean || !cb) return;
        const durationSec = Math.max(0.6, (Date.now() - startedAtRef.current) / 1000);
        const words = clean.split(/\s+/).filter(Boolean);
        const wpm = Math.min(240, Math.max(25, Math.round((words.length / durationSec) * 60)));
        const normConf = conf > 0.05 ? Math.min(99, Math.max(50, Math.round(conf * 100))) : 88;
        const segDur = durationSec / Math.max(1, words.length);
        const segments: SpeechSegmentTelemetry[] = words.map((w, idx) => ({
          text: w,
          confidence: normConf / 100,
          timestampSec: idx * segDur,
          durationSec: segDur,
        }));
        cb({
          transcript: clean,
          segments,
          durationSec,
          avgConfidence: normConf,
          wpm,
          pauseCount: 0,
          source: 'web-speech',
        });
      };

      rec.onresult = (event) => {
        let combined = '';
        let hasFinal = false;
        let confSum = 0;
        let confCount = 0;
        for (let i = 0; i < event.results.length; i++) {
          const alt = event.results[i][0];
          combined += alt.transcript + ' ';
          if (alt.confidence > 0) {
            confSum += alt.confidence;
            confCount += 1;
          }
          if (event.results[i].isFinal) hasFinal = true;
        }
        latestWebTranscriptRef.current = combined.trim();
        latestWebConfRef.current = confCount > 0 ? confSum / confCount : 0;
        setTranscript(latestWebTranscriptRef.current);
        setAudioLevel(0.55);
        if (hasFinal && latestWebTranscriptRef.current) {
          emitWebFinal(latestWebTranscriptRef.current, latestWebConfRef.current);
        }
      };

      rec.onerror = (e) => {
        setIsListening(false);
        setAudioLevel(0);
        if (e?.error && e.error !== 'no-speech' && e.error !== 'aborted') {
          opts.onError?.('Mikrofon dinleme hatası oluştu.');
        }
      };

      rec.onend = () => {
        setIsListening(false);
        setAudioLevel(0);
        if (latestWebTranscriptRef.current && finalCallbackRef.current) {
          emitWebFinal(latestWebTranscriptRef.current, latestWebConfRef.current);
        }
      };

      recognitionRef.current = rec;
      setIsListening(true);
      try {
        rec.start();
        return true;
      } catch {
        setIsListening(false);
        return false;
      }
    },
    [lang]
  );

  useEffect(() => {
    return () => {
      cancelSpeech();
      cancelListening();
    };
  }, [cancelSpeech, cancelListening]);

  return {
    speak,
    cancelSpeech,
    isSpeaking,
    startListening,
    stopListening,
    cancelListening,
    isListening,
    transcript,
    liveSegments,
    audioLevel,
    setTranscript,
    speechSupported,
  };
}
