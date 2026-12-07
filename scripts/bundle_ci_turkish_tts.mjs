#!/usr/bin/env node
/**
 * CI-only helper (invoked at the end of `npm run build` on GitHub Actions macOS runner):
 * Downloads two lightweight, Turkish-NATIVE int8 Piper VITS neural models
 * (`vits-piper-tr_TR-fahrettin-medium-int8` ~20 MB + `vits-piper-tr_TR-fettah-medium-int8` ~20 MB)
 * into `dist/tts-tr/` for 100% offline Airplane Mode Turkish fallback on iOS.
 * Online Turkish uses native Istanbul broadcast voices (`tr-TR-AhmetNeural` / `tr-TR-EmelNeural`)
 * directly via Swift `EdgeNeuralTtsClient` with permanent disk caching.
 * No-ops during local development so the local workspace stays lightweight (~300 MB).
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

if (process.env.GITHUB_ACTIONS !== 'true' && process.env.BUNDLE_TURKISH_TTS !== '1') {
  process.exit(0);
}

const ROOT = process.cwd();
const TARGET_DIR = path.join(ROOT, 'dist', 'tts-tr');
const TMP_DIR = path.join(process.env.RUNNER_TEMP || os.tmpdir(), 'liravo-tts-tr-v4');

const MODELS = [
  {
    archiveName: 'vits-piper-tr_TR-fahrettin-medium-int8',
    onnxName: 'tr_TR-fahrettin-medium.onnx',
    outOnnx: 'tr_voice_a.onnx',
    outTokens: 'tr_voice_a_tokens.txt',
  },
  {
    archiveName: 'vits-piper-tr_TR-fettah-medium-int8',
    onnxName: 'tr_TR-fettah-medium.onnx',
    outOnnx: 'tr_voice_b.onnx',
    outTokens: 'tr_voice_b_tokens.txt',
  },
];

fs.rmSync(TARGET_DIR, { recursive: true, force: true });
fs.mkdirSync(TARGET_DIR, { recursive: true });
fs.mkdirSync(TMP_DIR, { recursive: true });

let totalBytes = 0;

for (const m of MODELS) {
  const url = `https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/${m.archiveName}.tar.bz2`;
  const archivePath = path.join(TMP_DIR, `${m.archiveName}.tar.bz2`);
  console.log(`[ci-tts] Downloading ${m.archiveName}.tar.bz2...`);
  execFileSync('curl', ['-fsSL', '-L', url, '-o', archivePath], { stdio: 'inherit' });
  execFileSync('tar', ['-xjf', archivePath, '-C', TMP_DIR], { stdio: 'inherit' });

  const extractedDir = path.join(TMP_DIR, m.archiveName);
  // Some int8 archives name the file `.int8.onnx` or `.onnx` — locate dynamically
  const files = fs.readdirSync(extractedDir);
  const onnxFile = files.find((f) => f.endsWith('.onnx'));
  const tokensFile = files.find((f) => f === 'tokens.txt');
  if (!onnxFile || !tokensFile) {
    throw new Error(`[ci-tts] Missing .onnx or tokens.txt in ${extractedDir}: ${files.join(', ')}`);
  }

  const destOnnx = path.join(TARGET_DIR, m.outOnnx);
  const destTokens = path.join(TARGET_DIR, m.outTokens);
  fs.copyFileSync(path.join(extractedDir, onnxFile), destOnnx);
  fs.copyFileSync(path.join(extractedDir, tokensFile), destTokens);
  totalBytes += fs.statSync(destOnnx).size + fs.statSync(destTokens).size;
}

const totalMB = (totalBytes / (1024 * 1024)).toFixed(2);
console.log(`[ci-tts] Bundled 2 Turkish-native offline models (${totalMB} MB total) into dist/tts-tr/`);
