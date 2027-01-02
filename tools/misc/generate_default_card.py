#!/usr/bin/env python3
"""
Generate the blueprint-style default social card (1200x630) and raster favicon
derivatives for the Chaos theme exampleSite.

Design language mirrors the main site's Kinari-iro (#FBFAF5) card and Lorenz
attractor motif, re-rendered as an architectural/typographic drafting blueprint
using Ai-iro (#165E83) technical lines and Suo (#9E3D3F) focal markers.

Requires: rsvg-convert (librsvg) and magick (ImageMagick) for ICO export.
"""

import math
import os
import subprocess
import tempfile


def integrate_lorenz(steps=3600, dt=0.006, sigma=10.0, rho=28.0, beta=8.0 / 3.0):
    """RK4 integration of the Lorenz system, returning (x, y, z) points."""
    x, y, z = 0.1, 0.0, 0.0
    # Warm-up onto the attractor
    for _ in range(1200):
        x, y, z = rk4_step(x, y, z, dt, sigma, rho, beta)
    pts = []
    for _ in range(steps):
        x, y, z = rk4_step(x, y, z, dt, sigma, rho, beta)
        pts.append((x, y, z))
    return pts


def rk4_step(x, y, z, dt, s, r, b):
    def f(px, py, pz):
        return (s * (py - px), px * (r - pz) - py, px * py - b * pz)

    k1 = f(x, y, z)
    k2 = f(x + 0.5 * dt * k1[0], y + 0.5 * dt * k1[1], z + 0.5 * dt * k1[2])
    k3 = f(x + 0.5 * dt * k2[0], y + 0.5 * dt * k2[1], z + 0.5 * dt * k2[2])
    k4 = f(x + dt * k3[0], y + dt * k3[1], z + dt * k3[2])
    return (
        x + dt / 6.0 * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]),
        y + dt / 6.0 * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]),
        z + dt / 6.0 * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2]),
    )


