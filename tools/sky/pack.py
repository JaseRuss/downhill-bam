"""Turns sky.c's raw panoramas into what the game loads, and works out the light they give.

  python3 -I pack.py day.raw dusk.raw 6144 ../../public/tex ../../src/art/skydata.ts

Colours are squeezed into 0..1 (c / (1 + brightest channel)) and gamma-coded; Sky.ts undoes it.
"""
import json
import sys

import numpy as np
from PIL import Image

LOW = .035  # how far below the horizon the bottom row is (radians)
GAIN = {"day": 8.0, "dusk": 30.0}
SUN = {"day": (-.3, .6, -.78), "dusk": (-.42, -.085, -.9)}


def load(f, w):
    return np.fromfile(f, np.float32).reshape(w // 4, w, 4)


def dirs(h, w):
    e = (1 - (np.arange(h) + .5) / h) * (np.pi / 2 + LOW) - LOW
    a = ((np.arange(w) + .5) / w * 2 - 1) * np.pi
    E, A = np.meshgrid(e, a, indexing="ij")
    return np.stack([np.cos(E) * np.sin(A), np.sin(E), np.cos(E) * np.cos(A)], -1), E, A


def basis(d):
    x, y, z = d[..., 0], d[..., 1], d[..., 2]
    return np.stack([np.full_like(x, .282095), .488603 * y, .488603 * z, .488603 * x, 1.092548 * x * y, 1.092548 * y * z,
                     .315392 * (3 * z * z - 1), 1.092548 * x * z, .546274 * (x * x - y * y)], -1)


def light(c, name):
    """Spherical harmonics of the sky (nothing below the horizon), and the colour of the haze at its foot."""
    s = 8
    h, w = c.shape[0] // s, c.shape[1] // s
    m = c[: h * s, : w * s].reshape(h, s, w, s, 3).mean((1, 3))
    d, E, A = dirs(h, w)
    dw = np.cos(E) * ((np.pi / 2 + LOW) / h) * (2 * np.pi / w) * (E > 0)
    sh = np.einsum("hwb,hwc,hw->bc", basis(d), m, dw)
    band = (E > .012) & (E < .075)
    hz = d[..., 0] * SUN[name][0] + d[..., 2] * SUN[name][2]
    k = np.clip(hz / np.hypot(SUN[name][0], SUN[name][2]) / np.cos(E), 0, 1)
    best = None
    for p in (1, 1.5, 2, 3, 4, 6):
        B = np.stack([np.ones(band.sum()), k[band] ** p], -1)
        r, res, *_ = np.linalg.lstsq(B, m[band], rcond=None)
        err = res.sum()
        if best is None or err < best[0]:
            best = (err, p, r)
    _, p, r = best
    irr = np.einsum("hwc,hw->c", m, dw * d[..., 1])
    print(name, "level irradiance", irr.round(3), "haze", r[0].round(3), "+", r[1].round(3), "^", p)
    return {"sh": [[round(float(v), 5) for v in row] for row in sh], "haze": [round(float(v), 4) for v in r[0]],
            "glow": [round(float(v), 4) for v in np.maximum(r[0] + r[1], .01)], "power": p, "up": [round(float(v), 4) for v in irr]}


def tidy(a):
    """Rub out the odd stray puff: a small round cloud on its own in the blue looks like a mistake."""
    from scipy import ndimage as ndi
    # the picture goes all the way round: let each edge see past the join
    w0, pad = a.shape[1], 800
    a = np.concatenate([a[:, -pad:], a, a[:, :pad]], 1)
    q = 4
    c = a[::q, ::q]
    m = c[..., 0] / np.maximum(c[..., 2], 1e-6) > .62
    lab, n = ndi.label(m)
    size = ndi.sum(m, lab, range(1, n + 1))
    big = np.isin(lab, np.nonzero(size > 420)[0] + 1)
    away = ndi.distance_transform_edt(~big)
    out = np.zeros_like(m)
    for i, (ys, xs) in enumerate(ndi.find_objects(lab)):
        if size[i] > 420 or size[i] < 12 or ys.start < 40:
            continue
        e = (1 - (ys.start + ys.stop) / 2 / m.shape[0]) * 90
        fill = size[i] / ((ys.stop - ys.start) * (xs.stop - xs.start))
        if e > 9 and fill > .5 and away[ys, xs][lab[ys, xs] == i + 1].min() > 9:
            out |= lab == i + 1
    print("stray puffs rubbed out:", ndi.label(out)[1])
    hole = ndi.binary_dilation(out, iterations=5)
    k = np.kron(hole, np.ones((q, q), bool))
    w = (~k).astype(np.float32)
    s = 26
    ys, xs = np.nonzero(k)
    for lo, hi in [(sl[0], sl[1]) for sl in ndi.find_objects(ndi.label(k)[0])]:
        y0, y1, x0, x1 = max(0, lo.start - 90), min(a.shape[0], lo.stop + 90), max(0, hi.start - 90), min(a.shape[1], hi.stop + 90)
        ww = w[y0:y1, x0:x1]
        d = ndi.gaussian_filter(ww, s) + 1e-6
        soft = ndi.gaussian_filter(1 - ww, 7)
        for ch in range(3):
            v = a[y0:y1, x0:x1, ch]
            f = ndi.gaussian_filter(v * ww, s) / d
            t = np.clip(soft * 2.2, 0, 1)
            a[y0:y1, x0:x1, ch] = v * (1 - t) + f * t
    return a[:, pad:pad + w0]


def main():
    day, dusk, w, out, ts = sys.argv[1], sys.argv[2], int(sys.argv[3]), sys.argv[4], sys.argv[5]
    data = {}
    for name, f in (("day", day), ("dusk", dusk)):
        a = load(f, w)
        if name == "day":
            a = tidy(a.copy())
        c = np.maximum(a[..., :3], 0) * GAIN[name]
        data[name] = light(c, name)
        e = c / (1 + c.max(-1, keepdims=True))
        px = np.power(e, 1 / 2.2) * 255
        px += (np.random.default_rng(1).random(px.shape[:2]) - .5)[..., None]
        im = Image.fromarray(np.clip(px + .5, 0, 255).astype(np.uint8))
        im.save(f"{out}/sky_{name}.webp", quality=95, method=6)
        if name == "dusk":
            t = Image.fromarray((np.clip(a[..., 3], 0, 1) * 255 + .5).astype(np.uint8)).resize((w // 4, w // 16), Image.LANCZOS)
            t.save(f"{out}/sky_dusk_clear.webp", quality=80, method=6)
    with open(ts, "w") as fh:
        fh.write("/** Written by tools/sky/pack.py: the light each sky gives (spherical harmonics), and the haze at its foot. */\n")
        fh.write("export const SKY_DATA = " + json.dumps(data).replace('"', "").replace("{day", "{\n  day").replace(", dusk", ",\n  dusk") + " as const;\n")


main()
