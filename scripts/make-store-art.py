"""Draws the Play Store art: a 512x512 icon and a 1024x500 feature graphic.
Run: python scripts/make-store-art.py   (needs Pillow). Output goes to store-assets/."""
import math, os
from PIL import Image, ImageDraw, ImageFilter, ImageFont

OUT = os.path.join(os.path.dirname(__file__), '..', 'store-assets')
os.makedirs(OUT, exist_ok=True)
S = 4  # supersampling

def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(len(a)))

def hexc(h):
    h = h.lstrip('#'); return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))

def radial_bg(w, h, cx, cy, r, inner, outer):
    small = Image.new('RGB', (w // 8, h // 8))
    px = small.load()
    for y in range(small.height):
        for x in range(small.width):
            d = math.hypot(x * 8 - cx, y * 8 - cy) / r
            px[x, y] = lerp(inner, outer, min(1, d) ** 1.3)
    return small.resize((w, h), Image.BICUBIC)

def glow(size, cx, cy, r, color, alpha):
    g = Image.new('RGBA', size, (0, 0, 0, 0))
    ImageDraw.Draw(g).ellipse([cx - r, cy - r, cx + r, cy + r], fill=color + (alpha,))
    return g.filter(ImageFilter.GaussianBlur(r * 0.45))

def stone(draw, cx, cy, k):
    """Faceted gold stone. Points in a ~ -100..100 box, scaled by k."""
    P = lambda x, y: (cx + x * k, cy + y * k)
    c, top, lt, rt, bl, br, bot, l, r = (
        P(-18, -14), P(-30, -88), P(-92, -30), P(58, -78), P(-62, 46), P(86, 30), P(0, 92), P(-80, 8), P(104, -18))
    facets = [
        ([top, rt, c], '#ffe08a'), ([top, c, lt], '#f7cf63'),
        ([lt, c, l], '#e9b544'), ([rt, r, c], '#f0c057'),
        ([l, c, bl], '#c98f2a'), ([r, br, c], '#d9a238'),
        ([bl, c, bot], '#a8711c'), ([c, br, bot], '#b9801f'),
    ]
    for pts, col in facets:
        draw.polygon(pts, fill=hexc(col))
    outline = [top, rt, r, br, bot, bl, l, lt]
    draw.line(outline + [top], fill=hexc('#fff1c4'), width=int(3 * k), joint='curve')
    for p in outline:
        draw.line([c, p], fill=hexc('#fff6da') + (0,), width=1)
    return P(0, 92)

def needle(draw, tipx, tipy, bottom, k):
    w = 15 * k
    draw.polygon([(tipx, tipy), (tipx + w, bottom), (tipx - w, bottom)], fill=hexc('#c08a2c'))
    draw.polygon([(tipx, tipy), (tipx, bottom), (tipx - w, bottom)], fill=hexc('#f0c057'))

def scene(img, cx, cy, k):
    w, h = img.size
    img.alpha_composite(glow(img.size, cx, cy, 150 * k, hexc('#f0c057'), 120))
    img.alpha_composite(glow(img.size, cx, cy + 92 * k, 30 * k, hexc('#fff1c4'), 200))
    d = ImageDraw.Draw(img)
    tip = (cx, cy + 92 * k)
    needle(d, tip[0], tip[1] - 2 * k, h + 10, k)
    # soft shadow under the stone
    sh = Image.new('RGBA', img.size, (0, 0, 0, 0))
    sd = ImageDraw.Draw(sh)
    stone(sd, cx + 8 * k, cy + 12 * k, k)
    sh = Image.eval(sh.split()[3], lambda a: a * 90 // 255)
    shadow = Image.new('RGBA', img.size, (5, 15, 18, 0)); shadow.putalpha(sh.filter(ImageFilter.GaussianBlur(14 * k)))
    img.alpha_composite(shadow)
    stone(ImageDraw.Draw(img), cx, cy, k)

# ---- 512x512 icon ----
W = 512 * S
icon = radial_bg(W, W, W * 0.5, W * 0.42, W * 0.8, hexc('#2f6a6b'), hexc('#0f242b')).convert('RGBA')
scene(icon, W / 2, W * 0.42, 1.45 * S)
icon.resize((512, 512), Image.LANCZOS).save(os.path.join(OUT, 'playstore-icon-512.png'), optimize=True)

# ---- 1024x500 feature graphic ----
FW, FH = 1024 * S, 500 * S
feat = radial_bg(FW, FH, FW * 0.72, FH * 0.45, FW * 0.6, hexc('#2f6a6b'), hexc('#0f242b')).convert('RGBA')
scene(feat, FW * 0.74, FH * 0.42, 1.45 * S)
d = ImageDraw.Draw(feat)
f1 = ImageFont.truetype('C:/Windows/Fonts/seguibl.ttf', 96 * S)
f2 = ImageFont.truetype('C:/Windows/Fonts/segoeui.ttf', 34 * S)
x = 70 * S
d.text((x, 130 * S), 'SUPREME', font=f1, fill=hexc('#f4ead6'))
d.text((x, 228 * S), 'BALANCE', font=f1, fill=hexc('#f0c057'))
d.text((x + 4 * S, 350 * S), 'Find the balance point. Drop. Hold steady.', font=f2, fill=hexc('#a9c4c2'))
feat.convert('RGB').resize((1024, 500), Image.LANCZOS).save(os.path.join(OUT, 'feature-graphic-1024x500.png'), optimize=True)
print('done')
