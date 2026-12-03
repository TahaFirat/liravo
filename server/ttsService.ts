import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';

export type VoicePreset = 'george' | 'andrew' | 'michael' | 'brian';

export type ReaderLevel = 'easy' | 'medium' | 'advanced';
export type TtsPriority = 'high' | 'low';

export interface VoiceCatalogEntry {
  id: VoicePreset;
  name: string;
  gender: 'male';
  engine: 'local-gpu-studio';
  taglineTr: string;
  kokoroVoice: string;
  neuralVoice: string;
  fallbackEnglishVoice: string;
  turkishMaleVoice: 'kerem' | 'demir' | 'mert' | 'kaan';
  edgeTurkishFallback: string;
}

/**
 * Curated Foreign Male + Broadcast-Diction Studio Turkish Male Voice System (RTX 4060 GPU):
 * - English: **Kokoro-82M FP16 ONNX + Misaki G2P** (4 charismatic US/UK male narrators, led by Andrew `bm_lewis`).
 * - Turkish: **Anka-TTS (F5-TTS Flow Matching DiT 336M + Vocos 24kHz, BF16 CUDA)** — 4 studio-diction
 *   Turkish male voice actors (`kerem`, `demir`, `mert`, `kaan`) with zero robotic buzz and 1.73% WER!
 * - Single-pass 24kHz PCM studio stitching + RAM LRU cache + live-first priority scheduling!
 */
export const VOICE_CATALOG: VoiceCatalogEntry[] = [
  {
    id: 'george',
    name: 'George · Mert',
    gender: 'male',
    engine: 'local-gpu-studio',
    taglineTr: 'İngiliz · BBC & İstanbul Diksiyon',
    kokoroVoice: 'bm_george',
    neuralVoice: 'en-GB-RyanNeural',
    fallbackEnglishVoice: 'en-US-BrianMultilingualNeural',
    turkishMaleVoice: 'mert',
    edgeTurkishFallback: 'tr-TR-AhmetNeural',
  },
  {
    id: 'andrew',
    name: 'Andrew · Kerem',
    gender: 'male',
    engine: 'local-gpu-studio',
    taglineTr: 'İngiliz · Belgesel & Bariton',
    kokoroVoice: 'bm_lewis',
    neuralVoice: 'en-US-AndrewMultilingualNeural',
    fallbackEnglishVoice: 'en-GB-RyanNeural',
    turkishMaleVoice: 'kerem',
    edgeTurkishFallback: 'tr-TR-AhmetNeural',
  },
  {
    id: 'michael',
    name: 'Michael · Demir',
    gender: 'male',
    engine: 'local-gpu-studio',
    taglineTr: 'Amerikan · Sıcak Anlatıcı',
    kokoroVoice: 'am_michael',
    neuralVoice: 'en-US-BrianMultilingualNeural',
    fallbackEnglishVoice: 'en-GB-RyanNeural',
    turkishMaleVoice: 'demir',
    edgeTurkishFallback: 'tr-TR-AhmetNeural',
  },
  {
    id: 'brian',
    name: 'Brian · Kaan',
    gender: 'male',
    engine: 'local-gpu-studio',
    taglineTr: 'Amerikan · Akıcı Podcast',
    kokoroVoice: 'am_fenrir',
    neuralVoice: 'en-US-BrianMultilingualNeural',
    fallbackEnglishVoice: 'en-GB-RyanNeural',
    turkishMaleVoice: 'kaan',
    edgeTurkishFallback: 'tr-TR-AhmetNeural',
  },
];

export interface StitchedStepInput {
  text: string;
  lang: string;
  pauseAfterMs?: number;
}

const CACHE_DIR = path.resolve(process.cwd(), 'server', 'audio_cache');
const inFlight = new Map<string, Promise<{ audio: Buffer; contentType: string; engine: string }>>();

