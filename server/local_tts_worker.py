# -*- coding: utf-8 -*-
"""
Unified Persistent Warm Local RTX 4060 GPU TTS Worker for Sarmal:
- Turkish (`lang == "tr"`): **Anka-TTS (F5-TTS DiT Flow Matching 336M + Vocos 24kHz)** running in BF16 on CUDA
  with 4 broadcast-diction Turkish male studio narrators (`kerem`, `demir`, `mert`, `kaan`) — zero robotic sound!
  (Automatic fallback to Seslen StyleTTS2 only if Anka-TTS is unavailable.)
- English (`lang == "en"`): **Kokoro-82M FP16 ONNX + Misaki US/UK G2P** on CUDA
  with 4 charismatic foreign male studio voices (`bm_lewis`, `am_michael`, `bm_george`, `am_fenrir`).
- Single-pass 24kHz float32 PCM loudness-matched studio stitching + 96kbps Mono MP3 encoding via lameenc!
"""
from __future__ import annotations

import base64
import glob
import json
import os
import re
import sys
import time
import traceback
import warnings

warnings.filterwarnings("ignore")

if hasattr(sys.stdin, "reconfigure"):
    sys.stdin.reconfigure(encoding="utf-8")
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8")

os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")
os.environ.setdefault("OMP_NUM_THREADS", "4")
os.environ.setdefault("PYTORCH_CUDA_ALLOC_CONF", "expandable_segments:True")

SAMPLE_RATE = 24000
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
ANKA_REFS_DIR = os.path.join(BASE_DIR, "models", "anka_refs")

# 4 Distinct Studio Broadcast-Diction Turkish Male Narrators for Anka-TTS
ANKA_MALE_VOICES: dict[str, dict[str, str | None]] = {
    "kerem": {
        "builtin": "male",
        "ref_audio": None,
        "ref_text": None,
    },
    "demir": {
        "builtin": None,
        "ref_audio": os.path.join(ANKA_REFS_DIR, "ref_anadolu.wav"),
        "ref_text": "Anadolu'nun küçük kasabalarında akşam olunca sokaklar birden sessizleşir.",
    },
    "mert": {
        "builtin": None,
        "ref_audio": os.path.join(ANKA_REFS_DIR, "ref_istanbul.wav"),
        "ref_text": "İstanbul'da sabahları vapurla karşıya geçmek, şehrin en eski alışkanlıklarından biri.",
    },
    "kaan": {
        "builtin": None,
        "ref_audio": os.path.join(ANKA_REFS_DIR, "ref_edebi.wav"),
        "ref_text": "Bir kitabı yeniden okumak, aynı metinden farklı bir anlam çıkarmak gibidir.",
    },
}


def register_cuda_dlls() -> None:
    """Register PyPI nvidia/*/bin DLL paths on Windows so onnxruntime CUDAExecutionProvider loads cleanly."""
    if os.name != "nt":
        return
    site_pkgs = os.path.join(sys.prefix, "Lib", "site-packages")
    for bin_dir in glob.glob(os.path.join(site_pkgs, "nvidia", "*", "bin")):
        try:
            os.add_dll_directory(bin_dir)
        except Exception:
            pass
        if bin_dir not in os.environ.get("PATH", ""):
            os.environ["PATH"] = bin_dir + os.pathsep + os.environ.get("PATH", "")


