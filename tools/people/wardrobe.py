# What everybody can wear. Run by build.py, which has the tools.
T = 'outfit_'
def islands(x):
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    e = np.concatenate([x.U[:, [0, 1]], x.U[:, [1, 2]]]); _, l = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (len(x.uv),) * 2), False); l = l[x.U[:, 0]]; u, inv = np.unique(l, return_inverse=True); return inv
NORMALS = {T + 'male_casualsuit02_solid.jpg': T + 'male_casualsuit02_normal.jpg', T + 'male_casualsuit05_dye.jpg': T + 'male_casualsuit05_normal.jpg', T + 'male_casualsuit01_dye.jpg': T + 'male_casualsuit01_normal.jpg',
           T + 'female_casualsuit01_dye.jpg': T + 'female_casualsuit01_normal.jpg', T + 'male_casualsuit06_dye.jpg': T + 'male_casualsuit06_normal.jpg', T + 'female_elegantsuit01_dye.jpg': T + 'female_elegantsuit01_normal.jpg',
           T + 'male_casualsuit02_dye.jpg': T + 'male_casualsuit02_normal.jpg', T + 'female_casualsuit02_dye.jpg': T + 'female_casualsuit02_normal.jpg', T + 'female_sportsuit01_dye.jpg': T + 'female_sportsuit01_normal.jpg'}
NORMALS = {k: v for k, v in NORMALS.items() if os.path.exists(P + 'textures/' + v)}
from scipy.spatial import cKDTree

def wool(sz=512, twill=1.):
    def f():
        r = np.random.default_rng(3); n = r.normal(size=(sz, sz)); a = ndimage.gaussian_filter(n, .7, mode='wrap'); y, x = np.mgrid[:sz, :sz]
        t = np.sin((x + y) * 2 * np.pi / 8) * twill * 5; low = ndimage.gaussian_filter(n, 24, mode='wrap'); v = 150 + a / a.std() * 2.5 + t * .5 + low / low.std() * 3
        return np.dstack([np.clip(v, 0, 255)] * 3 + [np.full((sz, sz), 255.)]).astype(np.uint8)
    return f
def strands(w=256, h=512, n=420, seed=1, taper=.75):
    """A lock of hair, root at the top, thinning to its tip."""
    def f():
        from PIL import ImageDraw
        r = np.random.default_rng(seed); K = 3; L = Image.new('L', (w * K, h * K), 120); A = Image.new('L', (w * K, h * K), 0); dl, da = ImageDraw.Draw(L), ImageDraw.Draw(A)
        for i in range(n):
            x0 = r.uniform(.06, .94); end = (1 - abs(x0 - .5) ** 2 * 1.3) * r.uniform(.74, 1.); to = .5 + (x0 - .5) * (1 - taper * r.uniform(.4, 1)); b = r.normal(0, .035); c = int(np.clip(r.normal(150, 42) + 30 * (i / n - .5), 40, 250)); wd = r.uniform(2.2, 5.5)
            pts = [((x0 + (to - x0) * t ** 1.5 + b * np.sin(t * 5 + i)) * w * K, t * end * h * K) for t in np.linspace(0, 1, 16)]
            for j in range(15): q = max(1, int(wd * (1 - .75 * j / 15))); dl.line(pts[j:j + 2], fill=c, width=q); da.line(pts[j:j + 2], fill=255, width=q)
        l = np.array(L.resize((w, h), Image.BOX)); a = np.array(A.resize((w, h), Image.BOX)); return np.dstack([l, l, l, a])
    return f
PAINT.update({'wool': wool(), 'strand': strands(taper=.38)})
for t, r in ((T + 'male_casualsuit02_dye.jpg', [(.49, .085, .63, .245)]), (T + 'male_casualsuit04_dye.jpg', [(.49, .085, .63, .245)]), (T + 'male_casualsuit06_dye.jpg', [(.17, .10, .38, .17), (.42, .10, .66, .19), (.72, .10, .78, .17)]), (T + 'female_casualsuit01_dye.jpg', [(.70, .14, .88, .33)]), (T + 'female_casualsuit02_dye.jpg', [(.70, .14, .88, .33)])): PAINT[t] = plain(t, *r)
REF = {}
def skinref(t):
    im = SRC(t); H, W = im.shape[:2]; q = lin(im[int(.52 * H):int(.60 * H), int(.885 * W):int(.93 * W), :3] / 255.).reshape(-1, 3); REF[(t, 'skin')] = np.median(q, 0); return t