def build_card_svg():
    pts_a = integrate_lorenz(steps=2200, dt=0.0055)
    # Lorenz system is invariant under (x, y, z) -> (-x, -y, z); pairing the
    # mirrored trajectory keeps both butterfly wings visually balanced.
    pts_b = [(-px, -py, pz) for px, py, pz in pts_a]
    # Project onto (x, z), centered on the right half around (885, 318)
    cx, cy = 885.0, 318.0
    scale_x = 11.4
    scale_z = 8.4
    z_mid = 25.5

    # Split into layered trajectory passes so inner/outer orbits carry subtle depth
    chunks = 4
    pass_styles = [
        ("#165E83", 0.22, 0.85),
        ("#165E83", 0.40, 1.05),
        ("#165E83", 0.62, 1.2),
        ("#1E50A2", 0.82, 1.35),
    ]
    orbit_paths = []
    for pts in (pts_a, pts_b):
        chunk_len = len(pts) // chunks
        for i in range(chunks):
            sub = pts[i * chunk_len : (i + 1) * chunk_len + 1]
            coords = " ".join(
                f"{cx + px * scale_x:.1f},{cy - (pz - z_mid) * scale_z:.1f}"
                for px, _, pz in sub[::2]
            )
            color, opacity, width = pass_styles[i]
            orbit_paths.append(
                f'    <polyline points="{coords}" fill="none" stroke="{color}" '
                f'stroke-opacity="{opacity}" stroke-width="{width}" '
                f'stroke-linecap="round" stroke-linejoin="round"/>'
            )

    # Analytical fixed points C- / C+ and saddle O
    fp_x = math.sqrt((8.0 / 3.0) * (28.0 - 1.0))  # ~8.485
    fp_z = 27.0
    c_left = (cx - fp_x * scale_x, cy - (fp_z - z_mid) * scale_z)
    c_right = (cx + fp_x * scale_x, cy - (fp_z - z_mid) * scale_z)
    saddle = (cx, cy - (0.0 - z_mid) * scale_z - 38.0)

    # Drafting grid lines (lighter on the text side, clearer on the diagram side)
    grid_lines = []
    for x in range(48, 1153, 24):
        major = (x - 48) % 96 == 0
        # Fade gently on the left text zone
        base_op = 0.085 if major else 0.035
        if x < 560:
            base_op *= 0.48
        grid_lines.append(
            f'    <line x1="{x}" y1="24" x2="{x}" y2="606" stroke="#165E83" '
            f'stroke-opacity="{base_op:.3f}" stroke-width="{"0.9" if major else "0.5"}"/>'
        )
    for y in range(24, 607, 24):
        major = (y - 24) % 96 == 0
        base_op = 0.085 if major else 0.035
        grid_lines.append(
            f'    <line x1="48" y1="{y}" x2="1152" y2="{y}" stroke="#165E83" '
            f'stroke-opacity="{base_op:.3f}" stroke-width="{"0.9" if major else "0.5"}"/>'
        )

    return f"""<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <clipPath id="card-clip">
      <rect x="24" y="24" width="1152" height="582" rx="14"/>
    </clipPath>
    <marker id="arrow" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M1,1.5 L6.5,4 L1,6.5" fill="none" stroke="#165E83" stroke-width="1.1" stroke-opacity="0.65"/>
    </marker>
  </defs>

  <!-- Warm Kinari-iro paper ground -->
  <rect width="1200" height="630" fill="#F5F2EB"/>
  <rect x="24" y="24" width="1152" height="582" rx="14" fill="#FBFAF5" stroke="#165E83" stroke-opacity="0.22" stroke-width="1.2"/>

  <!-- Blueprint drafting grid -->
  <g clip-path="url(#card-clip)">
{chr(10).join(grid_lines)}
  </g>

  <!-- Corner registration / crop marks -->
  <g stroke="#165E83" stroke-opacity="0.45" stroke-width="1">
    <path d="M38,48 L38,38 L48,38 M1152,38 L1162,38 L1162,48 M38,582 L38,592 L48,592 M1152,592 L1162,592 L1162,582" fill="none"/>
  </g>

  <!-- Top-left blueprint header tag -->
  <text x="80" y="76" font-family="Noto Sans Mono, Menlo, Monaco, monospace" font-size="11.5" letter-spacing="1.6" fill="#165E83" fill-opacity="0.72">BLUEPRINT · CHAOS HUGO THEME · SPECIMEN</text>
  <text x="1120" y="76" text-anchor="end" font-family="Noto Sans Mono, Menlo, Monaco, monospace" font-size="11.5" letter-spacing="1.2" fill="#165E83" fill-opacity="0.58">SCALE 1:1 · REV 1.0</text>

  <!-- Left typography column (echoing main site layout) -->
  <!-- Accent bar (Ai-iro instead of main site's Suo crimson) -->
  <rect x="80" y="146" width="36" height="4" rx="2" fill="#165E83"/>

  <!-- Site title -->
  <text x="80" y="222" font-family="PingFang SC, Hiragino Sans GB, Noto Sans SC, sans-serif" font-size="60" font-weight="700" fill="#16160E" letter-spacing="1">混沌札记</text>
  <text x="336" y="222" font-family="Helvetica Neue, -apple-system, sans-serif" font-size="28" font-weight="600" fill="#165E83" letter-spacing="0.4">Chaos Theme</text>

  <!-- Subtitle -->
  <text x="80" y="278" font-family="PingFang SC, Hiragino Sans GB, Noto Sans SC, sans-serif" font-size="22" fill="#595857">一个 Chaos 主题的示例站点</text>
  <text x="80" y="314" font-family="PingFang SC, Hiragino Sans GB, Noto Sans SC, sans-serif" font-size="20" fill="#595857" fill-opacity="0.88">中文排版 · 竖排古籍 · 数学公式 · 浅深双色</text>

  <!-- Hairline divider -->
  <line x1="80" y1="376" x2="538" y2="376" stroke="#165E83" stroke-opacity="0.22" stroke-width="1"/>

  <!-- Author / role line -->
  <text x="80" y="426" font-family="Helvetica Neue, -apple-system, sans-serif" font-size="22" font-weight="700" fill="#16160E">Hugo Theme Specimen</text>

  <!-- Monospace URL pill (matching main site pill) -->
  <rect x="80" y="454" width="334" height="44" rx="8" fill="#F5F2EB" stroke="#165E83" stroke-opacity="0.28" stroke-width="1"/>
  <text x="247" y="482" text-anchor="middle" font-family="Noto Sans Mono, Menlo, Monaco, monospace" font-size="16.5" fill="#165E83">delphij.github.io/chaos-theme</text>

  <!-- Right side: Lorenz Attractor architectural blueprint -->
  <g>
    <!-- Primary coordinate axes -->
    <line x1="{cx:.1f}" y1="108" x2="{cx:.1f}" y2="528" stroke="#165E83" stroke-opacity="0.32" stroke-width="0.9" marker-start="url(#arrow)"/>
    <line x1="636" y1="{cy:.1f}" x2="1134" y2="{cy:.1f}" stroke="#165E83" stroke-opacity="0.32" stroke-width="0.9" marker-end="url(#arrow)"/>
    <text x="{cx + 8:.1f}" y="122" font-family="Noto Sans Mono, Menlo, monospace" font-size="11" fill="#165E83" fill-opacity="0.65">z</text>
    <text x="1124" y="{cy - 8:.1f}" font-family="Noto Sans Mono, Menlo, monospace" font-size="11" fill="#165E83" fill-opacity="0.65">x</text>

    <!-- Construction arcs & dashed geometry guides -->
    <circle cx="{cx:.1f}" cy="{cy + 14:.1f}" r="186" fill="none" stroke="#165E83" stroke-opacity="0.16" stroke-width="0.9" stroke-dasharray="5 5"/>
    <path d="M 736 168 A 192 192 0 0 1 885 124" fill="none" stroke="#165E83" stroke-opacity="0.36" stroke-width="0.9" marker-end="url(#arrow)"/>
    <line x1="{c_left[0] - 46:.1f}" y1="{c_left[1] - 72:.1f}" x2="{saddle[0]:.1f}" y2="{saddle[1]:.1f}" stroke="#165E83" stroke-opacity="0.24" stroke-width="0.85" stroke-dasharray="4 4"/>
    <line x1="{c_right[0] + 46:.1f}" y1="{c_right[1] - 72:.1f}" x2="{saddle[0]:.1f}" y2="{saddle[1]:.1f}" stroke="#165E83" stroke-opacity="0.24" stroke-width="0.85" stroke-dasharray="4 4"/>
    <line x1="{c_left[0]:.1f}" y1="{c_left[1]:.1f}" x2="{c_right[0]:.1f}" y2="{c_right[1]:.1f}" stroke="#165E83" stroke-opacity="0.22" stroke-width="0.85" stroke-dasharray="3 3"/>

    <!-- RK4 Lorenz orbits -->
{chr(10).join(orbit_paths)}

    <!-- Fixed points C-, C+ and saddle O (Suo crimson diamonds) -->
    <g fill="#FBFAF5" stroke="#9E3D3F" stroke-width="2">
      <rect x="{c_left[0] - 5:.1f}" y="{c_left[1] - 5:.1f}" width="10" height="10" transform="rotate(45 {c_left[0]:.1f} {c_left[1]:.1f})"/>
      <rect x="{c_right[0] - 5:.1f}" y="{c_right[1] - 5:.1f}" width="10" height="10" transform="rotate(45 {c_right[0]:.1f} {c_right[1]:.1f})"/>
      <rect x="{saddle[0] - 5.5:.1f}" y="{saddle[1] - 5.5:.1f}" width="11" height="11" transform="rotate(45 {saddle[0]:.1f} {saddle[1]:.1f})"/>
    </g>
    <circle cx="{c_left[0]:.1f}" cy="{c_left[1]:.1f}" r="2.1" fill="#9E3D3F"/>
    <circle cx="{c_right[0]:.1f}" cy="{c_right[1]:.1f}" r="2.1" fill="#9E3D3F"/>
    <circle cx="{saddle[0]:.1f}" cy="{saddle[1]:.1f}" r="2.2" fill="#9E3D3F"/>

    <!-- Technical callout labels -->
    <text x="{c_left[0] - 12:.1f}" y="{c_left[1] - 12:.1f}" text-anchor="end" font-family="Noto Sans Mono, Menlo, monospace" font-size="11.5" fill="#9E3D3F">C-</text>
    <text x="{c_right[0] + 12:.1f}" y="{c_right[1] - 12:.1f}" font-family="Noto Sans Mono, Menlo, monospace" font-size="11.5" fill="#9E3D3F">C+</text>
    <text x="{saddle[0] + 14:.1f}" y="{saddle[1] + 5:.1f}" font-family="Noto Sans Mono, Menlo, monospace" font-size="11.5" fill="#9E3D3F">O(0,0)</text>
  </g>

  <!-- Bottom-right engineering title block caption -->
  <text x="1120" y="576" text-anchor="end" font-family="Noto Sans Mono, Menlo, Monaco, monospace" font-size="11.5" letter-spacing="0.8" fill="#165E83" fill-opacity="0.65">FIG. 01 · LORENZ ATTRACTOR   σ=10  ρ=28  β=8/3</text>
</svg>
"""