def normalize_loudness(samples, target_rms: float = 0.138):
    """Trim dead air and level RMS loudness so English and Turkish share identical studio volume."""
    import numpy as np

    arr = np.asarray(samples, dtype=np.float32).reshape(-1)
    if arr.size == 0:
        return arr
    abs_arr = np.abs(arr)
    active = np.where(abs_arr > 0.004)[0]
    if active.size > 0:
        pad = int(SAMPLE_RATE * 0.04)
        start = max(0, int(active[0]) - pad)
        end = min(arr.size, int(active[-1]) + pad)
        arr = arr[start:end]

    rms = float(np.sqrt(np.mean(arr * arr))) if arr.size else 0.0
    if rms > 1e-4:
        gain = min(2.4, target_rms / rms)
        arr = arr * gain
    peak = float(np.max(np.abs(arr))) if arr.size else 0.0
    if peak > 0.94:
        arr = arr * (0.94 / peak)
    fade = min(140, arr.size // 4)
    if fade > 1:
        arr[:fade] *= np.linspace(0.0, 1.0, fade, dtype=np.float32)
        arr[-fade:] *= np.linspace(1.0, 0.0, fade, dtype=np.float32)
    return np.clip(arr, -1.0, 1.0)


def encode_mp3_24k_96k(samples, sample_rate: int = SAMPLE_RATE) -> bytes:
    """Encode float32 mono PCM to 24kHz 96kbps Mono MPEG-2 Layer 3 MP3 (header 0xFF 0xF3 0xA4 0xC4)."""
    import lameenc
    import numpy as np

    pcm16 = np.clip(samples * 32767.0, -32768, 32767).astype(np.int16).tobytes()
    enc = lameenc.Encoder()
    enc.set_bit_rate(96)
    enc.set_in_sample_rate(sample_rate)
    enc.set_channels(1)
    enc.set_quality(5)
    return bytes(enc.encode(pcm16) + enc.flush())


def clean_english_text(text: str) -> str:
    s = str(text).strip()
    s = s.replace("“", '"').replace("”", '"').replace("‘", "'").replace("’", "'")
    s = re.sub(r"\s*[—–]\s*", ", ", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s


# Case-insensitive foreign brand / tech / newsroom pronunciation rules for natural Turkish broadcast diction
_TR_BRAND_RULES: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r"\bThe\s+Guardian\b", re.IGNORECASE), "Dı Gardiyın"),
    (re.compile(r"\bNew\s+York\s+Times\b", re.IGNORECASE), "Niv York Tayms"),
    (re.compile(r"\bNew\s+York\b", re.IGNORECASE), "Niv York"),
    (re.compile(r"\bWall\s+Street\b", re.IGNORECASE), "Vol Strit"),
    (re.compile(r"\bSilicon\s+Valley\b", re.IGNORECASE), "Silikon Vadisi"),
    (re.compile(r"\bPremier\s+League\b", re.IGNORECASE), "Premiyer Lig"),
    (re.compile(r"\bChampions\s+League\b", re.IGNORECASE), "Şampiyonlar Ligi"),
    (re.compile(r"\bOpenAI\b", re.IGNORECASE), "Opın Eyay"),
    (re.compile(r"\bChatGPT\b", re.IGNORECASE), "Çet Cipiti"),
    (re.compile(r"\bGPT-(\d+)\b", re.IGNORECASE), r"Cipiti \1"),
    (re.compile(r"\bGPT\b", re.IGNORECASE), "Cipiti"),
    (re.compile(r"\bDeepMind\b", re.IGNORECASE), "Dipmaynd"),
    (re.compile(r"\bDeepSeek\b", re.IGNORECASE), "Dipsik"),
    (re.compile(r"\bMicrosoft\b", re.IGNORECASE), "Maykrosoft"),
    (re.compile(r"\bWindows\b", re.IGNORECASE), "Vindovs"),
    (re.compile(r"\bApple\b", re.IGNORECASE), "Epıl"),
    (re.compile(r"\biPhone\b", re.IGNORECASE), "Ayfon"),
    (re.compile(r"\biPad\b", re.IGNORECASE), "Ayped"),
    (re.compile(r"\bMacBook\b", re.IGNORECASE), "Mekbuk"),
    (re.compile(r"\bGoogle\b", re.IGNORECASE), "Gugıl"),
    (re.compile(r"\bNVIDIA\b", re.IGNORECASE), "Envidya"),
    (re.compile(r"\bSpaceX\b", re.IGNORECASE), "Speys İks"),
    (re.compile(r"\bYouTube\b", re.IGNORECASE), "Yutub"),
    (re.compile(r"\bWhatsApp\b", re.IGNORECASE), "Vatsap"),
    (re.compile(r"\bNetflix\b", re.IGNORECASE), "Netfliks"),
    (re.compile(r"\bSpotify\b", re.IGNORECASE), "Spotifay"),
    (re.compile(r"\bLinkedIn\b", re.IGNORECASE), "Linktin"),
    (re.compile(r"\bPayPal\b", re.IGNORECASE), "Peypal"),
    (re.compile(r"\bGitHub\b", re.IGNORECASE), "Githab"),
    (re.compile(r"\bTwitter\b", re.IGNORECASE), "Tıvitır"),
    (re.compile(r"\bBluetooth\b", re.IGNORECASE), "Blutut"),
    (re.compile(r"\bWi-?Fi\b", re.IGNORECASE), "Vayfay"),
    (re.compile(r"\bAndroid\b", re.IGNORECASE), "Androyd"),
    (re.compile(r"\bCloudflare\b", re.IGNORECASE), "Klavdfler"),
    (re.compile(r"\bAnthropic\b", re.IGNORECASE), "Antropik"),
    (re.compile(r"\bClaude\b", re.IGNORECASE), "Kılod"),
    (re.compile(r"\bGemini\b", re.IGNORECASE), "Ceminay"),
    (re.compile(r"\bPlayStation\b", re.IGNORECASE), "Pley Steyşın"),
    (re.compile(r"\bXbox\b", re.IGNORECASE), "İksbaks"),
    (re.compile(r"\bBitcoin\b", re.IGNORECASE), "Bitkoyin"),
    (re.compile(r"\bEthereum\b", re.IGNORECASE), "Eteryum"),
    (re.compile(r"\bBlockchain\b", re.IGNORECASE), "Blokçeyn"),
    (re.compile(r"\bWashington\b", re.IGNORECASE), "Vaşington"),
    (re.compile(r"\bHollywood\b", re.IGNORECASE), "Holivud"),
    (re.compile(r"\bStartup\b", re.IGNORECASE), "Startap"),
    (re.compile(r"\bPodcast\b", re.IGNORECASE), "Podkest"),
    (re.compile(r"\bOnline\b", re.IGNORECASE), "Onlayn"),
    (re.compile(r"\bOffline\b", re.IGNORECASE), "Oflayn"),
]

