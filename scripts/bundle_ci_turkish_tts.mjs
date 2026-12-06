#!/usr/bin/env node
/**
 * CI-only helper (invoked at the end of `npm run build` on GitHub Actions macOS runner):
 * Downloads the Supertonic-3 int8 multilingual neural TTS model (24 kHz, 10 voice styles
 * including 5 Female + 5 Male, native Turkish + EN/ES/DE/JA, OpenRAIL-M license) into
 * `dist/tts-supertonic3/` right before `npx cap sync ios` bundles `dist/` into the iOS IPA.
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
const TARGET_DIR = path.join(ROOT, 'dist', 'tts-supertonic3');
const ARCHIVE_DIR_NAME = 'sherpa-onnx-supertonic-3-tts-int8-2026-05-11';
const MODEL_URL = `https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/${ARCHIVE_DIR_NAME}.tar.bz2`;
const TMP_DIR = path.join(process.env.RUNNER_TEMP || os.tmpdir(), 'liravo-tts-supertonic3');
const ARCHIVE_PATH = path.join(TMP_DIR, `${ARCHIVE_DIR_NAME}.tar.bz2`);

const REQUIRED_FILES = [
  'duration_predictor.int8.onnx',
  'text_encoder.int8.onnx',
  'vector_estimator.int8.onnx',
  'vocoder.int8.onnx',
  'tts.json',
  'unicode_indexer.bin',
  'voice.bin',
];

fs.rmSync(TARGET_DIR, { recursive: true, force: true });
fs.mkdirSync(TARGET_DIR, { recursive: true });
fs.mkdirSync(TMP_DIR, { recursive: true });

console.log(`[ci-tts] Downloading ${ARCHIVE_DIR_NAME}.tar.bz2...`);
execFileSync('curl', ['-fsSL', '-L', MODEL_URL, '-o', ARCHIVE_PATH], { stdio: 'inherit' });
execFileSync('tar', ['-xjf', ARCHIVE_PATH, '-C', TMP_DIR], { stdio: 'inherit' });

const extractedDir = path.join(TMP_DIR, ARCHIVE_DIR_NAME);
let totalBytes = 0;

for (const fileName of REQUIRED_FILES) {
  const src = path.join(extractedDir, fileName);
  if (!fs.existsSync(src)) {
    throw new Error(`[ci-tts] Missing expected Supertonic-3 file: ${src}`);
  }
  const dest = path.join(TARGET_DIR, fileName);
  fs.copyFileSync(src, dest);
  const size = fs.statSync(dest).size;
  if (size <= 0) {
    throw new Error(`[ci-tts] Empty Supertonic-3 file: ${dest}`);
  }
  totalBytes += size;
}

fs.writeFileSync(
  path.join(TARGET_DIR, 'NOTICE.txt'),
  [
    'Supertonic-3 Multilingual Neural TTS (int8 ONNX)',
    'Upstream model: Supertone/supertonic-3 (OpenRAIL-M License)',
    'Runtime packaging: k2-fsa/sherpa-onnx (Apache-2.0 License)',
    'Bundled for on-device offline speech synthesis in Liravo iOS.',
  ].join('\n') + '\n',
  'utf8'
);

const totalMB = (totalBytes / (1024 * 1024)).toFixed(2);
console.log(
  `[ci-tts] Bundled ${REQUIRED_FILES.length} Supertonic-3 files (${totalMB} MB total) into dist/tts-supertonic3/`
);