// Fast In-Memory RAM LRU Cache (<1ms repeat hit, zero disk I/O!)
const RAM_CACHE_MAX = 250;
const ramCache = new Map<string, { audio: Buffer; contentType: string; engine: string }>();

function getRamCache(key: string) {
  const hit = ramCache.get(key);
  if (!hit) return null;
  ramCache.delete(key);
  ramCache.set(key, hit);
  return hit;
}

function setRamCache(key: string, val: { audio: Buffer; contentType: string; engine: string }) {
  if (ramCache.has(key)) ramCache.delete(key);
  ramCache.set(key, val);
  if (ramCache.size > RAM_CACHE_MAX) {
    const oldestKey = ramCache.keys().next().value;
    if (oldestKey) ramCache.delete(oldestKey);
  }
}

// ============================================================================
// 1. PERSISTENT WARM LOCAL GPU DAEMON (Anka-TTS Turkish + Kokoro-82M English)
//    with STRICT LIVE-FIRST 2-lane priority scheduler!
// ============================================================================

interface LocalTtsJob {
  id: number;
  payload: Record<string, unknown>;
  priority: TtsPriority;
  resolve: (val: { audio: Buffer; provider: string; ms: number }) => void;
  reject: (err: Error) => void;
}

class LocalStudioTtsDaemon {
  private proc: ChildProcessWithoutNullStreams | null = null;
  private readyPromise: Promise<boolean> | null = null;
  private trEngine = 'initializing';
  private trProvider = 'initializing';
  private enProvider = 'initializing';
  private hasKokoro = false;
  private hasAnka = false;
  private nextId = 1;
  private highQueue: LocalTtsJob[] = [];
  private lowQueue: LocalTtsJob[] = [];
  private activeJob: LocalTtsJob | null = null;
  private activeTimer: NodeJS.Timeout | null = null;
  private permanentlyDisabled = false;

  private findPythonExecutable(): string | null {
    const candidates = [
      process.env.SARMAL_TTS_PYTHON,
      path.resolve(process.cwd(), '.venv-tts', 'Scripts', 'python.exe'),
      path.resolve(process.cwd(), '.venv-tts', 'bin', 'python'),
      'C:\\Users\\Taha\\AppData\\Local\\Programs\\Python\\Python312\\python.exe',
      'python3',
      'python',
    ].filter((c): c is string => Boolean(c));

    for (const candidate of candidates) {
      if (candidate.includes(path.sep) || candidate.includes('/') || candidate.includes('\\')) {
        if (fs.existsSync(candidate)) return candidate;
      } else {
        return candidate;
      }
    }
    return null;
  }

  public getStatus() {
    return {
      running: Boolean(this.proc && !this.proc.killed),
      turkishEngine: this.trEngine,
      turkishProvider: this.trProvider,
      englishProvider: this.enProvider,
      hasAnkaGpu: this.hasAnka,
      hasKokoroGpu: this.hasKokoro,
      disabled: this.permanentlyDisabled,
    };
  }

