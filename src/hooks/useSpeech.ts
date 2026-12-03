import { useCallback, useEffect, useRef, useState } from 'react';
import type { LangCode } from '../../shared/types.js';
import { LANG_META } from '../../shared/themes.js';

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

export function useSpeech(lang: LangCode) {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [speechSupported, setSpeechSupported] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  useEffect(() => {
    setSpeechSupported(
      typeof window !== 'undefined' &&
        Boolean(window.SpeechRecognition || window.webkitSpeechRecognition)
    );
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
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    setIsListening(false);
  }, []);

  const startListening = useCallback(
    (onFinalTranscript?: (text: string) => void, continuous = false) => {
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
      rec.continuous = continuous;
      rec.interimResults = true;

      let latestText = '';
      rec.onresult = (event) => {
        let combined = '';
        let hasFinal = false;
        for (let i = 0; i < event.results.length; i++) {
          combined += event.results[i][0].transcript + ' ';
          if (event.results[i].isFinal) hasFinal = true;
        }
        latestText = combined.trim();
        setTranscript(latestText);
        if (hasFinal && !continuous && latestText) {
          onFinalTranscript?.(latestText);
        }
      };

      rec.onerror = () => {
        setIsListening(false);
      };

      rec.onend = () => {
        setIsListening(false);
        if (continuous && latestText) {
          onFinalTranscript?.(latestText);
        }
      };

      recognitionRef.current = rec;
      setTranscript('');
      setIsListening(true);
      rec.start();
      return true;
    },
    [lang]
  );

  useEffect(() => {
    return () => {
      cancelSpeech();
      stopListening();
    };
  }, [cancelSpeech, stopListening]);

  return {
    speak,
    cancelSpeech,
    isSpeaking,
    startListening,
    stopListening,
    isListening,
    transcript,
    setTranscript,
    speechSupported,
  };
}
