"""Background terrain for the island map (no landmarks)."""
import math
import numpy as np
from scipy import ndimage
from core import *

YY, XX = np.mgrid[0:H, 0:W].astype(float)
CK = checker(H, W)

# ---------------------------------------------------------------- island
def island_mask():
    n1 = fbm(XX, YY, 110, 1)
    n2 = vnoise(XX, YY, 22, 2)
    r = np.sqrt(((XX - 962) / 470) ** 2 + ((YY - 548) / 300) ** 2)
    land = r < 1.0 + (n1 - 0.5) * 0.24 + (n2 - 0.5) * 0.05
    nb = (vnoise(XX, YY, 18, 3) - 0.5) * 0.12
    bay = ((XX - 615) / 112) ** 2 + ((YY - 655) / 92) ** 2 < 1 + nb
    cove = ((XX - 1322) / 98) ** 2 + ((YY - 505) / 78) ** 2 < 1 + nb
    land &= ~bay & ~cove
    lab, n = ndimage.label(land)
    sizes = ndimage.sum(land, lab, range(1, n + 1))
    land = lab == (1 + int(np.argmax(sizes)))
    land = ndimage.binary_fill_holes(land)
    return land


LAND = island_mask()
SEA = ~LAND
DSEA = ndimage.distance_transform_edt(SEA)    # distance from land (in sea)
DLAND = ndimage.distance_transform_edt(LAND)  # distance from sea (on land)

# ---------------------------------------------------------------- biomes
SEEDS = [
    ("beach", 742, 690), ("beach", 690, 610), ("beach", 700, 760),
    ("mud", 930, 570), ("mud", 900, 640), ("mud", 975, 610), ("mud", 870, 520),
    ("jungle", 1130, 435), ("jungle", 1190, 380), ("jungle", 1215, 470), ("jungle", 1080, 360),
    ("rocky", 1255, 560),
    ("meadow", 800, 500), ("meadow", 840, 440),
    ("forest", 700, 380), ("forest", 630, 455), ("forest", 690, 300), ("forest", 800, 320),
    ("forest", 600, 540),
    ("grass", 1040, 640), ("grass", 1250, 650), ("grass", 1110, 600), ("grass", 960, 720),
    ("grass", 1300, 420), ("grass", 1000, 420),
    ("rock", 985, 262), ("rock", 1095, 280), ("rock", 900, 268),
]
BIOMES = ["grass", "forest", "meadow", "mud", "jungle", "rocky", "rock", "beach"]


def biome_map(ox=0.0):
    wx = XX + (fbm(XX, YY, 45, 7) - 0.5) * 110 + ox
    wy = YY + (fbm(XX, YY, 45, 8) - 0.5) * 110 + ox
    best = np.full((H, W), 1e9)
    idx = np.zeros((H, W), int)
    for name, sx, sy in SEEDS:
        d = (wx - sx) ** 2 + (wy - sy) ** 2
        upd = d < best
        best[upd] = d[upd]
        idx[upd] = BIOMES.index(name)
    return idx


B1, B2 = biome_map(0), biome_map(2.0)
BIOME = np.where(CK, B1, B2)


def bmask(name):
    return BIOME == BIOMES.index(name)


# ---------------------------------------------------------------- calm zones
LABEL_ZONE = np.zeros((H, W), bool)
CLEAR = np.zeros((H, W), bool)
_cn = vnoise(XX, YY, 9, 41)
for g in GEOM:
    lx, ly = g["label_centre"]
    LABEL_ZONE |= ((XX + 0.5 - lx) / 70) ** 2 + ((YY + 0.5 - ly) / 27) ** 2 < 0.8 + 0.35 * _cn
    L = g["landmark"]
    CLEAR[L["y"] - 4:L["y"] + L["h"] + 4, L["x"] - 4:L["x"] + L["w"] + 4] = True
for g in GEOM:
    x, y, w, h = g["label_rect"]
    CLEAR[y:y + h, x:x + w] = True
CLEAR |= LABEL_ZONE