  public async ensureStarted(): Promise<boolean> {
    if (this.permanentlyDisabled) return false;
    if (this.proc && !this.proc.killed && this.readyPromise) {
      return this.readyPromise;
    }

    const pythonExe = this.findPythonExecutable();
    const workerScript = path.resolve(process.cwd(), 'server', 'local_tts_worker.py');
    if (!pythonExe || !fs.existsSync(workerScript)) {
      this.permanentlyDisabled = true;
      return false;
    }

    this.readyPromise = new Promise<boolean>((resolveReady) => {
      let settled = false;
      const done = (ok: boolean) => {
        if (settled) return;
        settled = true;
        resolveReady(ok);
      };

      const startupTimer = setTimeout(() => {
        console.warn('[LocalTTS] Worker startup timed out; falling back temporarily.');
        done(false);
      }, 120_000);

      const child = spawn(pythonExe, ['-u', workerScript], {
        cwd: process.cwd(),
        env: { ...process.env, PYTHONUTF8: '1' },
        stdio: ['pipe', 'pipe', 'pipe'],
      });
      this.proc = child;

      const rl = readline.createInterface({ input: child.stdout });
      rl.on('line', (line) => {
        const trimmed = line.trim();
        if (!trimmed.startsWith('{')) return;
        try {
          const msg = JSON.parse(trimmed) as {
            ready?: boolean;
            tr_engine?: string;
            tr_provider?: string;
            en_provider?: string;
            has_kokoro?: boolean;
            has_anka?: boolean;
            boot_ms?: number;
            id?: number;
            ok?: boolean;
            mp3_b64?: string;
            ms?: number;
            provider?: string;
            error?: string;
          };

          if (typeof msg.ready === 'boolean') {
            clearTimeout(startupTimer);
            if (msg.ready) {
              this.trEngine = msg.tr_engine || 'anka-f5-tr';
              this.trProvider = msg.tr_provider || 'CUDA-BF16';
              this.enProvider = msg.en_provider || 'CUDAExecutionProvider';
              this.hasKokoro = Boolean(msg.has_kokoro);
              this.hasAnka = Boolean(msg.has_anka);
              console.log(
                `[LocalTTS] Ready in ${msg.boot_ms ?? 0}ms | Turkish(${this.trEngine}): ${this.trProvider} | English(Kokoro): ${this.enProvider}`
              );
              done(true);
              this.pumpNext();
            } else {
              console.error('[LocalTTS] Worker failed to start:', msg.error);
              this.permanentlyDisabled = true;
              done(false);
            }
            return;
          }

          if (this.activeJob && msg.id === this.activeJob.id) {
            const job = this.activeJob;
            this.activeJob = null;
            if (this.activeTimer) {
              clearTimeout(this.activeTimer);
              this.activeTimer = null;
            }
            if (msg.ok && msg.mp3_b64) {
              job.resolve({
                audio: Buffer.from(msg.mp3_b64, 'base64'),
                provider: msg.provider || this.trEngine,
                ms: msg.ms ?? 0,
              });
            } else {
              job.reject(new Error(msg.error || 'Local TTS synthesis error'));
            }
            this.pumpNext();
          }
        } catch {
          // ignore non-JSON stdout lines
        }
      });

      child.stderr.on('data', () => {
        // suppress noisy framework warnings
      });

      child.on('exit', () => {
        clearTimeout(startupTimer);
        if (this.proc === child) {
          this.proc = null;
          this.readyPromise = null;
          this.hasKokoro = false;
          this.hasAnka = false;
        }
        if (this.activeJob) {
          const failed = this.activeJob;
          this.activeJob = null;
          if (this.activeTimer) clearTimeout(this.activeTimer);
          failed.reject(new Error('Local TTS worker exited unexpectedly'));
        }
        done(false);
      });

      child.on('error', () => {
        clearTimeout(startupTimer);
        this.proc = null;
        this.readyPromise = null;
        this.hasKokoro = false;
        this.hasAnka = false;
        done(false);
      });
    });

    return this.readyPromise;
  }

  private pumpNext() {
    if (this.activeJob || !this.proc || this.proc.killed) return;
    // STRICT LIVE-FIRST: high-priority live playback ALWAYS preempts background warm queue!
    const next = this.highQueue.shift() ?? this.lowQueue.shift();
    if (!next) return;

    this.activeJob = next;
    this.activeTimer = setTimeout(() => {
      if (this.activeJob?.id === next.id) {
        this.activeJob = null;
        next.reject(new Error('Local TTS synthesis timeout'));
        this.pumpNext();
      }
    }, 25_000);

    try {
      const payload = JSON.stringify({ id: next.id, ...next.payload });
      this.proc.stdin.write(`${payload}\n`);
    } catch (err) {
      this.activeJob = null;
      if (this.activeTimer) clearTimeout(this.activeTimer);
      next.reject(err instanceof Error ? err : new Error(String(err)));
      this.pumpNext();
    }
  }

