"""Generate Trivial PWA PNG and SVG icons into src/public/icons/.

Uses Pillow (PIL) with 4x supersampling and pure geometric vector paths so the
output is crisp, reproducible, and independent of system fonts.
"""

from __future__ import annotations

from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "src" / "public" / "icons"

BG_DARK = (9, 13, 22, 255)          # #090d16 chalkboard background
AMBER = (245, 158, 11)              # #f59e0b Tailwind amber-500
EMERALD = (16, 185, 129)            # #10b981 Tailwind emerald-500
BORDER_SUBTLE = (30, 41, 59, 255)   # #1e293b slate-800


def _make_diagonal_gradient(size: int) -> Image.Image:
    """Create a top-left amber to bottom-right emerald RGBA gradient image."""
    grad = Image.new("RGBA", (size, size))
    px = grad.load()
    denom = max(1, 2 * (size - 1))
    for y in range(size):
        for x in range(size):
            t = (x + y) / denom
            r = int(round(AMBER[0] + (EMERALD[0] - AMBER[0]) * t))
            g = int(round(AMBER[1] + (EMERALD[1] - AMBER[1]) * t))
            b = int(round(AMBER[2] + (EMERALD[2] - AMBER[2]) * t))
            px[x, y] = (r, g, b, 255)
    return grad


def _draw_thick_segment(
    draw: ImageDraw.ImageDraw,
    p0: tuple[float, float],
    p1: tuple[float, float],
    width: float,
    fill: tuple[int, int, int, int],
) -> None:
    """Draw a smooth round-capped thick line segment."""
    draw.line([p0, p1], fill=fill, width=int(round(width)))
    r = width / 2.0
    for cx, cy in (p0, p1):
        draw.ellipse((cx - r, cy - r, cx + r, cy + r), fill=fill)


def _render_icon(size: int, *, maskable: bool = False, rounded_outer: bool = True) -> Image.Image:
    scale = 4
    s = size * scale
    canvas = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    draw = ImageDraw.Draw(canvas)

    # Outer dark chalkboard plate
    if maskable or not rounded_outer:
        draw.rectangle((0, 0, s, s), fill=BG_DARK)
    else:
        outer_radius = int(round(s * 0.22))
        draw.rounded_rectangle((0, 0, s - 1, s - 1), radius=outer_radius, fill=BG_DARK)
        # Subtle inner rim for crisp definition on dark wallpapers
        rim = max(2, int(round(s * 0.012)))
        draw.rounded_rectangle(
            (rim, rim, s - 1 - rim, s - 1 - rim),
            radius=max(1, outer_radius - rim),
            outline=BORDER_SUBTLE,
            width=rim,
        )

    # Inner amber -> emerald rounded badge
    # Maskable uses 54% width so all corners stay comfortably inside Android's 80% safe circle.
    badge_ratio = 0.54 if maskable else 0.74
    badge_size = int(round(s * badge_ratio))
    badge_offset = (s - badge_size) // 2
    badge_radius = int(round(badge_size * 0.24))

    grad = _make_diagonal_gradient(badge_size)
    mask = Image.new("L", (badge_size, badge_size), 0)
    mask_draw = ImageDraw.Draw(mask)
    mask_draw.rounded_rectangle((0, 0, badge_size - 1, badge_size - 1), radius=badge_radius, fill=255)
    canvas.paste(grad, (badge_offset, badge_offset), mask)

    # Geometric ∀ (For All) symbol centered inside the badge
    cx = s / 2.0
    cy = s / 2.0
    glyph_h = badge_size * 0.56
    glyph_w = badge_size * 0.52
    stroke = badge_size * 0.105

    y_top = cy - glyph_h * 0.48
    y_bot = cy + glyph_h * 0.52
    x_left = cx - glyph_w / 2.0
    x_right = cx + glyph_w / 2.0

    # Left and right legs meeting at the bottom apex
    _draw_thick_segment(draw, (x_left, y_top), (cx, y_bot), stroke, BG_DARK)
    _draw_thick_segment(draw, (x_right, y_top), (cx, y_bot), stroke, BG_DARK)

    # Horizontal crossbar at 42% down from top
    bar_t = 0.42
    y_bar = y_top + (y_bot - y_top) * bar_t
    x_bar_left = x_left + (cx - x_left) * bar_t
    x_bar_right = x_right + (cx - x_right) * bar_t
    _draw_thick_segment(draw, (x_bar_left, y_bar), (x_bar_right, y_bar), stroke * 0.92, BG_DARK)

    return canvas.resize((size, size), Image.Resampling.LANCZOS)


SVG_ICON = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" role="img" aria-label="Trivial">
  <defs>
    <linearGradient id="trivialGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#f59e0b" />
      <stop offset="100%" stop-color="#10b981" />
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="112" fill="#090d16" />
  <rect x="6" y="6" width="500" height="500" rx="106" fill="none" stroke="#1e293b" stroke-width="6" />
  <rect x="66" y="66" width="380" height="380" rx="92" fill="url(#trivialGrad)" />
  <g fill="none" stroke="#090d16" stroke-linecap="round" stroke-linejoin="round">
    <path d="M 157 154 L 256 367 L 355 154" stroke-width="40" />
    <line x1="198" y1="243" x2="314" y2="243" stroke-width="36" />
  </g>
</svg>
"""


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    specs = [
        ("icon-192.png", 192, False, True),
        ("icon-512.png", 512, False, True),
        ("icon-maskable-192.png", 192, True, False),
        ("icon-maskable-512.png", 512, True, False),
        ("apple-touch-icon-180.png", 180, False, False),
    ]
    for filename, size, maskable, rounded in specs:
        img = _render_icon(size, maskable=maskable, rounded_outer=rounded)
        out_path = OUT_DIR / filename
        img.save(out_path, format="PNG", optimize=True)
        print(f"Generated {out_path.relative_to(ROOT)} ({size}x{size}, {out_path.stat().st_size} bytes)")

    svg_path = OUT_DIR / "icon.svg"
    svg_path.write_text(SVG_ICON, encoding="utf-8")
    print(f"Generated {svg_path.relative_to(ROOT)} ({svg_path.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
