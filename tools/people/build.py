"""People for the game: python3 build.py <meshoptimizer package dir> <out dir>   (PEOPLE_SRC=…/assets)

Writes people.bin (parts: clothes, heads, hair, shoes, each with near and far index lists and thin/heavy shapes) and
people.webp (one atlas; cloth and skin hold *detail relative to their own mean* so any colour can be laid over them),
plus people_n.webp, the folds as a normal map. See Humanoid.ts for the other end."""
import base64, json, struct, subprocess, sys, tempfile, zlib
from body import *
from scipy import ndimage

MOPT, OUT = sys.argv[1:3]
import time; _t0 = time.time()
def clock(w): print(f'{time.time() - _t0:6.1f}s {w}', flush=True)
METHOD = int(os.environ.get('METHOD', 2))
TMP = tempfile.mkdtemp()
HERE = os.path.dirname(os.path.abspath(__file__))
SLOT = {n: i for i, n in enumerate('skin shirt lower legs socks shoes sole hair beard hands white iris mouth lips brow belt metal leather flash robe collar teeth inner bare'.split())}
AW, AH = 2048, 2560
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
enc = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.clip(c, 1e-9, None) ** (1 / 2.4) - .055)

# ---------------------------------------------------------------- shapes
MALE = [body(1, weight=.32, muscle=.42), body(1, weight=.5, muscle=.5), body(1, weight=.97, muscle=.42, age=.62)]
FEMALE = [body(0, weight=.3, muscle=.45), body(0, weight=.5, muscle=.5), body(0, weight=.97, muscle=.42, age=.62)]
FIT = {'m': [Fit(v) for v in MALE], 'f': [Fit(v, 1.03) for v in FEMALE]}
SHAPE = {'m': MALE, 'f': FEMALE}
FV = B['faceVerts'].reshape(-1, 4); NB = 13380
rest = {g: FIT[g][1].mesh(base_mesh(SHAPE[g][1])).pv for g in 'mf'}
# the head's own part of the skin: down to the root of the neck
def neckline(p): return 1.462 - .035 * sm(-.02, .07, p[:, 0]) + .02 * sm(.05, .1, np.abs(p[:, 2]))
def headmask(g):
    p = rest[g][:NB]; near = np.hypot(p[:, 0], p[:, 2]) < .125
    m = np.zeros(len(rest[g]), bool); m[:NB] = (p[:, 1] > neckline(p)) & near & (p[:, 1] > 1.40); return m

class Part:
    """name, vertices (pv: thin, middle, heavy), corners split by uv, a slot per face."""
    def __init__(s, name, group): s.name, s.group = name, group; s.P = [[], [], []]; s.g = []; s.uv = []; s.F = []; s.slot = []; s.tex = []; s.n = 0; s.opt = {}
    def add(s, meshes, sel, slot, tex, mode, density, move=None):
        """meshes: the same mesh fitted to each shape. tex: file; mode: ratio | full."""
        x = meshes[min(1, len(meshes) - 1)]; F, U = x.F[sel], x.U[sel]
        if not len(F): return s
        key = F.astype(np.int64) * 1000003 + U; uq, first, inv = np.unique(key.reshape(-1), return_index=True, return_inverse=True)
        vi, ui = F.reshape(-1)[first], U.reshape(-1)[first]
        for k in range(3): p = meshes[min(k, len(meshes) - 1)].pv[vi]; s.P[k].append(move(p, k) if move else p)
        s.g.append(x.g[vi]); f = inv.reshape(-1, 3)
        uv = x.uv[ui]; cid = CHARTS.add(tex, mode, density, uv, f, s.P[1][-1], s)
        s.uv.append((uv, cid)); s.F.append(f + s.n); s.slot.append(np.full(len(vi), SLOT[slot], np.uint8) if isinstance(slot, str) else slot(x, vi)); s.n += len(vi); return s