# ---------------------------------------------------------------- path & river geometry
PATH_PTS = []
SEG_POINTS = {}
for a, b, pts in PATH_SEGS:
    c = catmull(pts)
    PATH_PTS += c
    SEG_POINTS[(a, b)] = c
PATH_PTS += catmull(START_SPUR)

RIVER_CTRL = [(992, 236), (996, 270), (1005, 310), (1000, 350), (990, 390), (998, 430),
              (1018, 478), (1056, 526), (1116, 546), (1180, 540), (1232, 522), (1300, 505),
              (1360, 505)]
RIVER_PTS = catmull(RIVER_CTRL)
POOL = (1040, 420, 27, 12)


def stamp_mask(points, r):
    m = np.zeros((H, W), bool)
    R = int(math.ceil(r)) + 1
    dy, dx = np.mgrid[-R:R + 1, -R:R + 1]
    for p in points:
        cx, cy = p[0], p[1]
        ix, iy = int(round(cx)), int(round(cy))
        d = (dx + ix + 0.5 - cx - 0.5) ** 2 + (dy + iy + 0.5 - cy - 0.5) ** 2 <= r * r
        ys, xs = np.nonzero(d)
        ys = ys + iy - R; xs = xs + ix - R
        ok = (ys >= 0) & (ys < H) & (xs >= 0) & (xs < W)
        m[ys[ok], xs[ok]] = True
    return m


def river_masks():
    pts = np.array(RIVER_PTS)
    core = np.zeros((H, W), bool)
    # width grows downstream
    n = len(pts)
    for i in range(0, n, 3):
        t = i / n
        r = 2.6 + 4.2 * t
        core |= stamp_mask([pts[i]], r)
    spring = ((XX + 0.5 - 990) / 9) ** 2 + ((YY + 0.5 - 236) / 6) ** 2 <= 1
    core |= spring
    bank = ndimage.binary_dilation(core, iterations=2) & ~core
    return core & LAND, bank & LAND


RIVER, RBANK = river_masks()
PATH_EDGE = stamp_mask(PATH_PTS, 3.8)
PATH_CORE = stamp_mask(PATH_PTS, 2.5)
NEAR_PATH = stamp_mask(PATH_PTS[::4], 9)
NEAR_RIVER = ndimage.binary_dilation(RIVER, iterations=8)

# ---------------------------------------------------------------- paint
BASE = dict(grass="green", forest="mgreen", meadow="green", mud="clay", jungle="mgreen",
            rocky="sand", rock="grey", beach="green")
TEX = dict(grass="mgreen", forest="dgreen", meadow="gold", mud="brown", jungle="dgreen",
           rocky="tan", rock="slate", beach="mgreen")
SHADOW = dict(grass="mgreen", forest="dgreen", meadow="mgreen", mud="brown", jungle="dgreen",
              rocky="tan", rock="slate", beach="mgreen")