for t in SKIN.values(): skinref(t)

MO = {'m': 'outfit_male_', 'f': 'outfit_female_'}
def inflate(meshes, amt):
    r = []
    for x in meshes:
        n = np.zeros_like(x.pv); c = np.cross(x.pv[x.F[:, 1]] - x.pv[x.F[:, 0]], x.pv[x.F[:, 2]] - x.pv[x.F[:, 0]])
        for k_ in range(3): np.add.at(n, x.F[:, k_], c)
        n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9; y = Mesh(); y.__dict__.update(x.__dict__); y.pv = x.pv + n * np.asarray(amt(x.pv, n))[:, None]; r.append(y)
    return r

def quarter(x, keep):
    """Just these faces, each cut into four."""
    def mid(F, *A):
        e = np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1); u, inv = np.unique(e, axis=0, return_inverse=True); inv = np.ravel(inv); n, m = len(A[0]), len(F); a, b, c = n + inv[:m], n + inv[m:2 * m], n + inv[2 * m:]
        return [np.concatenate([q, q[u].mean(1)]) for q in A], np.concatenate([np.c_[F[:, 0], a, c], np.c_[a, F[:, 1], b], np.c_[c, b, F[:, 2]], np.c_[a, b, c]])
    y = Mesh(); y.__dict__.update(x.__dict__); (y.pv, y.g), y.F = mid(x.F[keep], x.pv, x.g); (y.uv,), y.U = mid(x.U[keep], x.uv); return y
