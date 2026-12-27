"""Shared helpers for the texture generators: tiling noise, block layouts, relief and packing."""
import os
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

Image.MAX_IMAGE_PIXELS = None


def noise(n, beta=1.6, lo=1, hi=None, seed=0, aniso=(1.0, 1.0)):
    """Tiling noise with a 1/f^beta spectrum, zero mean and unit spread. `aniso` squashes it along (y, x)."""
    r = np.random.default_rng(seed)
    f = np.fft.fft2(r.standard_normal((n, n)))
    fy = np.fft.fftfreq(n)[:, None] * n * aniso[0]
    fx = np.fft.fftfreq(n)[None, :] * n * aniso[1]
    k = np.hypot(fy, fx)
    w = np.where(k > 0, 1.0 / np.maximum(k, 1e-6) ** beta, 0)
    w *= 1 / (1 + (lo / np.maximum(k, 1e-6)) ** 4)
    if hi:
        w *= np.exp(-((k / hi) ** 2))
    a = np.real(np.fft.ifft2(f * w)).astype(np.float32)
    a -= a.mean()
    return a / (a.std() + 1e-9)


def blur(a, s):
    return ndi.gaussian_filter(a, s if np.ndim(a) == 2 else (s, s, 0), mode='wrap')


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def lin(c):
    c = np.asarray(c, np.float32)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4).astype(np.float32)


def srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def hexc(h):
    return lin([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])


def scan(path, size, flat=60):
    """A scanned colour map as detail: linear light, with the slow changes divided out so its mean is 1."""
    a = lin(np.asarray(Image.open(path).convert('RGB').resize((size, size), Image.LANCZOS), np.float32) / 255)
    lum = a.mean(2)
    slow = np.stack([blur(a[..., c], flat * size / 1024) for c in range(3)], -1)
    d = a / (slow + 1e-4)
    return d / d.mean((0, 1)), lum / blur(lum, flat * size / 1024)


def crop(a, h, w, r):
    """A random patch of a tiling scan, flipped and turned about."""
    n = a.shape[0]
    if r.random() < 0.5:
        a = a.transpose((1, 0, 2)) if a.ndim == 3 else a.T
    y, x = r.integers(0, n), r.integers(0, n)
    ys = (y + np.arange(h) * r.choice([-1, 1])) % n
    xs = (x + np.arange(w) * r.choice([-1, 1])) % n
    return a[np.ix_(ys, xs)]


def normals(height, px, k=1.0):
    """Height in metres, `px` metres a pixel, to a unit normal map (y up the texture)."""
    gx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) / (2 * px) * k
    gy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) / (2 * px) * k
    l = np.sqrt(gx * gx + gy * gy + 1)
    return -gx / l, gy / l, 1 / l


def hollow(height, px, reach=(0.01, 0.03, 0.08), k=(9, 5, 2.5)):
    """How much light the relief itself keeps out of the low spots (1 = none)."""
    o = np.ones_like(height)
    for r, q in zip(reach, k):
        o *= np.clip(1 - np.maximum(0, blur(height, r / px) - height) * q / r * 0.35, 0.25, 1)
    return o


def save(out, name, albedo, height, px, rough, k=1.0, q=(80, 82), nscale=1, sizes=(1, 0.5)):
    """albedo linear RGB; writes <name>.webp and <name>_n.webp (normal x, normal y, roughness side by side) at full and half size."""
    for i, sc in enumerate(sizes):
        d = os.path.join(out, ['', 's'][i] if len(sizes) > 1 else '')
        os.makedirs(d, exist_ok=True)
        H, W = albedo.shape[:2]
        w, h = int(W * sc), int(H * sc)
        im = Image.fromarray((srgb(albedo) * 255 + 0.5).astype(np.uint8))
        if sc != 1:
            im = im.resize((w, h), Image.LANCZOS)
        f1 = os.path.join(d, name + '.webp')
        im.save(f1, quality=q[0], method=6)
        nx, ny, _ = normals(height, px, k)
        ch = [nx * 0.5 + 0.5, ny * 0.5 + 0.5, rough]
        nw, nh = int(w * nscale), int(h * nscale)
        strip = Image.new('L', (nw * 3, nh))
        for c, a in enumerate(ch):
            a = (np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)
            strip.paste(Image.fromarray(a).resize((nw, nh), Image.LANCZOS), (c * nw, 0))
        f2 = os.path.join(d, name + '_n.webp')
        strip.save(f2, quality=q[1], method=6)
        print(name, (w, h), os.path.getsize(f1) // 1024, 'KB', (nw * 3, nh), os.path.getsize(f2) // 1024, 'KB')


def relit(albedo, height, px, rough=None, k=1.0, light=(-0.45, 0.6, 0.66)):
    """A quick lit preview."""
    nx, ny, nz = normals(height, px, k)
    l = np.array(light) / np.linalg.norm(light)
    d = np.clip(nx * l[0] + ny * l[1] + nz * l[2], 0, 1)
    return srgb(albedo * (0.35 + 1.05 * d)[..., None])


class Blocks:
    """Lays stones into a tiling height/albedo/roughness canvas."""

    def __init__(self, n, metres, joint_h, joint_rgb, joint_rough, seed):
        self.n, self.px = n, metres / n
        self.h = np.full((n, n), joint_h, np.float32)
        self.a = np.broadcast_to(np.asarray(joint_rgb, np.float32), (n, n, 3)).copy()
        self.r = np.full((n, n), joint_rough, np.float32)
        self.m = np.zeros((n, n), np.float32)
        self.rng = np.random.default_rng(seed)
        self.wob = noise(n, 1.5, 8, 200, seed + 1)
        self.wob2 = noise(n, 1.3, 20, 400, seed + 2)

    def window(self, x0, y0, x1, y1, pad):
        p = self.px
        i0, i1 = int(np.floor((y0 - pad) / p)), int(np.ceil((y1 + pad) / p))
        j0, j1 = int(np.floor((x0 - pad) / p)), int(np.ceil((x1 + pad) / p))
        ys, xs = np.arange(i0, i1), np.arange(j0, j1)
        return ys, xs, (ys[:, None] + 0.5) * p, (xs[None, :] + 0.5) * p

    def edge(self, x0, y0, x1, y1, X, Y, ys, xs, round_, wob):
        """Distance in from the edge of a stone with worn corners and wandering sides."""
        ix = np.ix_(ys % self.n, xs % self.n)
        w1, w2 = self.wob[ix] * wob, self.wob2[ix] * wob * 0.5
        dx = np.minimum(X - x0, x1 - X) + w1 + w2
        dy = np.minimum(Y - y0, y1 - Y) + np.roll(w1, 3, 0) - w2
        return np.maximum(round_, np.minimum(dx, dy)) - np.hypot(np.maximum(round_ - dx, 0), np.maximum(round_ - dy, 0)), ix

    def put(self, ix, mask, h, a, r):
        """Blend a stone over what's there."""
        m = mask
        self.h[ix] = self.h[ix] * (1 - m) + h * m
        self.a[ix] = self.a[ix] * (1 - m[..., None]) + a * m[..., None]
        self.r[ix] = self.r[ix] * (1 - m) + r * m
        self.m[ix] = np.maximum(self.m[ix], m)
