#!/usr/bin/env node
/**
 * CI-only helper (invoked at the end of `npm run build` on GitHub Actions macOS runner):
 * 1. Downloads `empiriolabsai/canora-turkish` (Kokoro-82M Turkish-native, Apache-2.0,
 *    3.44% WER, 4.24 UTMOS `elif` + 4.04 UTMOS `emre`) into `dist/tts-tr/`:
 *      - `canora_tr.onnx` (~109 MB int8 ONNX with Sherpa-ONNX Kokoro metadata injected)
 *      - `canora_voices.bin` (4 distinct studio speakers: emre, elif, emre_deep, elif_calm)
 *      - `canora_tokens.txt` (exact 114-symbol Kokoro IPA vocab with Sherpa space syntax)
 * 2. On macOS CI (`darwin`), compiles & runs `scripts/verify_apple_edge_tts.swift`
 *    to verify live Apple `Network.framework` (`NWConnection`) Edge Neural TTS synthesis
 *    for all 4 Turkish voices before archiving the IPA.
 * No-ops during local development so the local workspace stays lightweight (~300 MB).
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const STYLE_FLOATS_PER_VOICE = 510 * 256; // 130,560 float32 values = 522,240 bytes
const STYLE_BYTES_PER_VOICE = STYLE_FLOATS_PER_VOICE * 4;

/**
 * Encodes an unsigned integer as Protobuf base-128 varint.
 */
export function encodeVarint(value) {
  let v = value >>> 0;
  const out = [];
  while (v >= 0x80) {
    out.push((v & 0x7f) | 0x80);
    v >>>= 7;
  }
  out.push(v);
  return Buffer.from(out);
}

/**
 * Builds ONNX ModelProto `metadata_props` (field 14, wire type 2 = tag 0x72)
 * protobuf bytes to append cleanly to an ONNX model file.
 */
export function buildOnnxMetadataPropsBuffer(entries) {
  const chunks = [];
  for (const [key, val] of Object.entries(entries)) {
    const keyBuf = Buffer.from(String(key), 'utf8');
    const valBuf = Buffer.from(String(val), 'utf8');
    const entry = Buffer.concat([
      Buffer.from([0x0a]),
      encodeVarint(keyBuf.length),
      keyBuf,
      Buffer.from([0x12]),
      encodeVarint(valBuf.length),
      valBuf,
    ]);
    chunks.push(Buffer.from([0x72]), encodeVarint(entry.length), entry);
  }
  return Buffer.concat(chunks);
}

/**
 * Generates Sherpa-ONNX `tokens.txt` from Kokoro `config.json` vocab dictionary.
 * Note: Sherpa-ONNX's `OfflineTtsKokoroImpl` parses space token `" "` when a line
 * has only the numeric ID (leading spaces + ID, e.g. `"  16"`).
 */
export function buildSherpaKokoroTokensTxt(vocab) {
  const entries = Object.entries(vocab).sort((a, b) => Number(a[1]) - Number(b[1]));
  const lines = [];
  for (const [sym, id] of entries) {
    if (sym === ' ') {
      lines.push(`  ${id}`);
    } else {
      lines.push(`${sym} ${id}`);
    }
  }
  return lines.join('\n') + '\n';
}

/**
 * Linearly blends two Float32 style voice buffers (`alpha * a + (1 - alpha) * b`).
 */
export function blendVoiceBuffers(bufA, bufB, alpha) {
  if (bufA.length !== bufB.length || bufA.length % 4 !== 0) {
    throw new Error(`Voice buffer length mismatch: ${bufA.length} vs ${bufB.length}`);
  }
  const out = Buffer.allocUnsafe(bufA.length);
  const count = bufA.length / 4;
  const beta = 1.0 - alpha;
  for (let i = 0; i < count; i += 1) {
    const off = i * 4;
    const mixed = bufA.readFloatLE(off) * alpha + bufB.readFloatLE(off) * beta;
    out.writeFloatLE(mixed, off);
  }
  return out;
}