# ---- tops
for g in 'mf':
    G = 'm' if g == 'm' else 'f'; bot = [f'jeans_{g}']
    if g == 'm':
        x = fit('outfit_male_casualsuit06', g); c = comp(x[1]); p = part('tee_m', 'top', tris=(1700, 170), **{'with': bot}); p.add(inflate(x, lambda q, n: .003 * np.ones(len(q))), c == 0, 'shirt', T + 'male_casualsuit06_dye.jpg', 'mono', 330)
    else:
        x = fit('outfit_female_casualsuit01', g); c = comp(x[1]); p = part('tee_f', 'top', tris=(1500, 170), **{'with': bot}); p.add(inflate(x, lambda q, n: .005 * np.ones(len(q))), c == 0, 'shirt', T + 'female_casualsuit01_dye.jpg', 'mono', 330)
    skin(p, g, x[1].dele, lambda m: arms(m) | ((cen(m)[:, 1] > 1.2)))
    x = fit('outfit_male_casualsuit02', g); c = comp(x[1]); p = part(f'long_{g}', 'top', tris=(1500, 170), say={'cloth': 1}, **{'with': bot}); p.add(x, c == 1, 'shirt', T + 'male_casualsuit02_dye.jpg', 'mono', 330); skin(p, g, x[1].dele, lambda m: hands(m) | ((cen(m)[:, 1] > 1.2) & ~arms(m)))
    x = fit('outfit_male_casualsuit05', g); c = comp(x[1]); p = part(f'jacket_{g}', 'top', tris=(2400, 230), **{'with': bot})
    p.add(x, c == 1, 'shirt', T + 'male_casualsuit05_dye.jpg', 'mono', 330); p.add(x, (c == 0) | (c == 2), 'inner', T + 'male_casualsuit05_solid.jpg', 'mono', 300); skin(p, g, x[1].dele, lambda m: hands(m) | ((cen(m)[:, 1] > 1.2) & ~arms(m)))
    # a button-up with its sleeves down
    if g == 'm':
        x = fit('outfit_male_casualsuit01', g); u = x[1].uv[x[1].U].mean(1); jean = (u[:, 0] > .35) & (u[:, 0] < .715); p = part('shirt_m', 'top', tris=(2200, 200), **{'with': bot}); p.add(x, ~jean & (cen(x[1])[:, 1] > .82), 'shirt', T + 'male_casualsuit01_dye.jpg', 'mono', 330); skin(p, g, x[1].dele, lambda m: arms(m) | (cen(m)[:, 1] > 1.2))
    else:
        x = fit('outfit_female_elegantsuit01', g); c = comp(x[1]); p = part('shirt_f', 'top', tris=(1700, 180), **{'with': bot}); p.add(inflate(x, lambda q, n: -.012 * sm(1.03, .98, q[:, 1])), (c == 1) & (x[1].pv[x[1].F][:, :, 1].max(1) > .965), 'shirt', T + 'female_elegantsuit01_dye.jpg', 'mono', 330, lambda q, k_: np.stack([q[:, 0], np.maximum(q[:, 1], .965), q[:, 2]], 1)); skin(p, g, x[1].dele, lambda m: arms(m) | (cen(m)[:, 1] > 1.2))
    # suit jacket, and the same cut let down to the knee for a winter coat
    x = fit('outfit_male_elegantsuit01', g); c = comp(x[1]); suit = c == 1; I_ = islands(x[1]); white = suit & np.isin(I_, (3, 6, 17, 18, 19, 20)); small = suit & np.isin(I_, (*range(11, 17), 21, 22))
    p = part(f'suit_{g}', 'top', tris=(2500, 240), **{'with': bot}); dye = T + 'male_elegantsuit01_dye.jpg'
    p.add(x, suit & ~white & ~small, 'shirt', dye, 'mono', 300); p.add(x, small, 'leather', dye, 'mono', 300); p.add(x, white, 'white', T + 'male_elegantsuit01.jpg', 'full', 420); skin(p, g, x[1].dele, lambda m: hands(m))
    p = part(f'coat_{g}', 'top', tris=(3000, 290), **{'with': bot}); sh_ = suit & ~white & ~small
    y = [quarter(q, sh_) for q in inflate(x, lambda q, n: .010 * sm(.7, .95, q[:, 1]))]; body_ = np.isin(np.argmax(y[1].g, 1), (0, 1, 7, 9)); on_ = np.zeros(len(body_), bool); on_[y[1].F] = 1; body_ &= on_; low = np.percentile(y[1].pv[body_, 1], 1.5); Y0, HEM = low + .115, .52
    for q in y:
        v_ = q.pv; t = np.clip((Y0 - v_[:, 1]) / (Y0 - low), 0, 1.0) * body_; b2 = t > 0; band = v_[body_ & (np.abs(v_[:, 1] - Y0) < .02)]; cx = (band[:, 0].max() + band[:, 0].min()) / 2; a = np.arctan2(v_[:, 2], v_[:, 0] - cx); fl = 1 + .20 * t + (.035 * np.sin(a * 8 + .6) + .02 * np.sin(a * 5)) * t ** 1.3
        q.pv = np.where(b2[:, None], np.stack([cx + (v_[:, 0] - cx) * fl, np.where(b2, Y0 - (Y0 - HEM) * (t * .55 + .45 * t ** 1.6), 0), v_[:, 2] * fl], 1), v_); w_ = q.g.copy(); h_ = .62 * t; sd = sm(-.08, .08, v_[:, 2]); W_ = np.zeros_like(w_); W_[:, PELVIS] = 1 - h_; W_[:, HIP_L] = h_ * sd; W_[:, HIP_R] = h_ * (1 - sd); k_ = sm(0, .25, t)[:, None]; q.g = w_ * (1 - k_) + W_ * k_
    al_ = np.ones(len(y[1].F), bool); p.add(y, al_, 'shirt', dye, 'mono', 300); z_ = inflate(x, lambda q, n: .010 * sm(.7, .95, q[:, 1])); p.add(z_, small, 'leather', dye, 'mono', 300); p.add(z_, white, 'white', T + 'male_elegantsuit01.jpg', 'full', 420); skin(p, g, x[1].dele, lambda m: hands(m))