# ---------------------------------------------------------------- atlas
class Charts:
    """Every patch of source picture that is used, cut out, normalised and packed."""
    def __init__(s): s.C = []; s.by = {}
    def add(s, tex, mode, density, uv, f, p, part):
        lab = np.arange(len(uv)); e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]]])
        from scipy.sparse import coo_matrix
        from scipy.sparse.csgraph import connected_components
        _, lab = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (len(uv),) * 2), False)
        box = [[*uv[lab == c].min(0), *uv[lab == c].max(0), {c}] for c in range(lab.max() + 1)]
        # patches that lie over one another share a cut-out
        again = True
        while again:
            again = False
            for i in range(len(box)):
                for j in range(i + 1, len(box)):
                    a, b_ = box[i], box[j]; w = min(a[2], b_[2]) - max(a[0], b_[0]); h = min(a[3], b_[3]) - max(a[1], b_[1])
                    if w > 0 and h > 0 and w * h > .12 * min((a[2] - a[0]) * (a[3] - a[1]), (b_[2] - b_[0]) * (b_[3] - b_[1])) or mode in ('hair', 'hairfull', 'plain'):
                        box[i] = [min(a[0], b_[0]), min(a[1], b_[1]), max(a[2], b_[2]), max(a[3], b_[3]), a[4] | b_[4]]; del box[j]; again = True; break
                if again: break
        cid = np.zeros(len(uv), int)
        for b_ in box:
            m = np.isin(lab, list(b_[4])); ft = m[f[:, 0]]
            q = p[f[ft]]; A3 = np.linalg.norm(np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]), axis=1).sum(); t = uv[f[ft]]; d1, d2 = t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]; A2 = np.abs(d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]).sum()
            k = (tex, mode, *(round(float(c), 2) for c in b_[:4]))
            if k in s.by: i = s.by[k]; s.C[i]['d'] = max(s.C[i]['d'], density)
            else: i = len(s.C); s.by[k] = i; s.C.append(dict(tex=tex, mode=mode, box=b_[:4], d=density, m=float(np.sqrt(A3 / max(A2, 1e-9))), f=[], part=part.name))
            s.C[i]['f'].append(uv[f[ft]]); cid[m] = i
        return cid
    def pack(s, k=1.):
        for c in s.C:
            im = SRC(c['tex']); H, W = im.shape[:2]; x0, y0, x1, y1 = c['box']; dens = c['m'] * c['d'] * k  # pixels per unit of uv
            c['w'] = max(4, int(round((x1 - x0) * min(dens, W)))); c['h'] = max(4, int(round((y1 - y0) * min(dens, H))))
        pad = 4; order = sorted(range(len(s.C)), key=lambda i: -s.C[i]['h'])
        # skyline, lowest-left
        sky = np.zeros(AW, int); top = 0
        for i in order:
            c = s.C[i]; w, h = c['w'] + 2 * pad, c['h'] + 2 * pad; best = None
            hs = ndimage.maximum_filter1d(sky, w, origin=-(w // 2))[:AW - w + 1] if w <= AW else None
            x = int(np.argmin(hs)); y = int(hs[x]); sky[x:x + w] = y + h; c['x'], c['y'] = x + pad, y + pad; top = max(top, y + h)
        return top
_src = {}
def SRC(t):
    if t not in _src: _src[t] = PAINT[t]() if t in PAINT else np.array(Image.open(P + 'textures/' + t).convert('RGBA'))
    return _src[t]
CHARTS = Charts()

# ---------------------------------------------------------------- pictures that need work first
def plain(t, *rects):
    """A garment's picture with its printed badge filled in from the cloth round about."""
    def f():
        im = np.array(Image.open(P + 'textures/' + t).convert('RGB')).astype(np.float32); H, W = im.shape[:2]
        for x0, y0, x1, y1 in rects:
            a, b_, c, d = int(x0 * W), int(y0 * H), int(x1 * W), int(y1 * H); m = np.zeros((H, W), bool); m[b_:d, a:c] = 1
            ring = ndimage.binary_dilation(m, iterations=W // 60) & ~m
            low = im.copy(); w = (~m).astype(np.float32); s_ = W / 40; low = ndimage.gaussian_filter(im * w[..., None], (s_, s_, 0)) / (ndimage.gaussian_filter(w, s_)[..., None] + 1e-3)
            wide = im[ring].mean(0); lw = ndimage.gaussian_filter(w, s_)[..., None]; low = low * np.clip(lw * 4, 0, 1) + wide * (1 - np.clip(lw * 4, 0, 1))
            # the weave, from beside it
            q = im[b_:d, a - (c - a):a] if a - (c - a) >= 0 else im[b_:d, c:c + (c - a)]; q = q[:, ::-1]; det = q - ndimage.gaussian_filter(q, (6, 6, 0)); im[b_:d, a:c] = (low[b_:d, a:c] + np.clip(det, -14, 14))
        return np.dstack([np.clip(im, 0, 255), np.full((H, W), 255)]).astype(np.uint8)
    return f
PAINT = {}

def comp(x):
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    e = np.concatenate([x.F[:, [0, 1]], x.F[:, [1, 2]]]); _, l = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (len(x.v),) * 2), False); return l[x.F[:, 0]]
def fit(name, g, soft=None): return [f.mesh(proxy(name, v)) for f, v in zip(FIT[g], SHAPE[g])]
PARTS = {}
def part(name, group, **o): p = PARTS[name] = Part(name, group); p.opt = o; return p
def allf(x): return np.ones(len(x.F), bool)
def uvbox(x, x0, y0, x1, y1): c = x.uv[x.U].mean(1); return (c[:, 0] > x0) & (c[:, 0] < x1) & (c[:, 1] > y0) & (c[:, 1] < y1)
SKIN = {'m': 'skin_young_caucasian_male.jpg', 'f': 'skin_young_caucasian_female.jpg'}
def skin(p, g, hide, sel, slot='skin', density=300, move=None, thin=None):
    """What a garment leaves bare (the head is its own part)."""
    x = [f.mesh(base_mesh(v, hide)) for f, v in zip(FIT[g], SHAPE[g])]; h = headmask(g); m = ~h[x[1].F].any(1) & sel(x[1])
    return p.add(inflate(x, thin) if thin else x, m, slot, SKIN[g], 'skin', density, move)
cen = lambda x: x.pv[x.F].mean(1)
arms = lambda x: np.isin(np.argmax(x.g, 1), (3, 4, 5, 6))[x.F].any(1)
hands = lambda x: arms(x) & (cen(x)[:, 1] < J0[EL_L][1] - D['forearm'] + .02)
legs = lambda x: np.isin(np.argmax(x.g, 1), (7, 8, 9, 10))[x.F].any(1)

exec(open(os.path.join(HERE, 'wardrobe.py')).read())
clock('dressed')

# ---------------------------------------------------------------- finish each part
def gather(p):
    p.P = [np.concatenate(q) for q in p.P]; p.g = np.concatenate(p.g); p.F = np.concatenate(p.F); p.slot = np.concatenate(p.slot)
    o = 0
    # the nearest two bones
    i = np.argsort(-p.g, 1)[:, :2]; w = np.take_along_axis(p.g, i, 1); p.b = i.astype(np.uint8); p.w = w[:, 0] / (w.sum(1) + 1e-9)
    q = np.round(p.P[1], 5); u, inv = np.unique(q, axis=0, return_inverse=True); p.weld = inv.reshape(-1); p.nv = len(u)
    n = np.zeros((len(u), 3)); f = p.weld[p.F]; pu = np.zeros((len(u), 3)); pu[p.weld] = p.P[1]
    c = np.cross(pu[f[:, 1]] - pu[f[:, 0]], pu[f[:, 2]] - pu[f[:, 0]])
    # by angle, so thin triangles don't pull
    for k in range(3):
        a, b_ = pu[f[:, (k + 1) % 3]] - pu[f[:, k]], pu[f[:, (k + 2) % 3]] - pu[f[:, k]]; an = np.arccos(np.clip((a * b_).sum(1) / (np.linalg.norm(a, axis=1) * np.linalg.norm(b_, axis=1) + 1e-12), -1, 1)); np.add.at(n, f[:, k], c / (np.linalg.norm(c, axis=1, keepdims=True) + 1e-12) * an[:, None])
    p.N = (n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-9))[p.weld]
    if p.opt.get('normals') is not None: p.N = p.opt['normals'](p)
    p.shade = np.ones(p.n)
