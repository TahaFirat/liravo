#!/usr/bin/env python3
"""
Liravo — Store Pre-Flight Audit (App Store 2026 + Capacitor iOS + Privacy Guard).
"""

import plistlib
import re
import sys
from pathlib import Path
from typing import List, Tuple
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent


def run_audit() -> List[Tuple[str, bool, str]]:
    results: List[Tuple[str, bool, str]] = []

    def check(name: str, ok: bool, detail: str) -> None:
        results.append((name, ok, detail))

    cap_cfg = ROOT / "capacitor.config.ts"
    cap_text = cap_cfg.read_text(encoding="utf-8") if cap_cfg.exists() else ""
    check(
        "Capacitor Config (com.tahafirat.liravo, Liravo, dist)",
        "com.tahafirat.liravo" in cap_text and "Liravo" in cap_text and "webDir: 'dist'" in cap_text,
        "capacitor.config.ts",
    )

    info_path = ROOT / "ios" / "App" / "App" / "Info.plist"
    try:
        info = plistlib.loads(info_path.read_bytes())
        check(
            "Info.plist versions & display name",
            info.get("CFBundleDisplayName") == "Liravo"
            and info.get("CFBundleShortVersionString") == "$(MARKETING_VERSION)"
            and info.get("CFBundleVersion") == "$(CURRENT_PROJECT_VERSION)",
            "ios/App/App/Info.plist",
        )
        check(
            "Info.plist ITSAppUsesNonExemptEncryption = false",
            info.get("ITSAppUsesNonExemptEncryption") is False,
            "ios/App/App/Info.plist",
        )
        check(
            "Info.plist arm64 + audio background mode + Mic/Speech descriptions",
            "arm64" in info.get("UIRequiredDeviceCapabilities", [])
            and "audio" in info.get("UIBackgroundModes", [])
            and len(info.get("NSMicrophoneUsageDescription", "")) > 15
            and len(info.get("NSSpeechRecognitionUsageDescription", "")) > 15,
            "ios/App/App/Info.plist",
        )
        forbidden = (
            "NSUserTrackingUsageDescription",
            "NSLocationWhenInUseUsageDescription",
            "NSContactsUsageDescription",
        )
        leaked = [k for k in forbidden if k in info]
        check("Info.plist Zero tracking/unused permissions", len(leaked) == 0, "Clean" if not leaked else str(leaked))
    except Exception as exc:
        check("Info.plist valid XML plist", False, str(exc))

    priv_path = ROOT / "ios" / "App" / "App" / "PrivacyInfo.xcprivacy"
    try:
        priv = plistlib.loads(priv_path.read_bytes())
        check(
            "PrivacyInfo.xcprivacy (NSPrivacyTracking = false)",
            priv.get("NSPrivacyTracking") is False and len(priv.get("NSPrivacyAccessedAPITypes", [])) >= 3,
            "ios/App/App/PrivacyInfo.xcprivacy",
        )
    except Exception as exc:
        check("PrivacyInfo.xcprivacy check", False, str(exc))

    pbx_path = ROOT / "ios" / "App" / "App.xcodeproj" / "project.pbxproj"
    pbx_text = pbx_path.read_text(encoding="utf-8") if pbx_path.exists() else ""
    check(
        "project.pbxproj links PrivacyInfo.xcprivacy",
        "PrivacyInfo.xcprivacy in Resources" in pbx_text,
        "project.pbxproj",
    )
    targets = re.findall(r"IPHONEOS_DEPLOYMENT_TARGET\s*=\s*([0-9.]+)\s*;", pbx_text)
    check(
        "IPHONEOS_DEPLOYMENT_TARGET >= 16.0",
        bool(targets) and all(float(t) >= 16.0 for t in targets),
        f"targets={targets}",
    )

    icon_path = ROOT / "ios" / "App" / "App" / "Assets.xcassets" / "AppIcon.appiconset" / "AppIcon-512@2x.png"
    try:
        with Image.open(icon_path) as img:
            check(
                "AppIcon-512@2x.png is 1024x1024 RGB zero-alpha",
                img.size == (1024, 1024) and img.mode == "RGB",
                f"size={img.size}, mode={img.mode}",
            )
    except Exception as exc:
        check("AppIcon check", False, str(exc))

    secret_globs = ("*.p8", "*.p12", "*.mobileprovision")
    found_secrets = [
        str(p.relative_to(ROOT))
        for g in secret_globs
        for p in ROOT.rglob(g)
        if "node_modules" not in p.parts and ".venv-tts" not in p.parts
    ]
    check("Zero signing secrets in repo", len(found_secrets) == 0, "Clean" if not found_secrets else str(found_secrets))

    return results


def main() -> None:
    results = run_audit()
    failed = 0
    print("\n=== Liravo — Store Pre-Flight Audit ===")
    for name, ok, detail in results:
        tag = "PASS" if ok else "FAIL"
        if not ok:
            failed += 1
        print(f"[{tag}] {name} — {detail}")
    print(f"\nSummary: {len(results) - failed}/{len(results)} checks passed.\n")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