  private enqueue(
    payload: Record<string, unknown>,
    priority: TtsPriority
  ): Promise<{ audio: Buffer; provider: string; ms: number }> {
    return new Promise((resolve, reject) => {
      const job: LocalTtsJob = {
        id: this.nextId++,
        payload,
        priority,
        resolve,
        reject,
      };
      if (priority === 'high') {
        this.highQueue.push(job);
      } else {
        if (this.lowQueue.length >= 3) {
          const dropped = this.lowQueue.shift();
          dropped?.reject(new Error('Superseded warm job'));
        }
        this.lowQueue.push(job);
      }
      this.pumpNext();
    });
  }

  public async synthesizeSingle(
    text: string,
    lang: 'en' | 'tr',
    voice: string,
    speed: number,
    priority: TtsPriority = 'high'
  ) {
    const ok = await this.ensureStarted();
    if (!ok || !this.proc) throw new Error('Local TTS unavailable');
    if (lang === 'en' && !this.hasKokoro) throw new Error('Local Kokoro unavailable');
    return this.enqueue({ op: 'single', text, lang, voice, speed }, priority);
  }

  public async synthesizeStitch(
    steps: StitchedStepInput[],
    enVoice: string,
    trVoice: string,
    speed: number,
    priority: TtsPriority = 'high'
  ) {
    const ok = await this.ensureStarted();
    if (!ok || !this.proc || !this.hasKokoro) throw new Error('Local GPU stitch unavailable');
    return this.enqueue(
      { op: 'stitch', steps, en_voice: enVoice, tr_voice: trVoice, speed },
      priority
    );
  }

  public shutdown() {
    if (this.proc && !this.proc.killed) {
      try {
        this.proc.kill();
      } catch {
        // ignore
      }
    }
    this.proc = null;
    this.readyPromise = null;
    this.hasKokoro = false;
    this.hasAnka = false;
  }
}

export const seslenDaemon = new LocalStudioTtsDaemon();

export function prewarmTurkishTtsInBackground() {
  seslenDaemon.ensureStarted().catch(() => undefined);
}

export function shutdownTtsWorkers() {
  seslenDaemon.shutdown();
}

// ============================================================================
// 2. MULTI-SOCKET CONCURRENT EDGE TTS POOL (Fallback for ES/DE/JA — male voices)
// ============================================================================

interface EdgeSlot {
  tts: MsEdgeTTS;
  inUse: boolean;
  lastUsed: number;
}

const edgePools = new Map<string, EdgeSlot[]>();
const MAX_SOCKETS_PER_VOICE = 3;

async function acquireEdgeSlot(voice: string): Promise<EdgeSlot> {
  const slots = edgePools.get(voice) ?? [];
  edgePools.set(voice, slots);

  const now = Date.now();
  for (let i = slots.length - 1; i >= 0; i--) {
    const slot = slots[i];
    if (!slot.inUse && now - slot.lastUsed > 40_000) {
      try {
        slot.tts.close();
      } catch {
        // ignore
      }
      slots.splice(i, 1);
    } else if (!slot.inUse) {
      slot.inUse = true;
      return slot;
    }
  }

  if (slots.length < MAX_SOCKETS_PER_VOICE) {
    const tts = new MsEdgeTTS();
    await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3);
    const slot: EdgeSlot = { tts, inUse: true, lastUsed: Date.now() };
    slots.push(slot);
    return slot;
  }

  const tts = new MsEdgeTTS();
  await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3);
  return { tts, inUse: true, lastUsed: Date.now() };
}

function releaseEdgeSlot(voice: string, slot: EdgeSlot, broken = false) {
  const slots = edgePools.get(voice);
  const tracked = slots?.includes(slot) ?? false;
  if (broken || !tracked) {
    try {
      slot.tts.close();
    } catch {
      // ignore
    }
    if (tracked && slots) {
      const idx = slots.indexOf(slot);
      if (idx >= 0) slots.splice(idx, 1);
    }
    return;
  }
  slot.inUse = false;
  slot.lastUsed = Date.now();
}