# ---- below the waist
# bare legs draw in a little where a sock goes over them, or the skin shows through its top in spikes
ankle = lambda q, n: -.012 * sm(.262, .222, q[:, 1])
def leg(x): return legs(x) & (cen(x)[:, 1] < .9)
x = fit('outfit_male_casualsuit02', 'm'); c = comp(x[1]); part('jeans_m', 'bottom', tris=(1300, 150), **{'with': ['long_m']}).add(x, c == 0, 'legs', T + 'male_casualsuit02_dye.jpg', 'mono', 330)
x = fit('outfit_female_casualsuit01', 'f'); c = comp(x[1]); part('jeans_f', 'bottom', tris=(1300, 150), **{'with': ['long_f']}).add(inflate(x, lambda q, n: .008 * sm(.42, .12, q[:, 1])), c == 1, 'legs', T + 'female_casualsuit01_dye.jpg', 'mono', 330)
x = fit('outfit_male_elegantsuit01', 'm'); c = comp(x[1]); part('suitlegs_m', 'bottom', tris=(1100, 140), **{'with': ['suit_m']}).add(inflate(x, lambda q, n: .005 * sm(.4, .12, q[:, 1])), c == 0, 'legs', T + 'male_elegantsuit01_dye.jpg', 'mono', 260)
x = fit('outfit_female_sportsuit01', 'f'); c = comp(x[1]); part('leggings_f', 'bottom', tris=(1100, 140), **{'with': ['long_f']}).add(inflate(x, lambda q, n: .007 * sm(.42, .12, q[:, 1])), c == 1, 'legs', T + 'female_sportsuit01_dye.jpg', 'mono', 260)
x = fit('outfit_female_elegantsuit01', 'f'); c = comp(x[1]); p = part('skirt_f', 'bottom', tris=(1300, 170), **{'with': ['long_f']}); p.add(inflate(x, lambda q, n: .006 * np.ones(len(q))), c == 0, 'legs', T + 'female_elegantsuit01_dye.jpg', 'mono', 300); skin(p, 'f', None, lambda m: leg(m) & (cen(m)[:, 1] < .66) & (cen(m)[:, 1] > .15), 'bare', thin=ankle)
x = fit('outfit_female_casualsuit02', 'f'); c = comp(x[1]); p = part('shorts_f', 'bottom', tris=(1700, 170), **{'with': ['long_f']}); p.add(x, c == 0, 'legs', T + 'female_casualsuit02_dye.jpg', 'mono', 330); skin(p, 'f', None, lambda m: leg(m) & (cen(m)[:, 1] < .80) & (cen(m)[:, 1] > .15), 'bare', thin=ankle)
# shorts cut from the jeans, let out at the knee
x = fit('outfit_male_casualsuit02', 'm'); c = comp(x[1]); w_ = inflate(x, lambda q, n: .004 + .022 * sm(.86, .60, q[:, 1])); p = part('shorts_m', 'bottom', tris=(1600, 170), **{'with': ['long_m']}); p.add(w_, (c == 0) & (x[1].pv[x[1].F][:, :, 1].max(1) > .545), 'legs', T + 'male_casualsuit02_dye.jpg', 'mono', 330, lambda q, k_: np.stack([q[:, 0], np.maximum(q[:, 1], .545), q[:, 2]], 1))
skin(p, 'm', None, lambda m: leg(m) & (cen(m)[:, 1] < .68) & (cen(m)[:, 1] > .15), 'bare', thin=ankle)
# bare knees and thick hose, for a kilt
hose = lambda q, n: .0035 + .009 * sm(.395, .405, q[:, 1]) * sm(.455, .445, q[:, 1])
b_ = [f.mesh(base_mesh(v)) for f, v in zip(FIT['m'], MALE)]; y_ = cen(b_[1])[:, 1]; p = part('kilted_m', 'bottom', tris=(1300, 160), **{'with': ['long_m']}); skin(p, 'm', None, lambda m: legs(m) & (cen(m)[:, 1] < .93) & (cen(m)[:, 1] > .40), 'bare')
p.add(inflate(b_, hose), legs(b_[1]) & (b_[1].pv[b_[1].F][:, :, 1].min(1) < .452) & (y_ > .09), 'socks', SKIN['m'], 'plain', 60, lambda q, k_: np.stack([q[:, 0], np.minimum(q[:, 1], .452), q[:, 2]], 1))

# hands alone, for the end of a robe's sleeve
for g in 'mf': skin(part(f'hands_{g}', 'hands', tris=(420, 50), **{'with': []}), g, None, lambda m: hands(m))