# Case-sensitive uppercase acronyms so ordinary Turkish words are NEVER touched
_TR_ACRONYM_RULES: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r"\bAI\b"), "Eyay"),
    (re.compile(r"\bBBC\b"), "Bibisi"),
    (re.compile(r"\bCNN\b"), "Sienen"),
    (re.compile(r"\bCEO\b"), "Siyo"),
    (re.compile(r"\bCTO\b"), "Sitiyo"),
    (re.compile(r"\bCFO\b"), "Sifiyo"),
    (re.compile(r"\bGPU\b"), "Cipiyu"),
    (re.compile(r"\bCPU\b"), "Sipiyu"),
    (re.compile(r"\bAPI\b"), "Eypiay"),
    (re.compile(r"\bUSB\b"), "Yuesbi"),
    (re.compile(r"\bPDF\b"), "Pidiyef"),
    (re.compile(r"\biOS\b"), "Ayos"),
    (re.compile(r"\bFBI\b"), "Efbiay"),
    (re.compile(r"\bCIA\b"), "Siayey"),
    (re.compile(r"\bUSA\b"), "Amerika"),
    (re.compile(r"\bUK\b"), "Birleşik Krallık"),
]


def clean_turkish_text(text: str) -> str:
    s = str(text).strip()
    s = s.replace("“", '"').replace("”", '"').replace("‘", "'").replace("’", "'")
    s = re.sub(r"\s*[—–]\s*", ", ", s)
    for pat, repl in _TR_BRAND_RULES:
        s = pat.sub(repl, s)
    for pat, repl in _TR_ACRONYM_RULES:
        s = pat.sub(repl, s)
    s = re.sub(r"\s+", " ", s).strip()
    # Ensure crisp terminal punctuation so F5-TTS never rushes the final word
    if s and s[-1] not in ".!?…":
        s += "."
    return s