for p in PARTS.values(): gather(p)
clock('gathered')

# ---------------------------------------------------------------- levels of detail
b64 = lambda a: base64.b64encode(np.ascontiguousarray(a).tobytes()).decode()
job = {}
for p in PARTS.values():
    uv = np.concatenate([u for u, _ in p.uv]); at = np.concatenate([p.N, uv * 1.0, p.slot[:, None] / 4.], 1).astype(np.float32)
    base = dict(pos=b64(p.P[1].astype(np.float32)), attr=b64(at), idx=b64(p.F.astype(np.uint32)), weights=[.35, .35, .35, .5, .5, 1.])
    near, far = p.opt.get('tris', (900, 120))
    job[p.name + '|0'] = dict(base, targets=[near], flags=p.opt.get('flags', ['Prune'])); job[p.name + '|1'] = dict(base, targets=[far], flags=['Permissive', 'Prune'], weights=[.12, .12, .12, .05, .05, .5])
json.dump(job, open(TMP + '/in.json', 'w')); subprocess.run(['node', HERE + '/simplify.mjs', MOPT, TMP + '/in.json', TMP + '/out.json'], check=True); L = json.load(open(TMP + '/out.json'))
for p in PARTS.values():
    p.L = [np.frombuffer(base64.b64decode(L[f'{p.name}|{k}'][0]['idx']), np.uint32).reshape(-1, 3).astype(int) for k in (0, 1)]
    if p.opt.get('nofar'): p.L[1] = p.L[1][:0]