# ---- shoes (with their socks)
for g in 'mf':
    for nm, src, box, mode in (('brogue', 'shoes_shoes01', (.82, .74, 1.01, 1.01), 'mono'), ('trainer', 'shoes_shoes05', (.77, -.01, 1.01, .15), 'mono')):
        x = fit(src, g); p = part(f'{nm}_{g}', 'shoes', tris=(700, 60)); s_ = uvbox(x[1], *box); tx = x[1].meta['material']['diffuse']; sole = uvbox(x[1], *((.0, .68, .83, 1.01) if nm == 'brogue' else (.2, .72, 1.01, 1.01))) & ~s_
        p.add(x, ~s_ & ~sole, 'shoes', tx, mode if nm == 'brogue' else 'mono', 420); p.add(x, sole, 'sole', tx, 'mono', 120); p.add(inflate(x, lambda q, n: -.005 * sm(.10, .15, q[:, 1])), s_, 'socks', tx, 'mono', 200)

# ---- heads
def feat(*a): return [(n, w) for n, w in a]
SM = lambda k_, r='caucasian': feat(*[(f'expression/units/{r}/{n}', k_ * w) for n, w in (('mouth-corner-puller', 1.), ('eye-left-slit', .35), ('eye-right-slit', .35), ('mouth-elevation', .15), ('eyebrows-left-inner-up', .55), ('eyebrows-right-inner-up', .55), ('eyebrows-left-extern-up', .25), ('eyebrows-right-extern-up', .25))])
C, A_, N_ = 'caucasian', 'asian', 'african'
sk = lambda age, r, g, v='': f'skin_{age}_{r}_{"male" if g == "m" else "female"}{v}.jpg'
HEADS = {
 'm0': ('m', dict(race={C: 1}, weight=.5), SM(.55) + feat(('nose/nose-hump-incr', .3), ('chin/chin-prominent-incr', .3)), sk('young', C, 'm'), 'blue', 9),
 'm1': ('m', dict(race={C: 1}, weight=.8, age=.68), SM(.35) + feat(('head/head-round', .5), ('nose/nose-volume-incr', .5), ('chin/chin-jaw-drop-incr', .2)), sk('middleage', C, 'm'), 'grey', 12),
 'm2': ('m', dict(race={C: 1}, weight=.45, age=.95), SM(.3) + feat(('head/head-rectangular', .5), ('nose/nose-scale-vert-incr', .4)), sk('old', C, 'm'), 'lightblue', 1),
 'm3': ('m', dict(race={N_: 1}, weight=.5), SM(.6, N_) + feat(('head/head-oval', .4)), sk('young', N_, 'm'), 'darkbrown', 12),
 'm4': ('m', dict(race={A_: 1}, weight=.5), SM(.45, A_) + feat(('head/head-oval', .4)), sk('young', A_, 'm'), 'darkbrown', 1),
 'm5': ('m', dict(race={C: .8, A_: .2}, weight=.38), SM(.25) + feat(('head/head-triangular', .4), ('nose/nose-point-up', .5), ('eyes/r-eye-scale-incr', .3), ('eyes/l-eye-scale-incr', .3)), sk('young', C, 'm', '2'), 'green', 12),
 'm6': ('m', dict(race={C: .55, N_: .15, A_: .3}, weight=.6, age=.6), SM(.45) + feat(('nose/nose-scale-vert-incr', .3), ('head/head-square', .4)), sk('middleage', A_, 'm'), 'brown', 9),
 'hamish': ('m', dict(race={C: 1}, weight=.9, age=.64), SM(.85) + feat(('head/head-square', .5), ('nose/nose-volume-incr', .9), ('nose/nose-scale-horiz-incr', .5), ('cheek/l-cheek-volume-incr', .6), ('cheek/r-cheek-volume-incr', .6)), sk('middleage', C, 'm'), 'blue', 9),
 'f0': ('f', dict(race={C: 1}, weight=.5), SM(.6), sk('young', C, 'f'), 'blue', 1),
 'f1': ('f', dict(race={C: 1}, weight=.75, age=.68), SM(.45) + feat(('head/head-round', .5)), sk('middleage', C, 'f'), 'brown', 10),
 'f2': ('f', dict(race={C: 1}, weight=.5, age=.95), SM(.4), sk('old', C, 'f'), 'grey', 6),
 'f3': ('f', dict(race={N_: 1}, weight=.5), SM(.6, N_), sk('young', N_, 'f'), 'darkbrown', 1),
 'f4': ('f', dict(race={A_: 1}, weight=.45), SM(.55, A_), sk('young', A_, 'f'), 'darkbrown', 10),
 'f5': ('f', dict(race={C: .75, N_: .25}, weight=.5), SM(.4) + feat(('head/head-oval', .5), ('nose/nose-point-up', .4)), sk('young', C, 'f', '2'), 'green', 6),
}
HV, HFIT = {}, {}
for n, (g, kw, ex, tex_, eye, brow) in HEADS.items():
    bad = [e for e, _ in ex if e not in TM['targets']]
    if bad: print('no such shape', bad)
    skinref(tex_); v = body(1 if g == 'm' else 0, extra=ex, **kw); f = Fit(v, 1. if g == 'm' else 1.03); HV[n], HFIT[n] = v, f; bm = f.mesh(base_mesh(v)); m = headmask(g)[bm.F].all(1); I_ = islands(bm); m &= I_ != 1; sock_ = np.isin(I_, (3, 6))
    p = part('head_' + n, 'head', one=True, tris=(3000 if n == 'hamish' else 2300, 240), **{'with': []}); p.add([bm], m & ~sock_, 'skin', tex_, 'skin', 1000 if n == 'hamish' else 820); p.add([bm], m & sock_, 'skin', SKIN['m'], 'skin', 300)
    p.add([f.mesh(proxy('eyes_low-poly', v))], allf(proxy('eyes_low-poly', v)), 'white', f'eyes_{eye}.png', 'full', 2600)
    e = f.mesh(proxy(f'eyebrows_eyebrow{brow:03d}', v)); p.add([e], allf(e), 'brow', f'eyebrows_eyebrow{brow:03d}.png', 'hair', 2600, lambda q, k_: q + [.0012, 0, 0])
    if g == 'f': e = f.mesh(proxy('eyelashes_eyelashes01', v)); p.add([e], allf(e), 'brow', 'eyelashes_eyelashes01.png', 'hair', 2600)