def init_engines():
    register_cuda_dlls()
    import onnxruntime as ort

    ort.set_default_logger_severity(3)
    if hasattr(ort, "preload_dlls"):
        try:
            ort.preload_dlls()
        except Exception:
            pass

    providers_avail = ort.get_available_providers()
    want_ort_cuda = "CUDAExecutionProvider" in providers_avail
    ort_providers = (
        [("CUDAExecutionProvider", {"arena_extend_strategy": "kSameAsRequested"}), "CPUExecutionProvider"]
        if want_ort_cuda
        else ["CPUExecutionProvider"]
    )

    # 1. Initialize Primary Turkish Engine: Anka-TTS (F5-TTS Flow Matching DiT 336M on CUDA BF16!)
    anka = None
    anka_bf16 = False
    tr_provider = "unavailable"
    tr_engine_name = "none"
    try:
        import torch
        from anka import AnkaTTS

        dev = "cuda" if torch.cuda.is_available() else "cpu"
        anka = AnkaTTS.from_pretrained("anka-tts/v0.1", device=dev, progress=False)
        if dev == "cuda":
            anka._engine.ema_model.to(dtype=torch.bfloat16)
            anka_bf16 = True
            with torch.inference_mode(), torch.amp.autocast("cuda", dtype=torch.bfloat16):
                _ = anka.synthesize(
                    "Merhaba.",
                    voice="male",
                    speed=0.92,
                    nfe_step=16,
                    seed=42,
                    progress=False,
                    validate_reference=False,
                )
            tr_provider = "CUDA-BF16"
        else:
            _ = anka.synthesize(
                "Merhaba.",
                voice="male",
                speed=0.92,
                nfe_step=16,
                seed=42,
                progress=False,
                validate_reference=False,
            )
            tr_provider = "CPU"
        tr_engine_name = "anka-f5-tr"
    except Exception as err:
        sys.stderr.write(f"[tts-worker] Anka-TTS init skipped ({err}); falling back to Seslen.\n")
        sys.stderr.flush()
        anka = None

    # Optional fallback Turkish engine if Anka-TTS is unavailable
    seslen = None
    if anka is None:
        try:
            from seslen_tts import Seslen

            seslen = Seslen(is_parcacigi=4, denetim=False)
            _ = seslen.tum("Merhaba.", ses="ege", ton="notr")
            tr_provider = "CPUExecutionProvider"
            tr_engine_name = "seslen-tr"
        except Exception as err:
            sys.stderr.write(f"[tts-worker] Seslen fallback init failed: {err}\n")
            sys.stderr.flush()

    # 2. Initialize English Studio Engine: Kokoro-82M FP16 ONNX + Misaki US/UK G2P
    kokoro = None
    g2p_us = None
    g2p_gb = None
    en_provider = "unavailable"
    kokoro_model = os.path.join(BASE_DIR, "models", "kokoro", "kokoro-v1.0.fp16-gpu.onnx")
    kokoro_voices = os.path.join(BASE_DIR, "models", "kokoro", "voices-v1.0.bin")

    if os.path.exists(kokoro_model) and os.path.exists(kokoro_voices):
        try:
            from kokoro_onnx import Kokoro
            from misaki import en as misaki_en

            se_k = ort.SessionOptions()
            se_k.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
            k_sess = ort.InferenceSession(kokoro_model, se_k, providers=ort_providers)
            kokoro = Kokoro.from_session(k_sess, kokoro_voices)
            g2p_us = misaki_en.G2P(trf=False, british=False, fallback=None)
            g2p_gb = misaki_en.G2P(trf=False, british=True, fallback=None)
            en_provider = (
                "CUDAExecutionProvider"
                if "CUDAExecutionProvider" in k_sess.get_providers()
                else "CPUExecutionProvider"
            )
            ph, _ = g2p_gb("Hello.")
            if ph:
                _ = kokoro.create(ph, voice="bm_lewis", speed=1.0, is_phonemes=True)
        except Exception as err:
            sys.stderr.write(f"[tts-worker] Kokoro init skipped: {err}\n")
            sys.stderr.flush()
            kokoro = None
            en_provider = "unavailable"

    return {
        "anka": anka,
        "anka_bf16": anka_bf16,
        "seslen": seslen,
        "tr_engine": tr_engine_name,
        "tr_provider": tr_provider,
        "kokoro": kokoro,
        "g2p_us": g2p_us,
        "g2p_gb": g2p_gb,
        "en_provider": en_provider,
    }