def paint_bg():
    cv = Cv(W, H, EDGE)
    a = cv.a

    def put(m, c):
        a[m] = col(c)

    # ----- sea
    edge_d = np.minimum.reduce([XX, YY, W - 1 - XX, H - 1 - YY])
    put(SEA, "navy")
    shallow_w = 12 + (vnoise(XX, YY, 30, 4) - 0.5) * 8
    put(SEA & (DSEA <= shallow_w), "blue")
    band = SEA & (DSEA > shallow_w) & (DSEA <= shallow_w + 4)
    put(band & (bayer(H, W) < (shallow_w + 4 - DSEA) / 4), "blue")
    # sparkle in shallows
    sp = SEA & (DSEA > 3) & (DSEA < shallow_w - 1) & (vnoise(XX, YY, 3, 11) > 0.8) & CK
    put(sp & ~LABEL_ZONE, "cyan")
    # foam
    foam_n = vnoise(XX, YY, 6, 12)
    put(SEA & (DSEA <= 1.0) & (foam_n > 0.25), "white")
    put(SEA & (DSEA > 1.0) & (DSEA <= 2.0) & CK & (foam_n > 0.45), "lgrey")
    # ----- wave dashes in the deep (fade to flat at the screen edge)
    rng = RNG(1234)
    for i in range(5200):
        x, y = rng.ri(0, W - 1), rng.ri(0, H - 1)
        if not SEA[y, x] or DSEA[y, x] < 20 or LABEL_ZONE[y, x]:
            continue
        e = edge_d[y, x]
        pe = min(1.0, max(0.0, (e - 26) / 80.0))
        pi = max(0.25, 1.0 - DSEA[y, x] / 420.0)
        if rng.r() > pe * pi:
            continue
        ln = rng.ri(3, 6)
        for k in range(ln):
            xx = x + k
            if xx < W and SEA[y, xx] and DSEA[y, xx] >= 18:
                cv.p(xx, y, "blue")
        if rng.r() < 0.35 and x + 1 < W and y + 1 < H:
            cv.p(x + ln, y + 1, "blue")
            cv.p(x - 1, y + 1, "blue")

    # ----- land base by biome
    height = fbm(XX, YY, 80, 21)
    rel = height - np.roll(np.roll(height, -3, 0), -3, 1)   # >0 lit (faces top-left)
    tex = fbm(XX, YY, 13, 5)
    tex2 = vnoise(XX, YY, 5, 6)
    for name in BIOMES:
        m = LAND & bmask(name)
        put(m, BASE[name])
        # relief shading (light top-left)
        dark = m & (rel < -0.035)
        put(dark & CK, SHADOW[name])
        put(m & (rel < -0.06), SHADOW[name])
        # texture
        t = m & ~LABEL_ZONE
        if name == "meadow":
            rows = (YY.astype(int) % 2 == 0)
            put(t & (tex > 0.6) & CK, "mgreen")
            put(t & (tex > 0.68) & CK & rows, "yellow")
        elif name == "mud":
            put(t & (tex > 0.58) & CK, "brown")
            put(t & (tex > 0.66), "brown")
            g = fbm(XX, YY, 17, 31)
            put(t & (g > 0.6) & CK, "dgreen")
            put(t & (g > 0.67), "dgreen")
            put(t & (g > 0.67) & (tex2 > 0.7) & CK, "mgreen")
        elif name == "rock":
            put(m & (rel > 0.045) & CK, "lgrey")
            put(m & (rel < -0.03) & CK, "slate")
            put(m & (rel < -0.05), "slate")
            put(m & (rel < -0.08) & CK, "dslate")
            put(t & (tex2 > 0.86), "slate")
        else:
            put(t & (tex > 0.6) & CK, TEX[name])
            put(t & (tex > 0.68), TEX[name])
        if name in ("grass", "meadow", "beach"):
            put(t & (tex2 > 0.9) & ~CK, "green" if name != "grass" else "mgreen")

    # ----- coast: sand ring (wide on the beach), wet sand
    sand_w = 7 + (vnoise(XX, YY, 25, 14) - 0.5) * 6
    beach = bmask("beach")
    sand_w = np.where(beach, 44 + (vnoise(XX, YY, 30, 15) - 0.5) * 16, sand_w)
    rocky = bmask("rocky")
    sand = LAND & (DLAND <= sand_w)
    put(sand, "sand")
    put(sand & rocky, "tan")
    trans = LAND & (DLAND > sand_w) & (DLAND <= sand_w + 3)
    put(trans & CK, "sand")
    put(trans & CK & rocky, "tan")
    put(LAND & (DLAND <= 1.5), "tan")
    put(LAND & (DLAND <= 1.5) & rocky, "skin2")
    # sand ripples
    rip = sand & ~LABEL_ZONE & (vnoise(XX * 0.6, YY * 2.2, 6, 16) > 0.82) & (DLAND > 3)
    put(rip & ~rocky, "tan")

    # ----- river
    put(RBANK & ~RIVER, "mgreen")
    put(RBANK & ~RIVER & CK & sand, "tan")
    put(RIVER, "blue")
    rv = RIVER & (vnoise(XX * 1.0, YY * 1.0, 4, 17) > 0.72) & CK
    put(rv, "cyan")
    put(RIVER & (ndimage.binary_erosion(RIVER, iterations=1) == False) & CK, "navy")

    # ----- path (dirt), stepping stones where it crosses water
    put(PATH_EDGE & LAND, "clay")
    put(PATH_CORE & LAND, "tan")
    speck = PATH_CORE & (vnoise(XX, YY, 2, 19) > 0.78) & CK
    put(speck, "sand")
    wet = (PATH_EDGE & RIVER)
    if wet.any():
        put(wet, "blue")
        put(PATH_CORE & RIVER & (vnoise(XX, YY, 2.5, 23) > 0.42), "grey")
        put(PATH_CORE & RIVER & (vnoise(XX, YY, 2.5, 23) > 0.62), "lgrey")
    put(PATH_EDGE & SEA, None or "blue") if False else None
    return cv