# daylight each vertex can see, in the usual clothes
csrc = r'''
#include <math.h>
void ao(const float*p,const float*n,int m,const float*t,int k,const float*d,int r,float mx,float*o){
#pragma omp parallel for schedule(dynamic,64)
 for(int i=0;i<m;i++){float s=0,w=0;for(int j=0;j<r;j++){const float*D=d+3*j;float c=D[0]*n[3*i]+D[1]*n[3*i+1]+D[2]*n[3*i+2];if(c<=0.05f)continue;w+=c;
  float O[3]={p[3*i]+n[3*i]*.004f,p[3*i+1]+n[3*i+1]*.004f,p[3*i+2]+n[3*i+2]*.004f};float hit=mx;
  for(int q=0;q<k;q++){const float*T=t+9*q;float e1x=T[3]-T[0],e1y=T[4]-T[1],e1z=T[5]-T[2],e2x=T[6]-T[0],e2y=T[7]-T[1],e2z=T[8]-T[2];
   float hx=D[1]*e2z-D[2]*e2y,hy=D[2]*e2x-D[0]*e2z,hz=D[0]*e2y-D[1]*e2x;float a=e1x*hx+e1y*hy+e1z*hz;if(fabsf(a)<1e-12f)continue;float f=1/a;
   float sx=O[0]-T[0],sy=O[1]-T[1],sz=O[2]-T[2];float u=f*(sx*hx+sy*hy+sz*hz);if(u<0||u>1)continue;
   float qx=sy*e1z-sz*e1y,qy=sz*e1x-sx*e1z,qz=sx*e1y-sy*e1x;float v=f*(D[0]*qx+D[1]*qy+D[2]*qz);if(v<0||u+v>1)continue;
   float l=f*(e2x*qx+e2y*qy+e2z*qz);if(l>1e-4f&&l<hit)hit=l;}
  s+=c*(hit/mx);}
  o[i]=w>0?s/w:1;}}
'''
import ctypes
tmp = TMP; open(tmp + '/ao.c', 'w').write(csrc); subprocess.run(['gcc', '-O3', '-march=native', '-ffast-math', '-fopenmp', '-shared', '-fPIC', '-o', tmp + '/ao.so', tmp + '/ao.c', '-lm'], check=True); AO = ctypes.CDLL(tmp + '/ao.so')
NR = 48; gr = (1 + 5 ** .5) / 2; ii = np.arange(NR) + .5; yy = 1 - 2 * ii / NR; aa = 2 * np.pi * ii / gr; DIR = np.stack([np.sqrt(1 - yy * yy) * np.cos(aa), yy, np.sqrt(1 - yy * yy) * np.sin(aa)], -1).astype(np.float32)
def occlude(p, with_):
    T = np.concatenate([PARTS[n].P[1][PARTS[n].L[0]] for n in dict.fromkeys([p.name, *with_])]).astype(np.float32).reshape(-1, 9)
    us = np.unique(np.concatenate([l.reshape(-1) for l in p.L])); a, n = p.P[1][us].astype(np.float32), p.N[us].astype(np.float32); o = np.zeros(len(a), np.float32); c = lambda q: q.ctypes.data_as(ctypes.c_void_p)
    a, n, T = (np.ascontiguousarray(q) for q in (a, n, T)); AO.ao(c(a), c(n), len(a), c(T), len(T), c(DIR), len(DIR), ctypes.c_float(.35), c(o))
    p.shade = np.ones(p.n); p.shade[us] = np.clip(.42 + .66 * o, .4, 1)
for p in PARTS.values(): occlude(p, p.opt.get('with', []))
clock('daylight')

# ---------------------------------------------------------------- paint the atlas
clock('levels of detail')
k = 1.
while CHARTS.pack(k) > AH: k *= .97
print('atlas', len(CHARTS.C), 'cut-outs, scale', round(k, 3), 'height', CHARTS.pack(k), flush=True)
atlas = np.zeros((AH, AW, 4), np.uint8); atlas[..., :3] = 188; norm = np.zeros((AH, AW, 3), np.uint8); norm[:] = (128, 128, 255)
MEAN = {}
def mask_of(c, W, H):
    from PIL import ImageDraw
    m = Image.new('L', (W, H)); d = ImageDraw.Draw(m)
    for t in np.concatenate(c['f']): d.polygon([(float(a) * W, (1 - float(b_)) * H) for a, b_ in t], fill=255)
    return np.array(m) > 0
