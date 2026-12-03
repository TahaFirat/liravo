#!/usr/bin/env python3
"""
Composites the 5 real @3x Liravo UI captures into Apple App Store 2026 marketing screenshots:
- iPhone 6.7"/6.9" (APP_IPHONE_67): 1290 x 2796 RGB (zero alpha)
- iPad Pro 13" (APP_IPAD_PRO_3GEN_129): 2048 x 2732 RGB (zero alpha)
Generates both Turkish ('tr') and English ('en-US') sets under store_assets/screenshots/.
"""

from pathlib import Path
from typing import List, Tuple
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "store_assets" / "raw"
OUT_ROOT = ROOT / "store_assets" / "screenshots"

FONT_BOLD = [
    r"C:\Windows\Fonts\segoeuib.ttf",
    r"C:\Windows\Fonts\arialbd.ttf",
    "/System/Library/Fonts/SFNS.ttf",
]
FONT_REG = [
    r"C:\Windows\Fonts\segoeui.ttf",
    r"C:\Windows\Fonts\arial.ttf",
    "/System/Library/Fonts/SFNS.ttf",
]


def load_font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont:
    for p in (FONT_BOLD if bold else FONT_REG):
        if Path(p).exists():
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()


SLIDES = [
    {
        "raw": "01_home.png",
        "out": "01_home.png",
        "bg_top": (244, 232, 222),
        "bg_bot": (232, 206, 188),
        "ink": (24, 21, 18),
        "accent": (194, 77, 39),
        "tr": ("Günde 15 Dakika", "Sade ve Odaklı Dil Akışı"),
        "en-US": ("15 Minutes a Day", "Calm, Focused Language Flow"),
    },
    {
        "raw": "02_reader.png",
        "out": "02_reader.png",
        "bg_top": (237, 232, 250),
        "bg_bot": (214, 203, 242),
        "ink": (24, 18, 42),
        "accent": (109, 40, 217),
        "tr": ("PDF & Makale AI Okuyucu", "Cümleye Dokun, Anında Anla"),
        "en-US": ("AI PDF & Article Reader", "Tap Any Sentence for Instant Context"),
    },
    {
        "raw": "03_player.png",
        "out": "03_player.png",
        "bg_top": (22, 26, 36),
        "bg_bot": (11, 14, 20),
        "ink": (248, 250, 252),
        "accent": (235, 118, 76),
        "tr": ("Çift Dilli Dinle & Oku", "Doğal Stüdyo Sesleriyle Hikâyeler"),
        "en-US": ("Bilingual Audio Reader", "Natural Voices & Tap-to-Translate"),
    },
    {
        "raw": "04_explore.png",
        "out": "04_explore.png",
        "bg_top": (228, 239, 234),
        "bg_bot": (201, 223, 214),
        "ink": (18, 40, 32),
        "accent": (14, 122, 109),
        "tr": ("Haber & Dünya Hikâyeleri", "Teknoloji, Bilim ve Klasikler"),
        "en-US": ("News & World Stories", "Tech, Science, Culture & Classics"),
    },
    {
        "raw": "05_speak.png",
        "out": "05_speak.png",
        "bg_top": (247, 236, 220),
        "bg_bot": (238, 214, 184),
        "ink": (28, 22, 16),
        "accent": (194, 77, 39),
        "tr": ("Gerçek Hayat Konuşma", "Anlık Doğal İfade & Skor"),
        "en-US": ("Guided Speaking Missions", "Instant Natural Coaching & Score"),
    },
]


def make_gradient(w: int, h: int, top: Tuple[int, int, int], bot: Tuple[int, int, int]) -> Image.Image:
    # Fast 1px vertical strip stretched horizontally
    strip = Image.new("RGB", (1, h))
    px = strip.load()
    for y in range(h):
        t = y / max(1, h - 1)
        r = int(top[0] + (bot[0] - top[0]) * t)
        g = int(top[1] + (bot[1] - top[1]) * t)
        b = int(top[2] + (bot[2] - top[2]) * t)
        px[0, y] = (r, g, b)
    return strip.resize((w, h), Image.Resampling.BILINEAR)


def rounded_mask(w: int, h: int, radius: int) -> Image.Image:
    m = Image.new("L", (w, h), 0)
    d = ImageDraw.Draw(m)
    d.rounded_rectangle([0, 0, w - 1, h - 1], radius=radius, fill=255)
    return m