async function synthesizeWithWarmEdge(
  text: string,
  voice: string,
  prosody: { rate: string; pitch: string },
  fallbackVoice?: string
): Promise<Buffer> {
  const voiceSequence =
    fallbackVoice && fallbackVoice !== voice ? [voice, voice, fallbackVoice] : [voice, voice, voice];
  let lastError: unknown;

  for (let attempt = 0; attempt < voiceSequence.length; attempt++) {
    const currentVoice = voiceSequence[attempt];
    let slot: EdgeSlot | null = null;
    try {
      slot = await acquireEdgeSlot(currentVoice);
      const { audioStream } = slot.tts.toStream(text, prosody);
      const chunks: Buffer[] = [];
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Edge TTS stream timeout')), 8_000);
        audioStream.on('data', (chunk: Buffer) => chunks.push(Buffer.from(chunk)));
        audioStream.on('end', () => {
          clearTimeout(timer);
          resolve();
        });
        audioStream.on('error', (err: Error) => {
          clearTimeout(timer);
          reject(err);
        });
      });
      const audio = Buffer.concat(chunks);
      if (audio.length > 0) {
        releaseEdgeSlot(currentVoice, slot, false);
        return audio;
      }
      releaseEdgeSlot(currentVoice, slot, true);
      lastError = new Error('Empty audio stream');
    } catch (err) {
      lastError = err;
      if (slot) releaseEdgeSlot(currentVoice, slot, true);
      if (attempt < voiceSequence.length - 1) {
        await new Promise((r) => setTimeout(r, 150 * (attempt + 1)));
      }
    }
  }
  throw lastError ?? new Error('Edge TTS failed');
}

function createSilentMp3Frames(durationMs: number): Buffer {
  const frameSize = 288;
  const frameDurationMs = 24;
  const frameCount = Math.max(1, Math.round(durationMs / frameDurationMs));
  const out = Buffer.alloc(frameCount * frameSize);
  for (let i = 0; i < frameCount; i++) {
    const off = i * frameSize;
    out[off] = 0xff;
    out[off + 1] = 0xf3;
    out[off + 2] = 0xa4;
    out[off + 3] = 0xc4;
  }
  return out;
}

function ensureCacheDir() {
  if (!fs.existsSync(CACHE_DIR)) {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
  }
}

export function resolveVoiceEntry(preset: string = 'george'): VoiceCatalogEntry {
  const normalized = preset.replace(/^kokoro_/, '') as VoicePreset;
  return VOICE_CATALOG.find((v) => v.id === normalized) ?? VOICE_CATALOG[0];
}

export function rateToNumber(rateInput?: string | number): number {
  if (typeof rateInput === 'number' && Number.isFinite(rateInput)) {
    return Math.max(0.75, Math.min(1.25, rateInput));
  }
  if (typeof rateInput === 'string') {
    const m = rateInput.trim().match(/^([+-]?\d+)%$/);
    if (m) return Math.max(0.75, Math.min(1.25, 1 + Number(m[1]) / 100));
    const n = Number(rateInput);
    if (Number.isFinite(n) && n > 0.5 && n < 2) return n;
  }
  return 0.98;
}

function polishSpokenText(text: string, lang: string): string {
  let clean = text
    .replace(/\s+/g, ' ')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .trim();
  if (lang === 'tr') {
    clean = clean.replace(/\s*[—–]\s*/g, ', ').replace(/\s*\/\s*/g, ', veya ');
  }
  return clean;
}

function buildEdgeProsody(speedNum: number, lang: string) {
  const pct = Math.max(-28, Math.min(28, Math.round((speedNum - 1) * 100)));
  const rate = `${pct >= 0 ? '+' : ''}${pct}%`;
  const pitch = lang === 'tr' ? '-1Hz' : '+0Hz';
  return { rate, pitch };
}