def grow(a, m, n):
    """Bleed the edge colours outward so filtering never picks up the background."""
    idx = ndimage.distance_transform_edt(~m, return_distances=False, return_indices=True); return a[idx[0], idx[1]]
def paint(c):
    im = SRC(c['tex']); H, W = im.shape[:2]; m = mask_of(c, W, H); pad = 4
    x0, y0, x1, y1 = c['box']; sx, sy = (x1 - x0) * W / c['w'], (y1 - y0) * H / c['h']; X0, Y0, X1, Y1 = x0 * W - pad * sx, (1 - y1) * H - pad * sy, x1 * W + pad * sx, (1 - y0) * H + pad * sy
    a0, b0, a1, b1 = max(0, int(X0) - 2), max(0, int(Y0) - 2), min(W, int(X1) + 3), min(H, int(Y1) + 3); cut = im[b0:b1, a0:a1]; mm = m[b0:b1, a0:a1]
    col = lin(cut[..., :3] / 255.); al = cut[..., 3] / 255.
    if c['mode'] == 'plain': col = np.ones_like(col); al = np.ones_like(al)
    elif c['mode'] in ('ratio', 'skin', 'hair', 'hairfull', 'mono'):
        w = mm & (al > .5); ref = REF.get((c['tex'], c['mode'])); 
        if ref is None: ref = (col[w].mean(0) if w.any() else np.array([.5] * 3)) + 1e-4
        if c['mode'] == 'mono': g_ = (col @ [.3, .59, .11]) / (ref @ np.array([.3, .59, .11])); g_ = np.maximum(g_, .62) if 'elegantsuit01_dye' in c['tex'] else g_; col = np.repeat(np.minimum(g_, 1.25 if 'shoes' in c['tex'] else 1.14 if c['part'][:4] in ('tee_', 'long') else 9)[..., None], 3, 2)
        elif c['mode'] in ('hair', 'hairfull'): g_ = (col @ [.3, .59, .11]) / (ref @ np.array([.3, .59, .11])); col = np.repeat((.25 + .75 * g_)[..., None], 3, 2)
        else:
            col = col / ref
            if ref.mean() < .12: g_ = (col @ [.3, .59, .11])[..., None]; col = g_ + (col - g_) * .45  # dark skins: what colour there is is mostly noise
    if c['mode'] == 'hair': solid = al > .35
    else: solid = ndimage.binary_erosion(mm, iterations=1) if mm.sum() > 400 else mm; al = np.ones_like(al)
    if solid.any(): col = grow(col, solid, 0)
    v = np.dstack([enc(np.clip(col * .5, 0, 1)), al]); box = (X0 - a0, Y0 - b0, X1 - a0, Y1 - b0); size = (c['w'] + 2 * pad, c['h'] + 2 * pad)
    r = np.dstack([np.array(Image.fromarray(v[..., q].astype(np.float32)).resize(size, Image.BOX if sx > 1.5 else Image.BILINEAR, box=tuple(np.clip(box, 0, [cut.shape[1], cut.shape[0]] * 2)))) for q in range(4)])
    if c['mode'] == 'hair':  # keep the coverage when it shrinks
        r[..., 3] = np.clip(r[..., 3] * 1.12, 0, 1)
    got = np.clip(np.nan_to_num(r) * 255 + .5, 0, 255).astype(np.uint8); nn = None
    nt = NORMALS.get(c['tex'])
    if nt:
        N = SRC(nt); f = N.shape[1] / W; q = N[..., :3].astype(np.float32); bx = tuple(np.clip([X0 * f, Y0 * f, X1 * f, Y1 * f], 0, [N.shape[1], N.shape[0]] * 2))
        nn = np.dstack([np.array(Image.fromarray(q[..., j]).resize(size, Image.BOX, box=bx)) for j in range(3)]); nn = np.clip(nn, 0, 255).astype(np.uint8)
    return got, nn
from multiprocessing import get_context
with get_context('fork').Pool(4) as pool: got = pool.map(paint, CHARTS.C, chunksize=4)
for c, (a_, n_) in zip(CHARTS.C, got):
    r_ = np.s_[c['y'] - 4:c['y'] + c['h'] + 4, c['x'] - 4:c['x'] + c['w'] + 4]; atlas[r_] = a_
    if n_ is not None: norm[r_] = n_