def synth_turkish_pcm(engines, text: str, voice: str, speed: float):
    clean = clean_turkish_text(text)
    if not clean:
        raise ValueError("Empty Turkish text")

    anka = engines["anka"]
    if anka is not None:
        import torch

        spec = ANKA_MALE_VOICES.get(voice) or ANKA_MALE_VOICES["mert"]
        # Map learner speed (0.86 / 0.98 / 1.08) to Anka's crisp broadcast diction range (0.82 / 0.92 / 1.02)
        anka_speed = max(0.80, min(1.06, speed * 0.94))
        nfe_step = 20

        use_ref = bool(spec["ref_audio"] and spec["ref_text"] and os.path.exists(str(spec["ref_audio"])))
        ctx = (
            torch.amp.autocast("cuda", dtype=torch.bfloat16)
            if engines["anka_bf16"]
            else torch.inference_mode()
        )
        with torch.inference_mode(), ctx:
            if use_ref:
                wav = anka.synthesize(
                    clean,
                    ref_audio=str(spec["ref_audio"]),
                    ref_text=str(spec["ref_text"]),
                    speed=anka_speed,
                    nfe_step=nfe_step,
                    seed=42,
                    progress=False,
                    validate_reference=False,
                )
            else:
                wav = anka.synthesize(
                    clean,
                    voice=str(spec["builtin"] or "male"),
                    speed=anka_speed,
                    nfe_step=nfe_step,
                    seed=42,
                    progress=False,
                    validate_reference=False,
                )
        return normalize_loudness(wav)

    seslen = engines["seslen"]
    if seslen is not None:
        wav = seslen.tum(clean, ses="ege", ton="notr", hiz=max(0.80, min(1.25, speed)))
        return normalize_loudness(wav)

    raise RuntimeError("No local Turkish TTS engine available")


def synth_english_pcm(engines, text: str, voice: str, speed: float):
    kokoro = engines["kokoro"]
    if kokoro is None:
        raise RuntimeError("Kokoro local engine unavailable")
    clean = clean_english_text(text)
    if not clean:
        raise ValueError("Empty English text")
    is_british = voice.startswith("b")
    g2p = engines["g2p_gb"] if is_british else engines["g2p_us"]
    phonemes, _ = g2p(clean)
    if not phonemes or not phonemes.strip():
        raise ValueError("Empty phonemes from Misaki")
    filtered = "".join(ch for ch in phonemes if ch in kokoro.tokenizer.vocab).strip()
    if not filtered:
        raise ValueError("No valid Kokoro phoneme tokens")
    samples, _sr = kokoro.create(
        filtered, voice=voice, speed=max(0.75, min(1.28, speed)), is_phonemes=True
    )
    return normalize_loudness(samples)


