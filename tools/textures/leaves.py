"""Sprigs for the trees: oak, ash and pine cut out of EZ-Tree's leaf pictures (MIT, Daniel Greenheck), and a bare twig drawn here.
python3 leaves.py <ez-tree leaves dir> <out dir>"""
import sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

S, OUT = sys.argv[1], sys.argv[2]
T = 1024  # each cell; the phone's sheet has a quarter of this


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
            d.line([(x, y), (x2, y2)], fill=(v + 10, v, int(v * 0.86), 255), width=max(2, int(w * T / 512 * (1 - 0.45 * i / steps))))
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


def spray(name, tint, sat, size, seed, droop=0.0, trim=0.0):
    """A whole leafy branch end, put together from many small sprigs: one sprig stretched over two metres
    would have leaves as big as dinner plates."""
    r = np.random.default_rng(seed)
    W, M = int(T * 1.5), int(T * 1.5) // 2  # with room to spread on every side
    src = Image.fromarray((np.clip(sprig(name, tint, sat), 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA')
    stems = Image.new('RGBA', (W + 2 * M, W + 2 * M), (0, 0, 0, 0))
    d = ImageDraw.Draw(stems)
    # the stem, and side shoots in turn to left and right, shorter towards the top
    put, pts, x, y, a = [], [], M + W * 0.5, M + W, np.pi / 2 + r.normal(0, 0.05)
    L, seg = W * 0.80, 40
    for i in range(seg):
        x2, y2 = x + np.cos(a) * L / seg, y - np.sin(a) * L / seg
        d.line([(x, y), (x2, y2)], fill=(74, 66, 50, 255), width=max(3, int(20 * (1 - i / seg) + 3)))
        x, y = x2, y2
        a += r.normal(0, 0.05) + (np.pi / 2 - a) * 0.05
        pts.append((x, y, a, i / seg))
    side = 1
    for x, y, a, t in pts[4::3]:
        side = -side
        l = W * (0.40 * (1 - t) ** 0.7 + 0.10) * r.uniform(0.8, 1.12)
        b = a + side * r.uniform(0.75, 1.15)
        k = 14
        for j in range(k):
            x2, y2 = x + np.cos(b) * l / k, y - np.sin(b) * l / k
            d.line([(x, y), (x2, y2)], fill=(80, 74, 52, 255), width=max(2, int(8 * (1 - j / k) + 2)))
            x, y = x2, y2
            b += -side * 0.035 + r.normal(0, 0.05) - droop * np.cos(b) * 0.05 * side
            if j % 3 == 2:
                put.append((x, y, b + r.choice([-1, 1]) * r.uniform(0.25, 0.9), r.uniform(0.75, 1.0)))
        put.append((x, y, b, 1.05))
    put.append((*pts[-1][:3], 1.1))
    put = [put[i] for i in r.permutation(len(put))]
    out = Image.new('RGBA', stems.size, (0, 0, 0, 0))
    # the ones behind are in the shade of the ones in front
    for layer in range(2):
        for x, y, b, k in put[layer::2]:
            z = int(W * size * k * r.uniform(0.85, 1.15))
            q = src.resize((z, z), Image.LANCZOS)
            if r.random() < 0.5:
                q = q.transpose(Image.FLIP_LEFT_RIGHT)
            # its foot at the middle of a square twice the size, then turned
            big = Image.new('RGBA', (z * 2, z * 2), (0, 0, 0, 0))
            big.paste(q, (z // 2, int(z * trim)))
            c = np.asarray(big.rotate(np.degrees(b) - 90, Image.BICUBIC)).astype(np.float32)
            g = (0.46 if layer == 0 else 1.06) * r.uniform(0.76, 1.24)
            c[..., :3] = np.clip(c[..., :3] * g * np.array([r.uniform(0.94, 1.08), 1, r.uniform(0.9, 1.06)]), 0, 255)
            x0, y0 = int(x) - z, int(y) - z
            out.alpha_composite(Image.fromarray(c.astype(np.uint8), 'RGBA'), (max(0, x0), max(0, y0)), (max(0, -x0), max(0, -y0)))
        if layer == 0:
            out.alpha_composite(stems)
    # the stem's foot stays at the middle of the bottom edge
    x0, y0, x1, y1 = out.getbbox()
    h = int(max(M + W * 0.5 - x0, x1 - M - W * 0.5, (M + W - y0) / 2)) + 4
    out = out.crop((M + W // 2 - h, M + W - 2 * h, M + W // 2 + h, M + W))
    q = np.asarray(out.resize((T, T), Image.LANCZOS)).astype(np.float32) / 255
    return np.dstack([bleed(q[..., :3], q[..., 3]), np.clip((q[..., 3] - 0.08) * 1.2, 0, 1)])


def pad(c, m=32):
    """Leave a margin round each sprig."""
    im = Image.fromarray((np.clip(c, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA').resize((T - 2 * m, T - 2 * m), Image.LANCZOS)
    q = np.asarray(im).astype(np.float32) / 255
    out = np.pad(q, ((m, m), (m, m), (0, 0)), mode='edge')
    out[:m, :, 3] = out[-m:, :, 3] = 0
    out[:, :m, 3] = out[:, -m:, 3] = 0
    return out


top = np.concatenate([pad(spray('oak', (0.86, 0.86, 0.84), 0.62, 0.27, 3)), pad(spray('ash', (1.00, 0.99, 0.94), 0.58, 0.31, 8, 0.5, 0.24))], 1)
bot = np.concatenate([pad(spray('pine', (0.86, 0.90, 0.98), 0.56, 0.30, 5)), pad(twig())], 1)
sheet = np.concatenate([top, bot], 0)
sheet[:20, :20] = 1  # a solid corner in the margin, for whatever has no holes in it
im = Image.fromarray((np.clip(sheet, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA')
im.save(f'{OUT}/leaves.webp', quality=78, alpha_quality=80, method=6, exact=True)
im.resize((T // 2, T // 2), Image.LANCZOS).save(f'{OUT}/s/leaves.webp', quality=78, alpha_quality=85, method=6, exact=True)
import os
print(os.path.getsize(f'{OUT}/leaves.webp') // 1024, 'KB')
a = np.asarray(im).astype(float) / 255
for n, t in zip(('oak', 'ash', 'pine', 'twig'), (a[:T, :T], a[:T, T:], a[T:, :T], a[T:, T:])):
    print(n, 'cover', round(float((t[..., 3] > 0.5).mean()), 3), 'mean', (t[..., :3] * t[..., 3:]).sum((0, 1)) / t[..., 3].sum())