def compose_iphone(slide: dict, locale: str, out_path: Path) -> None:
    W, H = 1290, 2796
    canvas = make_gradient(W, H, slide["bg_top"], slide["bg_bot"])
    draw = ImageDraw.Draw(canvas)

    # Headline typography block
    line1, line2 = slide[locale]
    f_title = load_font(94, bold=True)
    f_sub = load_font(54, bold=False)

    b1 = draw.textbbox((0, 0), line1, font=f_title)
    draw.text(((W - (b1[2] - b1[0])) // 2, 155), line1, font=f_title, fill=slide["ink"])

    b2 = draw.textbbox((0, 0), line2, font=f_sub)
    draw.text(((W - (b2[2] - b2[0])) // 2, 285), line2, font=f_sub, fill=slide["accent"])

    # Sleek Titanium Phone Frame with authentic top iOS status bar strip (never overlaps app header!)
    raw_img = Image.open(RAW_DIR / slide["raw"]).convert("RGB")
    screen_w = 990
    status_h = 104
    raw_h = int(screen_w * (raw_img.height / raw_img.width))
    # Keep total screen balanced inside 1290x2796 poster
    total_screen_h = min(2140, raw_h + status_h)
    screen_canvas = Image.new("RGB", (screen_w, total_screen_h), (247, 245, 240))
    raw_resized = raw_img.resize((screen_w, total_screen_h - status_h), Image.Resampling.LANCZOS)
    screen_canvas.paste(raw_resized, (0, status_h))

    # Draw authentic 9:41 status bar + Dynamic Island on clean status bar strip
    sdraw = ImageDraw.Draw(screen_canvas)
    sdraw.text((68, 30), "9:41", font=load_font(36, bold=True), fill=(24, 21, 18))
    di_w, di_h = 256, 58
    sdraw.rounded_rectangle(
        [screen_w // 2 - di_w // 2, 22, screen_w // 2 + di_w // 2, 22 + di_h],
        radius=29,
        fill=(10, 10, 14),
    )
    # Minimal signal bars + battery icon on top-right
    bx = screen_w - 122
    sdraw.rounded_rectangle([bx, 38, bx + 54, 66], radius=7, outline=(24, 21, 18), width=3)
    sdraw.rounded_rectangle([bx + 5, 43, bx + 45, 61], radius=4, fill=(24, 21, 18))
    sdraw.rounded_rectangle([bx + 56, 46, bx + 61, 58], radius=2, fill=(24, 21, 18))

    bezel = 26
    frame_w = screen_w + bezel * 2
    frame_h = total_screen_h + bezel * 2
    fx = (W - frame_w) // 2
    fy = 440

    # Soft shadow
    draw.rounded_rectangle(
        [fx + 14, fy + 26, fx + frame_w + 14, fy + frame_h + 26],
        radius=128,
        fill=(15, 18, 26),
    )
    # Outer Titanium shell
    draw.rounded_rectangle(
        [fx, fy, fx + frame_w, fy + frame_h],
        radius=124,
        fill=(24, 25, 30),
        outline=(84, 86, 94),
        width=5,
    )

    sx, sy = fx + bezel, fy + bezel
    mask = rounded_mask(screen_w, total_screen_h, 100)
    canvas.paste(screen_canvas, (sx, sy), mask)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    canvas.convert("RGB").save(out_path, format="PNG", optimize=True)


def compose_ipad(slide: dict, locale: str, out_path: Path) -> None:
    W, H = 2048, 2732
    canvas = make_gradient(W, H, slide["bg_top"], slide["bg_bot"])
    draw = ImageDraw.Draw(canvas)

    line1, line2 = slide[locale]
    f_title = load_font(108, bold=True)
    f_sub = load_font(60, bold=False)

    b1 = draw.textbbox((0, 0), line1, font=f_title)
    draw.text(((W - (b1[2] - b1[0])) // 2, 130), line1, font=f_title, fill=slide["ink"])

    b2 = draw.textbbox((0, 0), line2, font=f_sub)
    draw.text(((W - (b2[2] - b2[0])) // 2, 275), line2, font=f_sub, fill=slide["accent"])

    raw_img = Image.open(RAW_DIR / slide["raw"]).convert("RGB")
    screen_h = 2120
    screen_w = int(screen_h * (raw_img.width / raw_img.height))
    raw_resized = raw_img.resize((screen_w, screen_h), Image.Resampling.LANCZOS)

    bezel = 30
    frame_w = screen_w + bezel * 2
    frame_h = screen_h + bezel * 2
    fx = (W - frame_w) // 2
    fy = 415

    draw.rounded_rectangle(
        [fx + 16, fy + 24, fx + frame_w + 16, fy + frame_h + 24],
        radius=116,
        fill=(15, 18, 26),
    )
    draw.rounded_rectangle(
        [fx, fy, fx + frame_w, fy + frame_h],
        radius=112,
        fill=(24, 25, 30),
        outline=(84, 86, 94),
        width=6,
    )

    sx, sy = fx + bezel, fy + bezel
    mask = rounded_mask(screen_w, screen_h, 88)
    canvas.paste(raw_resized, (sx, sy), mask)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    canvas.convert("RGB").save(out_path, format="PNG", optimize=True)


def main() -> None:
    for locale in ("tr", "en-US"):
        for s in SLIDES:
            compose_iphone(s, locale, OUT_ROOT / locale / s["out"])
            compose_ipad(s, locale, OUT_ROOT / f"ipad_{locale}" / s["out"])

    # Verify all generated PNGs are strictly RGB with exact Apple dimensions
    count = 0
    for png in OUT_ROOT.rglob("*.png"):
        with Image.open(png) as img:
            assert img.mode == "RGB", f"Alpha found in {png}: {img.mode}"
            assert img.size in ((1290, 2796), (2048, 2732)), f"Wrong size {png}: {img.size}"
            count += 1
    print(f"Verified {count} App Store screenshots (100% RGB zero-alpha, iPhone 6.7\" + iPad 13\").")


if __name__ == "__main__":
    main()