def generate_icons(static_dir):
    svg_path = os.path.join(static_dir, "favicon.svg")
    if not os.path.exists(svg_path):
        return
    png_targets = [
        ("apple-touch-icon.png", 180),
        ("icon-192.png", 192),
        ("icon-512.png", 512),
    ]
    for name, size in png_targets:
        out = os.path.join(static_dir, name)
        subprocess.run(
            ["rsvg-convert", "-w", str(size), "-h", str(size), svg_path, "-o", out],
            check=True,
        )
    # Multi-size favicon.ico (16x16 + 32x32)
    with tempfile.TemporaryDirectory() as td:
        p16 = os.path.join(td, "16.png")
        p32 = os.path.join(td, "32.png")
        subprocess.run(["rsvg-convert", "-w", "16", "-h", "16", svg_path, "-o", p16], check=True)
        subprocess.run(["rsvg-convert", "-w", "32", "-h", "32", svg_path, "-o", p32], check=True)
        ico_out = os.path.join(static_dir, "favicon.ico")
        subprocess.run(["magick", p16, p32, ico_out], check=True)
    print(f"Generated raster favicons from {svg_path}")


def main():
    script_dir = os.path.dirname(os.path.abspath(__file__))
    theme_root = os.path.dirname(os.path.dirname(script_dir))
    static_dir = os.path.join(theme_root, "exampleSite", "static")
    images_dir = os.path.join(static_dir, "images")
    os.makedirs(images_dir, exist_ok=True)
    output_file = os.path.join(images_dir, "default-social-card.png")

    svg_text = build_card_svg()
    with tempfile.NamedTemporaryFile("w", suffix=".svg", delete=False, encoding="utf-8") as f:
        f.write(svg_text)
        tmp_svg = f.name
    try:
        subprocess.run(
            ["rsvg-convert", "-w", "1200", "-h", "630", tmp_svg, "-o", output_file],
            check=True,
        )
    finally:
        os.unlink(tmp_svg)

    print(f"Generated blueprint social card at {output_file}")
    generate_icons(static_dir)


if __name__ == "__main__":
    main()