# ---------------------------------------------------------------- scenery decorations
def small(w, h):
    return Cv(w, h)


def deco_tree(r, kind="oak", seed=0):
    rng = RNG(seed * 7919 + 13)
    S = r * 2 + 6
    t = small(S, S + 6)
    cx, cy = S / 2, S / 2
    # shadow (down-right on ground)
    sh = t.ell_mask(cx + 3, cy + r * 0.9 + 2, r * 0.95, r * 0.45)
    t.mask(sh, "ddgreen")
    # trunk
    t.rect(int(cx) - 1, int(cy + r * 0.4), int(cx), int(cy + r * 0.4) + 3, "brown")
    m = t.ell_mask(cx, cy, r, r * 0.92)
    # lumpy
    for k in range(4):
        ang = rng.r() * 6.28
        m |= t.ell_mask(cx + math.cos(ang) * r * 0.55, cy + math.sin(ang) * r * 0.45,
                        r * 0.55, r * 0.5)
    if kind == "dark":
        shade(t, m, "mgreen", "dgreen", "ddgreen", None, cx, cy, r, r)
    else:
        shade(t, m, "green", "mgreen", "dgreen", "ddgreen", cx, cy, r, r)
    return t


def deco_pine(hgt, seed=0):
    w = hgt // 2 + 6
    t = small(w + 6, hgt + 6)
    cx = w // 2
    t.mask(t.ell_mask(cx + 4, hgt + 1, w * 0.45, 2.5), "ddgreen")
    t.rect(cx - 1, hgt - 3, cx, hgt, "brown")
    tiers = 3
    for i in range(tiers):
        top = int(i * hgt * 0.26)
        bot = int(top + hgt * 0.5)
        half = (w // 2) * (0.55 + 0.45 * i / (tiers - 1))
        pts = [(cx + 0.5, top), (cx + 0.5 + half, bot), (cx + 0.5 - half, bot)]
        m = t.poly_mask(pts)
        t.mask(m, "dgreen")
        yy, xx = t.grid()
        t.mask(m & (xx + 0.5 < cx + 0.5) & checker(t.h, t.w), "mgreen")
        t.mask(m & (xx + 0.5 < cx - half * 0.3), "mgreen")
        t.mask(m & (xx > cx + half * 0.35), "ddgreen")
    return t


def deco_bush(r, seed=0):
    t = small(r * 2 + 4, r * 2 + 4)
    c = r + 1.5
    t.mask(t.ell_mask(c + 2, c + 2, r, r * 0.6), "ddgreen")
    m = t.ell_mask(c, c, r, r * 0.8)
    shade(t, m, "green", "mgreen", "dgreen", None, c, c, r, r)
    if seed % 3 == 0:
        t.p(int(c) - 1, int(c) - 1, "red"); t.p(int(c) + 2, int(c), "red")
    return t


def deco_rock(w, h, dark=False):
    t = small(w + 3, h + 3)
    t.mask(t.ell_mask(w / 2 + 2, h / 2 + 2, w / 2, h / 2), "dslate" if not dark else "ink2")
    m = t.ell_mask(w / 2, h / 2, w / 2, h / 2)
    shade(t, m, "lgrey", "grey", "slate", "dslate", w / 2, h / 2, w / 2, h / 2)
    return t


def deco_palm(seed=0):
    t = small(30, 34)
    # trunk curving
    pts = [(14, 32), (14, 27), (15, 22), (16, 17), (17, 12)]
    for i, (x, y) in enumerate(pts[:-1]):
        x2, y2 = pts[i + 1]
        for yy in range(y2, y + 1):
            xx = int(round(x + (x2 - x) * (y - yy) / max(1, y - y2)))
            t.p(xx, yy, "tan"); t.p(xx + 1, yy, "clay")
            if yy % 3 == 0:
                t.p(xx + 1, yy, "brown")
    t.mask(t.ell_mask(20, 32, 6, 1.6), "tan")
    cx, cy = 17, 11
    fr = [(-12, 2), (-9, -5), (-2, -9), (6, -8), (12, -2), (11, 5), (-7, 7)]
    for dx, dy in fr:
        n = 12
        for k in range(1, n + 1):
            f = k / n
            x = cx + dx * f
            y = cy + dy * f + (f * f) * 4
            c = "green" if dy < 0 or dx < 0 else "mgreen"
            t.p(int(round(x)), int(round(y)), c)
            if k > 3:
                t.p(int(round(x)), int(round(y)) + 1, "mgreen" if c == "green" else "dgreen")
    t.p(cx, cy, "brown"); t.p(cx + 1, cy + 1, "brown")
    return t


def deco_crater(r):
    t = small(r * 2 + 4, r + 4)
    cx, cy = r + 2, r / 2 + 2
    t.mask(t.ell_mask(cx, cy, r + 1.5, r / 2 + 1.2), "skin2")
    t.mask(t.ell_mask(cx, cy, r, r / 2), "brown")
    m = t.ell_mask(cx + 0.5, cy + 0.5, r * 0.65, r * 0.32)
    t.mask(m, "dbrown")
    t.mask(t.ell_mask(cx - 1, cy - 0.5, r * 0.75, r * 0.38) & ~m & checker(t.h, t.w), "dbrown")
    return t


def deco_flower(c):
    t = small(3, 3)
    t.p(1, 0, c); t.p(0, 1, c); t.p(2, 1, c); t.p(1, 2, c); t.p(1, 1, "yellow")
    return t


def deco_stone_block(w, h):
    t = small(w + 2, h + 2)
    t.rect(2, 2, w + 1, h + 1, "dslate")
    t.rect(0, 0, w - 1, h - 1, "grey")
    t.rect(0, 0, w - 1, 0, "lgrey"); t.rect(0, 0, 0, h - 1, "lgrey")
    t.rect(w - 1, 1, w - 1, h - 1, "slate"); t.rect(1, h - 1, w - 1, h - 1, "slate")
    t.p(w // 2, 1, "mgreen"); t.p(w // 2 + 1, 1, "mgreen")
    return t


def deco_boat():
    t = small(22, 10)
    t.mask(t.ell_mask(12, 7, 10, 2.5), "navy")
    hull = t.poly_mask([(1, 3), (19, 3), (16, 7), (4, 7)])
    t.mask(hull, "brown")
    t.rect(2, 3, 18, 3, "tan")
    t.rect(3, 4, 17, 4, "clay")
    t.rect(8, 4, 9, 6, "tan"); t.rect(13, 4, 14, 6, "tan")
    t.line(10, 3, 17, 0, "lgrey")
    return t


def deco_islet(seed):
    t = small(44, 40)
    t.mask(t.ell_mask(22, 32, 18, 6), "blue")
    t.mask(t.ell_mask(22, 31, 14, 4.5), "white")
    t.mask(t.ell_mask(22, 30.5, 13, 4), "sand")
    t.mask(t.ell_mask(23, 31.5, 11, 2.5) & checker(40, 44), "tan")
    if seed % 2 == 0:
        t.over(deco_palm(seed), 8, 0)
    else:
        t.over(deco_rock(12, 8), 16, 24)
        t.over(deco_rock(7, 5), 26, 27)
    return t


def ok_spot(x, y, w, h, need_land=True, biome=None, clear_path=True):
    x0, y0, x1, y1 = x, y, x + w, y + h
    if x0 < 110 or y0 < 110 or x1 > W - 110 or y1 > H - 110:
        return False
    sub = (slice(max(0, y0), min(H, y1)), slice(max(0, x0), min(W, x1)))
    if need_land and not LAND[sub].all():
        return False
    if CLEAR[sub].any():
        return False
    if clear_path and (NEAR_PATH[sub].any() or NEAR_RIVER[sub].any()):
        return False
    if biome is not None:
        cy, cx = (y0 + y1) // 2, (x0 + x1) // 2
        if BIOME[cy, cx] not in [BIOMES.index(b) for b in biome]:
            return False
    return True


def decorate(cv):
    items = []  # (sort_y, x, y, sprite)
    rng = RNG(777)

    def try_place(n, make, biome, w, h, tries=4000, need_land=True, footprint=None, spacing=None):
        placed = []
        t = 0
        while len(placed) < n and t < tries:
            t += 1
            x, y = rng.ri(110, W - 110), rng.ri(110, H - 110)
            fw, fh = footprint or (w, h)
            if not ok_spot(x, y + h - fh, fw, fh, need_land, biome):
                continue
            if spacing and any(abs(x - px) < spacing and abs(y - py) < spacing for px, py in placed):
                continue
            # the top part of tall things may overlap calm zones? no
            if CLEAR[max(0, y):y + h, max(0, x):x + w].any():
                continue
            spr = make(len(placed))
            placed.append((x, y))
            items.append((y + spr.h, x, y, spr))
        return placed

    # forests: dense trees
    try_place(95, lambda i: deco_pine(18 + (i % 4) * 3, i), ["forest"], 16, 28, 9000, spacing=8)
    try_place(70, lambda i: deco_tree(5 + i % 3, "oak" if i % 3 else "dark", i), ["forest"], 16, 18, 9000, spacing=9)
    try_place(40, lambda i: deco_tree(5 + i % 3, "dark", i + 50), ["jungle"], 16, 18, 6000, spacing=10)
    try_place(18, lambda i: deco_palm(i), ["jungle", "beach"], 30, 34, 6000, footprint=(10, 8), spacing=18)
    try_place(26, lambda i: deco_tree(4 + i % 3, "oak", i + 100), ["grass"], 14, 16, 6000, spacing=22)
    try_place(40, lambda i: deco_bush(3 + i % 2, i), ["grass", "meadow", "jungle", "forest"], 10, 10, 6000, spacing=14)
    try_place(10, lambda i: deco_tree(5, "oak", i + 200), ["meadow"], 14, 16, 6000, spacing=40)
    try_place(14, lambda i: deco_crater(5 + i % 4), ["mud"], 18, 10, 6000, spacing=18)
    try_place(14, lambda i: deco_stone_block(5 + i % 3, 4), ["jungle"], 8, 6, 6000, spacing=14)
    try_place(26, lambda i: deco_rock(6 + i % 5, 4 + i % 3), ["rock", "rocky"], 12, 8, 8000, spacing=10)
    try_place(10, lambda i: deco_rock(10 + i % 4, 7), ["rock"], 14, 10, 8000, spacing=16)
    fl = ["red", "yellow", "white", "pink", "gold"]
    try_place(110, lambda i: deco_flower(fl[i % 5]), ["meadow", "grass"], 3, 3, 9000, spacing=5)
    # sea scenery
    for (x, y, s) in [(540, 760, 0), (1395, 690, 1), (585, 345, 3), (1440, 300, 2)]:
        items.append((y + 40, x, y, deco_islet(s)))
    items.append((640, 632, 628, deco_boat()))
    items.sort(key=lambda t: t[0])
    for _, x, y, spr in items:
        cv.over(spr, x, y)


def build_bg():
    cv = paint_bg()
    decorate(cv)
    # outer flat band: guarantee the last pixels are exactly the edge colour
    e = 24
    cv.a[:e, :] = col(EDGE); cv.a[-e:, :] = col(EDGE)
    cv.a[:, :e] = col(EDGE); cv.a[:, -e:] = col(EDGE)
    return cv


if __name__ == "__main__":
    bg = build_bg()
    bg.save("map-bg.png")
    print("bg ok")