# ---- hair, each cut on the plain man's or woman's head, with how to stretch it to everyone else's
EXTRA = {'fit': {n: {} for n in HEADS}, 'sex': {n: h[0] for n, h in HEADS.items()}, 'hat': {}}
hj = J0[HEAD]; HPV = {n: HFIT[n].mesh(base_mesh(HV[n])).pv for n in HEADS}
def refit(nm, src, near):
    """Scale and shift per axis that takes head `src` to every other, judged on the vertices `near`."""
    a = src[near] - hj
    for n in HEADS:
        b2 = HPV[n][near] - hj; r = []
        for k_ in range(3): s_, o_ = np.polyfit(a[:, k_], b2[:, k_], 1); s_ = float(np.clip(s_, .85, 1.2)); r += [round(s_, 4), round(float((b2[:, k_] - a[:, k_] * s_).mean()), 5)]
        EXTRA['fit'][n][nm] = r
for nm, src, g, tr in (('crop', 'culturalibre_hair_02', 'm', (1600, 160)), ('swept', 'short03', 'm', (1300, 150)), ('short', 'short02', 'm', (1700, 170)), ('tousled', 'culturalibre_hair_05', 'm', (1900, 180)), ('afro', 'afro01', 'm', (1300, 150)), ('bob', 'bob02', 'f', (1500, 170)), ('long', 'long01', 'f', (1900, 200)), ('ponytail', 'ponytail01', 'f', (1900, 200)), ('bun', 'rehmanpolanski_hair_bun_brown', 'f', (1700, 180)), ('fringe', 'toigo_curled_under_bob_with_bangs', 'f', (1700, 180)), ('braid', 'braid01', 'f', (2000, 200))):
    x = proxy('hair_' + src, SHAPE[g][1]); x = FIT[g][1].mesh(x); p = part('hair_' + nm, 'hair', one=True, tris=tr, **{'with': []}); tx = x.meta['material']['diffuse']; dy = tx.replace('.png', '_dye.png').replace('.jpg', '_dye.jpg'); tx = dy if os.path.exists(P + 'textures/' + dy) else tx
    p.add(inflate([x], lambda q, n: .003 * (n[:, 1] > .2)), allf(x), 'hair', tx, 'hair', 520); hm = np.where(headmask(g))[0]; r_ = hm[cKDTree(x.pv).query(rest[g][hm])[0] < .025]; refit(nm, rest[g], r_)

