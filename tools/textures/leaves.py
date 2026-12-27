"""Sprigs for the trees: oak, ash and pine cut out of EZ-Tree's leaf pictures (MIT, Daniel Greenheck), and a bare twig drawn here.
python3 leaves.py <ez-tree leaves dir> <out dir>"""
import sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

S, OUT = sys.argv[1], sys.argv[2]
T = 512


def bleed(rgb, a):
    """Carry the leaves' colour out past their edges, so nothing dark creeps in as they shrink."""
    m = a > 0.35
    i = ndi.distance_transform_edt(~m, return_distances=False, return_indices=True)
    out = rgb[i[0], i[1]]
    return out * (1 - m[..., None]) + rgb * m[..., None]


def sprig(name, tint, sat=1.0, crop=None):
    im = Image.open(f'{S}/{name}_color.png').convert('RGBA')
    a = np.asarray(im)[..., 3]
    ys, xs = np.where(a > 40)
    x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
    side = max(x1 - x0, y1 - y0) + 8
    cx = (x0 + x1) // 2
    im = im.crop((cx - side // 2, y1 - side + 4, cx + side // 2, y1 + 4)).resize((T, T), Image.LANCZOS)
    q = np.asarray(im).astype(np.float32) / 255
    rgb, al = q[..., :3], q[..., 3]
    l = rgb.mean(2, keepdims=True)
    rgb = np.clip((l + (rgb - l) * sat) * np.array(tint), 0, 1)
    return np.dstack([bleed(rgb, al), np.clip((al - 0.1) * 1.25, 0, 1)])


def twig(seed=4):
    r = np.random.default_rng(seed)
    k = 3
    im = Image.new('RGBA', (T * k, T * k), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)

    def go(x, y, a, l, w, n):
        if n == 0 or l < 6:
            return
        steps = 7
        for i in range(steps):
            x2, y2 = x + np.cos(a) * l / steps, y - np.sin(a) * l / steps
            v = int(78 + r.normal(0, 9))
            d.line([(x, y), (x2, y2)], fill=(v + 10, v, int(v * 0.86), 255), width=max(2, int(w * (1 - 0.45 * i / steps))))
            x, y = x2, y2
            a += r.normal(0, 0.07) + (np.pi / 2 - a) * 0.035
            if i > 0 and r.random() < 0.8:
                go(x, y, a + r.choice([-1, 1]) * r.uniform(0.45, 0.95), l * r.uniform(0.40, 0.66), w * 0.62, n - 1)
        go(x, y, a + r.normal(0, 0.2), l * 0.55, w * 0.6, n - 1)

    go(T * k * 0.5, T * k * 0.995, np.pi / 2, T * k * 0.52, 13, 5)
    im = im.resize((T, T), Image.LANCZOS)
    q = np.asarray(im).astype(np.float32) / 255
    a = np.clip(q[..., 3] * 1.5, 0, 1)
    return np.dstack([bleed(q[..., :3] / np.maximum(q[..., 3:], 0.05), a), a])


def pad(c, m=16):
    """Leave a margin round each sprig."""
    im = Image.fromarray((np.clip(c, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA').resize((T - 2 * m, T - 2 * m), Image.LANCZOS)
    q = np.asarray(im).astype(np.float32) / 255
    out = np.pad(q, ((m, m), (m, m), (0, 0)), mode='edge')
    out[:m, :, 3] = out[-m:, :, 3] = 0
    out[:, :m, 3] = out[:, -m:, 3] = 0
    return out


top = np.concatenate([pad(sprig('oak', (0.92, 0.90, 0.86), 0.78)), pad(sprig('ash', (1.12, 1.08, 1.0), 0.72))], 1)
bot = np.concatenate([pad(sprig('pine', (0.86, 0.90, 0.98), 0.62)), pad(twig())], 1)
sheet = np.concatenate([top, bot], 0)
sheet[:10, :10] = 1  # a solid corner in the margin, for whatever has no holes in it
im = Image.fromarray((np.clip(sheet, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA')
im.save(f'{OUT}/leaves.webp', quality=80, alpha_quality=85, method=6, exact=True)
im.resize((T, T), Image.LANCZOS).save(f'{OUT}/s/leaves.webp', quality=78, alpha_quality=85, method=6, exact=True)
import os
print(os.path.getsize(f'{OUT}/leaves.webp') // 1024, 'KB')
a = np.asarray(im).astype(float) / 255
for n, t in zip(('oak', 'ash', 'pine', 'twig'), (a[:T, :T], a[:T, T:], a[T:, :T], a[T:, T:])):
    print(n, 'cover', round(float((t[..., 3] > 0.5).mean()), 3), 'mean', (t[..., :3] * t[..., 3:]).sum((0, 1)) / t[..., 3].sum())