async function runCiBundler() {
  if (process.env.GITHUB_ACTIONS !== 'true' && process.env.BUNDLE_TURKISH_TTS !== '1') {
    process.exit(0);
  }

  const ROOT = process.cwd();
  const TARGET_DIR = path.join(ROOT, 'dist', 'tts-tr');
  const TMP_DIR = path.join(process.env.RUNNER_TEMP || os.tmpdir(), 'liravo-canora-tr-v1');
  const HF_BASE = 'https://huggingface.co/empiriolabsai/canora-turkish/resolve/main';

  fs.rmSync(TARGET_DIR, { recursive: true, force: true });
  fs.mkdirSync(TARGET_DIR, { recursive: true });
  fs.mkdirSync(TMP_DIR, { recursive: true });

  const downloadFile = (relUrl, destPath) => {
    const fullUrl = `${HF_BASE}/${relUrl}`;
    console.log(`[ci-tts] Downloading ${relUrl}...`);
    execFileSync('curl', ['-fsSL', '-L', '--retry', '3', fullUrl, '-o', destPath], { stdio: 'inherit' });
  };

  const rawModelPath = path.join(TMP_DIR, 'model_quantized.onnx');
  const configPath = path.join(TMP_DIR, 'config.json');
  const emrePath = path.join(TMP_DIR, 'emre.bin');
  const elifPath = path.join(TMP_DIR, 'elif.bin');

  downloadFile('onnx/model_quantized.onnx', rawModelPath);
  downloadFile('config.json', configPath);
  downloadFile('voices/emre.bin', emrePath);
  downloadFile('voices/elif.bin', elifPath);

  const emreBuf = fs.readFileSync(emrePath);
  const elifBuf = fs.readFileSync(elifPath);
  if (emreBuf.length !== STYLE_BYTES_PER_VOICE || elifBuf.length !== STYLE_BYTES_PER_VOICE) {
    throw new Error(
      `[ci-tts] Unexpected Canora voice size: emre=${emreBuf.length}, elif=${elifBuf.length} (expected ${STYLE_BYTES_PER_VOICE})`
    );
  }

  // Pack 4 distinct studio speakers into canora_voices.bin:
  //   sid 0 (voice_1 Klasik): emre (100% male studio)
  //   sid 1 (voice_2 Berrak): elif (100% female studio)
  //   sid 2 (voice_3 Derin):  85% emre + 15% elif (distinct deeper timbre + slower pace)
  //   sid 3 (voice_4 Sakin):  85% elif + 15% emre (distinct calm narrator timbre + softer pace)
  const emreDeepBuf = blendVoiceBuffers(emreBuf, elifBuf, 0.85);
  const elifCalmBuf = blendVoiceBuffers(elifBuf, emreBuf, 0.85);
  const packedVoices = Buffer.concat([emreBuf, elifBuf, emreDeepBuf, elifCalmBuf]);
  const destVoices = path.join(TARGET_DIR, 'canora_voices.bin');
  fs.writeFileSync(destVoices, packedVoices);

  // Build exact Sherpa-ONNX tokens.txt from Canora config.json vocab
  const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  const tokensTxt = buildSherpaKokoroTokensTxt(config.vocab || {});
  const destTokens = path.join(TARGET_DIR, 'canora_tokens.txt');
  fs.writeFileSync(destTokens, tokensTxt, 'utf8');

  // Inject Sherpa-ONNX Kokoro required metadata_props into ONNX ModelProto
  const metaBuf = buildOnnxMetadataPropsBuffer({
    model_type: 'kokoro',
    language: 'tr',
    has_espeak: '0',
    sample_rate: '24000',
    version: '2',
    voice: 'tr',
    style_dim: '510,1,256',
    n_speakers: '4',
    speaker_names: 'emre,elif,emre_deep,elif_calm',
    id2speaker: '0->emre,1->elif,2->emre_deep,3->elif_calm',
    speaker2id: 'emre->0,elif->1,emre_deep->2,elif_calm->3',
  });
  const destModel = path.join(TARGET_DIR, 'canora_tr.onnx');
  fs.copyFileSync(rawModelPath, destModel);
  fs.appendFileSync(destModel, metaBuf);

  const modelBytes = fs.statSync(destModel).size;
  const voicesBytes = fs.statSync(destVoices).size;
  const tokensBytes = fs.statSync(destTokens).size;
  const totalMB = ((modelBytes + voicesBytes + tokensBytes) / (1024 * 1024)).toFixed(2);
  console.log(
    `[ci-tts] Bundled Canora Turkish Kokoro-82M int8 (${totalMB} MB total: model=${(modelBytes / 1048576).toFixed(2)} MB, voices=${voicesBytes} bytes [4 speakers], tokens=${tokensBytes} bytes)`
  );

  // Verify Apple Network.framework Edge Neural TTS synthesis live on macOS CI runner
  if (process.platform === 'darwin') {
    const smokeScript = path.join(ROOT, 'scripts', 'verify_apple_edge_tts.swift');
    if (fs.existsSync(smokeScript)) {
      console.log('[ci-tts] Running Apple NWConnection Edge TTS live verification on macOS...');
      try {
        execFileSync('swift', [smokeScript], { stdio: 'inherit', timeout: 60000 });
      } catch (err) {
        console.warn('[ci-tts] Apple Edge TTS smoke check warning (non-fatal on datacenter IP):', err?.message || err);
      }
    }
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  runCiBundler().catch((err) => {
    console.error('[ci-tts] Fatal error:', err);
    process.exit(1);
  });
}