def lock(root, d, up, L, w, droop, curl, r):
    """One flat lock of hair: three rows of two."""
    s_ = np.cross(d, up); s_ /= np.linalg.norm(s_) + 1e-9; pts = []; p_ = root.copy(); q = d / np.linalg.norm(d); n_ = 4
    for i in range(n_ + 1):
        t = i / n_; pts.append((p_ - s_ * w * (1 - .2 * t), p_ + s_ * w * (1 - .2 * t))); q = q + np.array([0, -droop, 0]) + s_ * curl * np.sin(t * 5 + r) ; q /= np.linalg.norm(q); p_ = p_ + q * L / n_
    return pts
def fur(nm, group, slot, head, where, length, width, count, flow, droop, tris, shell=.006, dens=520):
    """A coat of overlapping locks over a thin shell, growing where `where` says on the given head."""
    g = HEADS[head][0]; bm = HFIT[head].mesh(base_mesh(HV[head])); F = bm.F[headmask(g)[bm.F].all(1)]; pv = bm.pv; N0 = normals(pv, F); c_ = pv[F].mean(1); W_ = where(c_, N0[F].mean(1)); ok = W_ > .02
    p = part(nm, group, one=True, tris=tris, flags=[], **{'with': []}); r = np.random.default_rng(11)
    # shell
    y = Mesh(); y.pv = pv + N0 * (shell * np.clip(where(pv, N0), 0, 1))[:, None]; y.g = bm.g; f_ = F[ok]; y.F = f_; y.uv = np.stack([.3 + .4 * ((pv[:, 2] * 3) % 1), .75 + .2 * ((pv[:, 1] * 3) % 1)], -1); y.U = f_; p.add([y], np.ones(len(f_), bool), slot, 'strand', 'hairfull', 400)
    ar = np.linalg.norm(np.cross(pv[F[:, 1]] - pv[F[:, 0]], pv[F[:, 2]] - pv[F[:, 0]]), axis=1) * np.clip(W_, 0, 1); ar[~ok] = 0; pick = r.choice(len(F), count, p=ar / ar.sum()); V = []; G_ = []; U_ = []; FF = []; NN = []
    for i, t in enumerate(pick):
        b3 = r.dirichlet([1, 1, 1]); q = b3 @ pv[F[t]]; n_ = b3 @ N0[F[t]]; n_ /= np.linalg.norm(n_); L = length(q[None])[0] * r.uniform(.75, 1.2); d = flow(q, n_, r); w = width * r.uniform(.7, 1.3); o = len(V); mir = r.random() < .5; left = r.random() < .5
        for j, (a, b2) in enumerate(lock(q + n_ * .002, d, n_, L, w, droop, .16, r.uniform(0, 6))):
            u0, u1 = (.02, .98) if not mir else (.98, .02); V += [a, b2]; U_ += [(u0, .99 - .98 * j / 4), (u1, .99 - .98 * j / 4)]; G_ += [b3 @ bm.g[F[t]]] * 2
            nn = n_ * .75 + d / np.linalg.norm(d) * .15 + np.array([0, .25 * (1 - j / 4), 0]); NN += [nn / np.linalg.norm(nn)] * 2
            if j: FF += [(o + 2 * j - 2, o + 2 * j - 1, o + 2 * j), (o + 2 * j - 1, o + 2 * j + 1, o + 2 * j)]
    y2 = Mesh(); y2.pv = np.array(V); y2.g = np.array(G_); y2.uv = np.array(U_); q = np.array(FF); nq = np.cross(y2.pv[q[:, 1]] - y2.pv[q[:, 0]], y2.pv[q[:, 2]] - y2.pv[q[:, 0]]); flip = (nq * np.array(NN)[q[:, 0]]).sum(1) < 0; q[flip] = q[flip][:, ::-1]; y2.F = q; y2.U = q
    n0 = p.n; p.add([y2], np.ones(len(q), bool), slot, 'strand', 'hair', dens); NNa = np.array(NN)
    def nor(pp):
        out_ = pp.N.copy(); _, first = np.unique(q.reshape(-1).astype(np.int64) * 1000003 + q.reshape(-1), return_index=True); out_[n0:] = NNa[q.reshape(-1)[first]]; return out_
    p.opt['normals'] = nor; hv = np.unique(F[ok]); refit(nm.split('_', 1)[1] if group == 'hair' else nm, pv, hv); return p