def main():
    import numpy as np

    t_boot = time.perf_counter()
    try:
        engines = init_engines()
    except Exception as exc:
        err_payload = {"ready": False, "error": str(exc), "trace": traceback.format_exc()}
        sys.stdout.write(json.dumps(err_payload, ensure_ascii=False) + "\n")
        sys.stdout.flush()
        sys.exit(1)

    boot_ms = int((time.perf_counter() - t_boot) * 1000)
    ready_payload = {
        "ready": True,
        "tr_engine": engines["tr_engine"],
        "tr_provider": engines["tr_provider"],
        "en_provider": engines["en_provider"],
        "has_kokoro": engines["kokoro"] is not None,
        "has_anka": engines["anka"] is not None,
        "boot_ms": boot_ms,
        "tr_voices": list(ANKA_MALE_VOICES.keys()),
    }
    sys.stdout.write(json.dumps(ready_payload, ensure_ascii=False) + "\n")
    sys.stdout.flush()

    for raw_line in sys.stdin:
        line = raw_line.strip()
        if not line:
            continue
        req_id = None
        try:
            req = json.loads(line)
            req_id = req.get("id")
            op = req.get("op", "single")
            t0 = time.perf_counter()

            if op == "stitch":
                steps = req.get("steps", [])
                en_voice = str(req.get("en_voice", "bm_lewis"))
                tr_voice = str(req.get("tr_voice", "kerem"))
                speed = float(req.get("speed", 0.98))
                pieces = []
                for step in steps:
                    st_text = str(step.get("text", "")).strip()
                    st_lang = str(step.get("lang", "en")).lower()
                    pause_ms = int(step.get("pauseAfterMs", 400))
                    if not st_text:
                        continue
                    if st_lang == "tr":
                        pcm = synth_turkish_pcm(engines, st_text, tr_voice, speed)
                    elif st_lang == "en":
                        pcm = synth_english_pcm(engines, st_text, en_voice, speed)
                    else:
                        raise ValueError(f"Unsupported local stitch lang: {st_lang}")
                    pieces.append(pcm)
                    if pause_ms > 0:
                        pieces.append(np.zeros(int(SAMPLE_RATE * pause_ms / 1000), dtype=np.float32))
                if not pieces:
                    raise ValueError("Empty stitch output")
                combined = np.concatenate(pieces)
                mp3_bytes = encode_mp3_24k_96k(combined, SAMPLE_RATE)
                elapsed_ms = int((time.perf_counter() - t0) * 1000)
                resp = {
                    "id": req_id,
                    "ok": True,
                    "mp3_b64": base64.b64encode(mp3_bytes).decode("ascii"),
                    "ms": elapsed_ms,
                    "provider": f"kokoro({engines['en_provider']})+{engines['tr_engine']}({engines['tr_provider']})",
                }
            else:
                text = str(req.get("text", "")).strip()
                lang = str(req.get("lang", "tr")).lower()
                voice = str(req.get("voice", "kerem" if lang == "tr" else "bm_lewis")).strip()
                speed = float(req.get("speed", 0.98))
                if lang == "tr":
                    pcm = synth_turkish_pcm(engines, text, voice, speed)
                    prov = f"{engines['tr_engine']}({engines['tr_provider']})"
                elif lang == "en":
                    pcm = synth_english_pcm(engines, text, voice, speed)
                    prov = f"kokoro({engines['en_provider']})"
                else:
                    raise ValueError(f"Unsupported local lang: {lang}")

                mp3_bytes = encode_mp3_24k_96k(pcm, SAMPLE_RATE)
                elapsed_ms = int((time.perf_counter() - t0) * 1000)
                resp = {
                    "id": req_id,
                    "ok": True,
                    "mp3_b64": base64.b64encode(mp3_bytes).decode("ascii"),
                    "ms": elapsed_ms,
                    "provider": prov,
                }
        except Exception as exc:
            resp = {
                "id": req_id,
                "ok": False,
                "error": str(exc),
            }

        sys.stdout.write(json.dumps(resp, ensure_ascii=False) + "\n")
        sys.stdout.flush()


if __name__ == "__main__":
    main()