function resolveEdgeVoiceForLang(
  entry: VoiceCatalogEntry,
  lang: string
): { primary: string; fallback?: string } {
  if (lang === 'tr') return { primary: entry.edgeTurkishFallback };
  if (lang === 'ja') return { primary: 'ja-JP-KeitaNeural' };
  if (lang === 'es') return { primary: 'es-ES-AlvaroNeural' };
  if (lang === 'de') return { primary: 'de-DE-ConradNeural' };
  return { primary: entry.neuralVoice, fallback: entry.fallbackEnglishVoice };
}

/**
 * Synthesizes a single natural male studio clip:
 * - Turkish (`lang === 'tr'`): Local **Anka-TTS (F5-TTS Flow Matching DiT 336M BF16 CUDA)**
 * - English (`lang === 'en'`): Local **Kokoro-82M FP16 CUDA**
 * - ES / DE / JA: Male Neural HD voices (`Alvaro`, `Conrad`, `Keita`)
 */
export async function synthesizeNaturalSpeech(params: {
  text: string;
  lang: string;
  preset?: VoicePreset | string;
  rate?: string | number;
  priority?: TtsPriority;
}): Promise<{ audio: Buffer; contentType: string; engine: string }> {
  const cleanText = polishSpokenText(params.text, params.lang).slice(0, 650);
  if (!cleanText) throw new Error('Metin boş olamaz.');

  ensureCacheDir();
  const entry = resolveVoiceEntry(params.preset ?? 'george');
  const speedNum = rateToNumber(params.rate);
  const priority: TtsPriority = params.priority ?? 'high';
  const lang = params.lang.toLowerCase();

  const voiceKey =
    lang === 'tr'
      ? `anka:${entry.turkishMaleVoice}`
      : lang === 'en'
      ? `kokoro:${entry.kokoroVoice}`
      : resolveEdgeVoiceForLang(entry, lang).primary;

  const hash = crypto
    .createHash('sha256')
    .update(`v8|${voiceKey}|${speedNum.toFixed(2)}|${cleanText}`)
    .digest('hex')
    .slice(0, 24);

  const ramHit = getRamCache(hash);
  if (ramHit) return ramHit;

  const filePath = path.join(CACHE_DIR, `${hash}.mp3`);
  if (fs.existsSync(filePath)) {
    const audio = await fs.promises.readFile(filePath);
    const res = {
      audio,
      contentType: 'audio/mpeg',
      engine: lang === 'tr' ? 'anka-f5-tr-cache' : lang === 'en' ? 'kokoro-gpu-cache' : 'neural-hd-cache',
    };
    setRamCache(hash, res);
    return res;
  }

  const existing = inFlight.get(hash);
  if (existing) return existing;

  const promise = (async () => {
    try {
      if (lang === 'tr' || lang === 'en') {
        try {
          const localVoice = lang === 'tr' ? entry.turkishMaleVoice : entry.kokoroVoice;
          const { audio, provider } = await seslenDaemon.synthesizeSingle(
            cleanText,
            lang,
            localVoice,
            speedNum,
            priority
          );
          await fs.promises.writeFile(filePath, audio).catch(() => undefined);
          const result = { audio, contentType: 'audio/mpeg', engine: provider };
          setRamCache(hash, result);
          return result;
        } catch (err) {
          console.warn(
            `[LocalTTS] ${lang.toUpperCase()} fallback to Edge:`,
            err instanceof Error ? err.message : err
          );
        }
      }

      const edgeVoices = resolveEdgeVoiceForLang(entry, lang);
      const prosody = buildEdgeProsody(speedNum, lang);
      const mp3 = await synthesizeWithWarmEdge(cleanText, edgeVoices.primary, prosody, edgeVoices.fallback);
      await fs.promises.writeFile(filePath, mp3).catch(() => undefined);
      const result = { audio: mp3, contentType: 'audio/mpeg', engine: 'neural-hd' };
      setRamCache(hash, result);
      return result;
    } finally {
      inFlight.delete(hash);
    }
  })();

  inFlight.set(hash, promise);
  return promise;
}