atlas[-8:, -8:] = 188, 188, 188, 255  # plain, for things modelled in code
clock('painted'); os.makedirs(OUT + '/s', exist_ok=True)
def shrink(a):  # halve, weighting colour by cover so hair keeps its colour at the edges
    f = a.astype(np.float32); w_ = f[..., 3:] + 1; q = lambda z: z.reshape(z.shape[0] // 2, 2, z.shape[1] // 2, 2, -1).mean((1, 3)); return np.dstack([q(f[..., :3] * w_) / q(w_), np.clip(q(f[..., 3:]) * 1.1, 0, 255)]).astype(np.uint8)
SAVE = [(Image.fromarray(atlas), '/people.webp', dict(quality=86, exact=True, alpha_quality=90)), (Image.fromarray(shrink(atlas)), '/s/people.webp', dict(quality=86, exact=True, alpha_quality=90)),
        (Image.fromarray(norm).resize((AW // 2, AH // 2), Image.BOX), '/people_n.webp', dict(quality=84)), (Image.fromarray(norm).resize((AW // 4, AH // 4), Image.BOX), '/s/people_n.webp', dict(quality=84))]
for im_, f_, o_ in SAVE: im_.save(OUT + f_, method=METHOD, **o_)

# ---------------------------------------------------------------- write
blob = b''; meta = {'atlas': [AW, AH], 'plain': [1 - 4 / AW, 1 - 4 / AH], 'joints': np.round(J0, 4).tolist(), 'D': D, 'slots': list(SLOT), 'parts': {}, 'extra': EXTRA}
def put(a):
    global blob
    blob += b'\0' * (-len(blob) % 4); o = len(blob); blob += np.ascontiguousarray(a).tobytes(); return o
tot = 0
for p in PARTS.values():
    uv = np.zeros((p.n, 2)); o = 0
    for u, cid in p.uv:
        for c in np.unique(cid):
            m = cid == c; C = CHARTS.C[c]; x0, y0, x1, y1 = C['box']; j = np.where(m)[0]
            uv[o + j, 0] = (C['x'] + (u[j, 0] - x0) / (x1 - x0) * C['w']) / AW; uv[o + j, 1] = (C['y'] + (y1 - u[j, 1]) / (y1 - y0) * C['h']) / AH
        o += len(u)
    used = np.unique(np.concatenate([l.reshape(-1) for l in p.L])); mp = np.full(p.n, -1); 
    # in the order the near level draws them
    seq = np.concatenate([p.L[0].reshape(-1), p.L[1].reshape(-1)]); _, fi = np.unique(seq, return_index=True); used = seq[np.sort(fi)]; mp[used] = np.arange(len(used))
    q = lambda a: np.clip(np.round(a * 1e4), -32767, 32767).astype('<i2')
    thick = 'P0' if p.opt.get('one') else 'all'; base = q(p.P[1][used]); e = {'n': len(used), 'group': p.group}
    e['pos'] = put(base.T)
    if not p.opt.get('one'): e['thin'] = put((q(p.P[0][used]) - base).T); e['fat'] = put((q(p.P[2][used]) - base).T)
    e['nor'] = put(np.clip(np.round(p.N[used] * 127), -127, 127).astype('i1').T); e['uv'] = put(np.clip(np.round(uv[used] * 65535), 0, 65535).astype('<u2').T)
    e['slot'] = put(p.slot[used]); e['shade'] = put(np.round(p.shade[used] * 255).astype('u1')); e['bone'] = put(p.b[used].T); e['w'] = put(np.round(p.w[used] * 255).astype('u1'))
    e['lod'] = [[put(mp[l].reshape(-1).astype('<u2')), l.size] for l in p.L]
    for k_, v_ in p.opt.get('say', {}).items(): e[k_] = v_
    meta['parts'][p.name] = e; tot += len(used)
    print(f'{p.name:14s} {len(p.F):6d} -> {len(p.L[0]):5d} {len(p.L[1]):4d}  verts {len(used)}')
h = json.dumps(meta, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4)
z = zlib.compress(struct.pack('<I', len(h)) + h + blob, 9); open(OUT + '/people.bin', 'wb').write(z)
print('verts', tot, 'raw', len(blob), 'packed', len(z), 'atlas', os.path.getsize(OUT + '/people.webp'), os.path.getsize(OUT + '/people_n.webp'))
