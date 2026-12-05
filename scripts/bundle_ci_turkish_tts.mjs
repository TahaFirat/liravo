#!/usr/bin/env node
/**
 * CI-only helper (invoked at the end of `npm run build` on GitHub Actions macOS runner):
 * Downloads the CC0 Turkish neural voice model (`vits-piper-tr_TR-fahrettin-medium`)
 * into `dist/tts-tr/` right before `npx cap sync ios` bundles `dist/` into the iOS IPA.
 * No-ops during local development so the local workspace stays lightweight.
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
const MODEL_URL =
  'https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/vits-piper-tr_TR-fahrettin-medium.tar.bz2';
const TMP_DIR = path.join(process.env.RUNNER_TEMP || os.tmpdir(), 'liravo-tts-tr');
const ARCHIVE_PATH = path.join(TMP_DIR, 'model.tar.bz2');

fs.mkdirSync(TARGET_DIR, { recursive: true });
fs.mkdirSync(TMP_DIR, { recursive: true });

console.log('[ci-tts] Downloading vits-piper-tr_TR-fahrettin-medium...');
execFileSync('curl', ['-fsSL', '-L', MODEL_URL, '-o', ARCHIVE_PATH], { stdio: 'inherit' });
execFileSync('tar', ['-xjf', ARCHIVE_PATH, '-C', TMP_DIR], { stdio: 'inherit' });

const extractedDir = path.join(TMP_DIR, 'vits-piper-tr_TR-fahrettin-medium');
const modelSrc = path.join(extractedDir, 'tr_TR-fahrettin-medium.onnx');
const tokensSrc = path.join(extractedDir, 'tokens.txt');

fs.copyFileSync(modelSrc, path.join(TARGET_DIR, 'tr_TR-fahrettin-medium.onnx'));
fs.copyFileSync(tokensSrc, path.join(TARGET_DIR, 'tokens.txt'));

const modelSizeMB = (fs.statSync(path.join(TARGET_DIR, 'tr_TR-fahrettin-medium.onnx')).size / (1024 * 1024)).toFixed(2);
console.log(`[ci-tts] Bundled tr_TR-fahrettin-medium.onnx (${modelSizeMB} MB) + tokens.txt into dist/tts-tr/`);