EY = lambda n: HFIT[n].q[BM['joints']['eye.L____head']].mean(0)  # (in the unposed frame; only its height matters)
def face_frame(n):
    bm = HFIT[n].mesh(base_mesh(HV[n])).pv[:NB]; e = HFIT[n].mesh(proxy('eyes_low-poly', HV[n])).pv; eye = e[:, 1].mean(); m = headmask(HEADS[n][0])[:NB]; q = bm[m]; fr = q[np.abs(q[:, 2]) < .01]; nose = fr[(fr[:, 1] < eye) & (fr[:, 1] > eye - .07)]; tip = nose[np.argmax(nose[:, 0])]
    chin = fr[(fr[:, 1] < tip[1] - .04) & (fr[:, 1] > tip[1] - .10)]; ch = chin[np.argmax(chin[:, 0] - (chin[:, 1] - tip[1]) * -.25)]
    return dict(eye=eye, tip=tip, chin=ch, top=q[:, 1].max(), ear=float(q[np.argmax(np.abs(q[:, 2]))][0]))
FR = {n: face_frame(n) for n in HEADS}; print({n: {k_: np.round(v_, 3).tolist() for k_, v_ in f.items()} for n, f in FR.items() if n in ('m0', 'hamish', 'f0')})
def beardmask(n, tash=True):
    f = FR[n]; tip, eye = f['tip'], f['eye']
    def w(q, N0):
        dy = q[:, 1] - tip[1]; az = np.abs(q[:, 2]); x = q[:, 0]; face = x > f['ear'] - .012
        # up to a line from the ear to the corner of the mouth, leaving the lips and nose clear
        line = np.interp(az, [0, .028, .045, .07, .09], [-.012, -.016, -.028, -.006, .035]); j_ = sm(.004, -.006, dy - line); lips = sm(1.15, .85, np.hypot(q[:, 2] / .027, (dy + .034) / .013)); below = sm(-.135, -.115, dy); under = sm(-.03, .0, x - (f['ear'] - .005)); nostril = sm(-.004, -.012, dy); throat = sm(-.004, .010, x - (f['ear'] + .012 + 1.1 * np.maximum(0, -dy - .062)))
        return j_ * (1 - lips) * below * under * throat * np.where(az < .03, nostril, 1) * (N0[:, 0] * 0 + 1)
    return w
def beardflow(n, bushy):
    f = FR[n]
    def d(q, N0, r):
        out_ = np.array([q[0] - .0, 0, q[2] * 1.2]); out_ /= np.linalg.norm(out_) + 1e-9; tash_ = abs(q[2]) < .035 and q[1] > f['tip'][1] - .026
        if tash_: return np.array([.35, -.55, np.sign(q[2] + r.normal(0, .004)) * .95]) + r.normal(0, .12, 3)
        return out_ * (.30 if bushy else .3) + np.array([0, -1., 0]) + N0 * (.42 if bushy else .5) + r.normal(0, .10, 3)
    return d
f = FR['hamish']; fur('beard_big', 'beard', 'beard', 'hamish', beardmask('hamish'), lambda q: .03 + .055 * sm(f['tip'][1] - .02, f['tip'][1] - .085, q[:, 1]) * sm(.10, .03, np.abs(q[:, 2])) + .012, .0145, 300, beardflow('hamish', True), .0, (4300, 420), .010)
fur('beard_full', 'beard', 'beard', 'm0', beardmask('m0'), lambda q: .013 + .012 * sm(-.05, -.09, q[:, 1] - FR['m0']['tip'][1]), .0065, 260, beardflow('m0', False), .05, (1500, 150), .005)
EXTRA['frame'] = {n: {k_: np.round(v_, 4).tolist() for k_, v_ in f.items()} for n, f in FR.items()}
