#!/usr/bin/env python3
"""Render the printed coffee-bag label as a transparent PNG with Chrome.

Chrome does the Arabic shaping, so the type on the bag is real type, not
hand-placed glyphs.
"""
import os, subprocess

OUT = "/tmp/labels"
FONT_DIR = "/workspace/brand-coffee/public/assets/fonts"
os.makedirs(OUT, exist_ok=True)

W, H = 640, 976

ROASTS = [
    {"id": "light", "origin": "إثيوبيا جوجي", "level": "تحميصة فاتحة"},
    {"id": "mid", "origin": "كولومبيا هويلا", "level": "تحميصة وسط"},
    {"id": "dark", "origin": "البرازيل سيرادو", "level": "تحميصة غامقة"},
]

TEMPLATE = """<!doctype html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8">
<style>
@font-face{{font-family:Amiri;src:url('file://{fonts}/amiri-700.woff2') format('woff2');font-weight:700;}}
@font-face{{font-family:Plex;src:url('file://{fonts}/plex-400.woff2') format('woff2');font-weight:400;}}
@font-face{{font-family:Plex;src:url('file://{fonts}/plex-500.woff2') format('woff2');font-weight:500;}}
*{{margin:0;padding:0;box-sizing:border-box;}}
html,body{{width:{w}px;height:{h}px;background:transparent;}}
.label{{width:{w}px;height:{h}px;display:flex;flex-direction:column;align-items:center;
  justify-content:space-between;padding:58px 54px 66px;color:#241610;
  text-align:center;-webkit-font-smoothing:antialiased;}}
.kicker{{font-family:Plex;font-weight:500;font-size:17px;letter-spacing:.42em;
  color:#6B4F3C;padding-right:.42em;}}
.rule{{width:54%;height:1px;background:#241610;opacity:.3;}}
.mark{{font-family:Amiri;font-weight:700;font-size:142px;line-height:1;white-space:nowrap;}}
.wordmark{{font-family:Plex;font-weight:500;font-size:22px;letter-spacing:.46em;padding-right:.46em;margin-top:8px;}}
.origin{{font-family:Amiri;font-weight:700;font-size:54px;line-height:1.2;white-space:nowrap;}}
.level{{font-family:Plex;font-weight:400;font-size:20px;color:#6B4F3C;margin-top:8px;}}
.dots{{display:flex;gap:12px;}}
.dot{{width:8px;height:8px;border-radius:50%;background:#B5643C;}}
</style></head>
<body><div class="label">
  <div>
    <div class="kicker">محمصة مختصة</div>
    <div class="rule" style="margin:20px auto 0"></div>
  </div>
  <div>
    <div class="mark">حبة</div>
    <div class="wordmark">HABBA</div>
  </div>
  <div class="rule"></div>
  <div>
    <div class="origin">{origin}</div>
    <div class="level">{level}</div>
  </div>
  <div class="dots"><span class="dot"></span><span class="dot"></span><span class="dot"></span></div>
</div></body></html>
"""


def main():
    for r in ROASTS:
        html = TEMPLATE.format(fonts=FONT_DIR, w=W, h=H, origin=r["origin"], level=r["level"])
        hp = os.path.join(OUT, f"label-{r['id']}.html")
        with open(hp, "w", encoding="utf-8") as f:
            f.write(html)
        png = os.path.join(OUT, f"label-{r['id']}.png")
        cmd = [
            "google-chrome", "--headless=new", "--disable-gpu", "--hide-scrollbars",
            "--allow-file-access-from-files", "--force-device-scale-factor=2",
            "--default-background-color=00000000", f"--window-size={W},{H}",
            f"--screenshot={png}", f"file://{hp}",
        ]
        subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        print("rendered", png, os.path.getsize(png) // 1024, "KB")


if __name__ == "__main__":
    main()
