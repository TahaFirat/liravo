#!/usr/bin/env python3
"""
Generates App Store compliant iOS visual assets for Liravo:
- ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png (1024x1024 RGB, NO alpha)
- public/icon-512.png (512x512 RGB)
- ios/App/App/Assets.xcassets/Splash.imageset/splash-2732x2732*.png (2732x2732 RGB)
"""

import math
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
APPICON_PATH = ROOT / "ios" / "App" / "App" / "Assets.xcassets" / "AppIcon.appiconset" / "AppIcon-512@2x.png"
SPLASH_DIR = ROOT / "ios" / "App" / "App" / "Assets.xcassets" / "Splash.imageset"
PUBLIC_ICON = ROOT / "public" / "icon-512.png"


def render_spiral_points(cx: float, cy: float, max_r: float, turns: float = 1.72, steps: int = 360):
    pts = []
    # Smooth golden/Archimedean acoustic spiral matching SarmalLogo.tsx
    start_angle = -math.pi * 0.52
    total_angle = turns * 2.0 * math.pi
    for i in range(steps + 1):
        t = i / steps
        # Ease radius gently so the inner coil is luminous and balanced
        r = max_r * (0.04 + 0.96 * (t ** 1.08))
        ang = start_angle + t * total_angle
        pts.append((cx + math.cos(ang) * r, cy + math.sin(ang) * r))
    return pts


def draw_thick_curve(draw: ImageDraw.ImageDraw, pts, width: int, color):
    r = width / 2.0
    for i in range(len(pts) - 1):
        draw.line([pts[i], pts[i + 1]], fill=color, width=width)
        x, y = pts[i]
        draw.ellipse([x - r, y - r, x + r, y + r], fill=color)
    x, y = pts[-1]
    draw.ellipse([x - r, y - r, x + r, y + r], fill=color)


def draw_liravo_icon(size: int, is_splash: bool = False) -> Image.Image:
    scale = 2 if size <= 1024 else 1
    w = size * scale
    h = size * scale

    if is_splash:
        bg = Image.new("RGB", (w, h), (247, 245, 240))  # Warm Alabaster #F7F5F0
    else:
        # Rich sculpted warm vermilion-terracotta -> deep sienna diagonal gradient (zero alpha)
        bg = Image.new("RGB", (w, h), (194, 77, 39))
        px = bg.load()
        for y in range(h):
            ty = y / max(1, h - 1)
            for x in range(w):
                tx = x / max(1, w - 1)
                t = 0.58 * ty + 0.42 * tx
                # Subtle radial warm highlight near upper-left
                dx = (tx - 0.28)
                dy = (ty - 0.24)
                glow = max(0.0, 1.0 - math.sqrt(dx * dx + dy * dy) * 1.35) * 26.0
                r = min(255, max(0, int(216 - 58 * t + glow)))
                g = min(255, max(0, int(92 - 36 * t + glow * 0.65)))
                b = min(255, max(0, int(50 - 20 * t + glow * 0.35)))
                px[x, y] = (r, g, b)

    overlay = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    cx, cy = w / 2.0, h / 2.0

    if is_splash:
        # Sculpted rounded terracotta emblem centered on alabaster canvas
        badge_r = int(w * 0.105)
        draw.rounded_rectangle(
            [cx - badge_r, cy - badge_r, cx + badge_r, cy + badge_r],
            radius=int(badge_r * 0.58),
            fill=(194, 77, 39, 255),
        )
        max_r = badge_r * 0.62
        stroke = max(12, int(badge_r * 0.18))
        pts = render_spiral_points(cx, cy, max_r)
        draw_thick_curve(draw, pts, stroke, (255, 252, 247, 255))
        dot_r = stroke * 0.58
        draw.ellipse([cx - dot_r, cy - dot_r, cx + dot_r, cy + dot_r], fill=(255, 252, 247, 255))
    else:
        # Subtle warm specular halo ring behind the spiral
        halo_r = int(w * 0.39)
        draw.ellipse(
            [cx - halo_r, cy - halo_r, cx + halo_r, cy + halo_r],
            fill=(255, 248, 240, 18),
            outline=(255, 248, 240, 42),
            width=max(4, w // 180),
        )

        max_r = w * 0.315
        stroke = int(w * 0.068)
        # Soft drop shadow under spiral for tactile sculpted depth
        shadow_pts = render_spiral_points(cx, cy + w * 0.016, max_r)
        draw_thick_curve(draw, shadow_pts, stroke, (95, 28, 12, 72))

        # Pure warm-white acoustic spiral
        pts = render_spiral_points(cx, cy, max_r)
        draw_thick_curve(draw, pts, stroke, (255, 253, 249, 255))

        # Crisp center focal dot
        dot_r = stroke * 0.54
        draw.ellipse(
            [cx - dot_r, cy - dot_r, cx + dot_r, cy + dot_r],
            fill=(255, 253, 249, 255),
        )

    composited = Image.alpha_composite(bg.convert("RGBA"), overlay).convert("RGB")
    if scale > 1:
        composited = composited.resize((size, size), Image.Resampling.LANCZOS)
    return composited


def main() -> None:
    APPICON_PATH.parent.mkdir(parents=True, exist_ok=True)
    icon = draw_liravo_icon(1024, is_splash=False)
    assert icon.mode == "RGB" and icon.size == (1024, 1024)
    icon.save(APPICON_PATH, format="PNG", optimize=True)

    PUBLIC_ICON.parent.mkdir(parents=True, exist_ok=True)
    icon.resize((512, 512), Image.Resampling.LANCZOS).save(PUBLIC_ICON, format="PNG", optimize=True)

    SPLASH_DIR.mkdir(parents=True, exist_ok=True)
    splash = draw_liravo_icon(2732, is_splash=True)
    for fname in ("splash-2732x2732.png", "splash-2732x2732-1.png", "splash-2732x2732-2.png"):
        splash.save(SPLASH_DIR / fname, format="PNG", optimize=True)

    with Image.open(APPICON_PATH) as check:
        print(f"Verified AppIcon: {APPICON_PATH} | size={check.size} mode={check.mode}")


if __name__ == "__main__":
    main()