/**
 * Synthesizes an entire bilingual story segment in ONE single-pass RTX 4060 GPU studio stitch
 * (`Kokoro-82M Foreign Male + matched RMS silence + Anka-TTS Studio Turkish Male`)!
 */
export async function synthesizeStitchedSegment(params: {
  steps: StitchedStepInput[];
  preset?: VoicePreset | string;
  rate?: string | number;
  priority?: TtsPriority;
}): Promise<{ audio: Buffer; contentType: string; engine: string }> {
  const validSteps = params.steps
    .filter((s) => s.text && s.text.trim().length > 0)
    .map((s) => ({
      text: polishSpokenText(s.text, s.lang).slice(0, 650),
      lang: s.lang.toLowerCase(),
      pauseAfterMs: s.pauseAfterMs ?? 400,
    }));
  if (validSteps.length === 0) throw new Error('Adımlar boş olamaz.');

  ensureCacheDir();
  const entry = resolveVoiceEntry(params.preset ?? 'george');
  const speedNum = rateToNumber(params.rate);
  const priority: TtsPriority = params.priority ?? 'high';

  const hash = crypto
    .createHash('sha256')
    .update(`seg-v8|${entry.id}|${speedNum.toFixed(2)}|${JSON.stringify(validSteps)}`)
    .digest('hex')
    .slice(0, 24);

  const cacheKey = `seg_${hash}`;
  const ramHit = getRamCache(cacheKey);
  if (ramHit) return ramHit;

  const filePath = path.join(CACHE_DIR, `seg_${hash}.mp3`);
  if (fs.existsSync(filePath)) {
    const audio = await fs.promises.readFile(filePath);
    const res = { audio, contentType: 'audio/mpeg', engine: 'kokoro+anka-f5-tr-cache' };
    setRamCache(cacheKey, res);
    return res;
  }

  const existing = inFlight.get(cacheKey);
  if (existing) return existing;

  const allLocalSupported = validSteps.every((s) => s.lang === 'en' || s.lang === 'tr');

  const promise = (async () => {
    try {
      if (allLocalSupported) {
        try {
          const { audio, provider } = await seslenDaemon.synthesizeStitch(
            validSteps,
            entry.kokoroVoice,
            entry.turkishMaleVoice,
            speedNum,
            priority
          );
          await fs.promises.writeFile(filePath, audio).catch(() => undefined);
          const result = { audio, contentType: 'audio/mpeg', engine: provider };
          setRamCache(cacheKey, result);
          return result;
        } catch (err) {
          console.warn(
            '[LocalTTS] Stitch fallback to per-step synthesis:',
            err instanceof Error ? err.message : err
          );
        }
      }

      const rendered = await Promise.all(
        validSteps.map(async (step) => {
          const { audio, engine } = await synthesizeNaturalSpeech({
            text: step.text,
            lang: step.lang,
            preset: entry.id,
            rate: speedNum,
            priority,
          });
          return { audio, engine, pauseAfterMs: step.pauseAfterMs };
        })
      );

      const pieces: Buffer[] = [];
      for (const part of rendered) {
        pieces.push(part.audio);
        if (part.pauseAfterMs > 0) {
          pieces.push(createSilentMp3Frames(part.pauseAfterMs));
        }
      }

      const combined = Buffer.concat(pieces);
      const enginesUsed = Array.from(new Set(rendered.map((r) => r.engine))).join('+');
      await fs.promises.writeFile(filePath, combined).catch(() => undefined);
      const result = { audio: combined, contentType: 'audio/mpeg', engine: enginesUsed };
      setRamCache(cacheKey, result);
      return result;
    } finally {
      inFlight.delete(cacheKey);
    }
  })();

  inFlight.set(cacheKey, promise);
  return promise;
}
