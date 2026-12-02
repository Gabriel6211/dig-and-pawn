#!/usr/bin/env python3
"""Dig & Pawn - location select map generator.

Everything is drawn at 1x with the Endesga 32 palette only.
Run:  python3 gen.py  -> writes ./out/*
"""
import json, math, os, sys, zipfile
import numpy as np
from PIL import Image
from scipy import ndimage

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "out")
os.makedirs(OUT, exist_ok=True)

# ---------------------------------------------------------------- palette
PAL = dict(
    rust="be4a2f", ochre="d77643", sand="ead4aa", tan="e4a672", clay="b86f50",
    brown="733e39", dbrown="3e2731", crimson="a22633", red="e43b44",
    orange="f77622", gold="feae34", yellow="fee761", green="63c74d",
    mgreen="3e8948", dgreen="265c42", ddgreen="193c3e", navy="124e89",
    blue="0099db", cyan="2ce8f5", white="ffffff", lgrey="c0cbdc",
    grey="8b9bb4", slate="5a6988", dslate="3a4466", ink2="262b44",
    ink="181425", hot="ff0044", plum="68386c", mauve="b55088",
    pink="f6757a", skin="e8b796", skin2="c28569")
RGB = {k: tuple(int(v[i:i + 2], 16) for i in (0, 2, 4)) for k, v in PAL.items()}
ALLOWED = set(RGB.values())


def col(c):
    return RGB[c] + (255,)


# ---------------------------------------------------------------- canvas
class Cv:
    """RGBA canvas with integer pixel drawing helpers."""

    def __init__(self, w, h, fill=None):
        self.w, self.h = w, h
        self.a = np.zeros((h, w, 4), np.uint8)
        if fill:
            self.a[:, :] = col(fill)

    def p(self, x, y, c):
        if 0 <= x < self.w and 0 <= y < self.h:
            self.a[y, x] = col(c) if c else (0, 0, 0, 0)

    def is_on(self, x, y):
        return 0 <= x < self.w and 0 <= y < self.h and self.a[y, x, 3] > 0

    def rect(self, x0, y0, x1, y1, c):
        x0, x1 = max(0, min(x0, x1)), min(self.w - 1, max(x0, x1))
        y0, y1 = max(0, min(y0, y1)), min(self.h - 1, max(y0, y1))
        if x0 <= x1 and y0 <= y1:
            self.a[y0:y1 + 1, x0:x1 + 1] = col(c)

    def line(self, x0, y0, x1, y1, c):
        dx, dy = abs(x1 - x0), -abs(y1 - y0)
        sx, sy = (1 if x0 < x1 else -1), (1 if y0 < y1 else -1)
        err = dx + dy
        while True:
            self.p(x0, y0, c)
            if x0 == x1 and y0 == y1:
                break
            e2 = 2 * err
            if e2 >= dy:
                err += dy; x0 += sx
            if e2 <= dx:
                err += dx; y0 += sy

    def mask(self, m, c):
        self.a[m] = col(c) if c else (0, 0, 0, 0)

    def grid(self):
        return np.mgrid[0:self.h, 0:self.w]

    def poly_mask(self, pts):
        yy, xx = self.grid()
        px, py = xx + 0.5, yy + 0.5
        inside = np.zeros((self.h, self.w), bool)
        n = len(pts)
        for i in range(n):
            x1, y1 = pts[i]; x2, y2 = pts[(i + 1) % n]
            if y1 == y2:
                continue
            cond = ((y1 > py) != (y2 > py))
            xint = x1 + (py - y1) * (x2 - x1) / (y2 - y1)
            inside ^= cond & (px < xint)
        return inside

    def poly(self, pts, c):
        m = self.poly_mask(pts)
        self.a[m] = col(c)
        return m

    def ell_mask(self, cx, cy, rx, ry):
        yy, xx = self.grid()
        return ((xx + 0.5 - cx) / rx) ** 2 + ((yy + 0.5 - cy) / ry) ** 2 <= 1.0

    def ell(self, cx, cy, rx, ry, c):
        m = self.ell_mask(cx, cy, rx, ry)
        self.a[m] = col(c)
        return m

    def alpha(self):
        return self.a[:, :, 3] > 0

    def over(self, other, ox=0, oy=0):
        """Paste other (Cv) onto self at offset, opaque pixels only."""
        h, w = other.h, other.w
        x0, y0 = max(0, ox), max(0, oy)
        x1, y1 = min(self.w, ox + w), min(self.h, oy + h)
        if x0 >= x1 or y0 >= y1:
            return
        src = other.a[y0 - oy:y1 - oy, x0 - ox:x1 - ox]
        m = src[:, :, 3] > 0
        dst = self.a[y0:y1, x0:x1]
        dst[m] = src[m]

    def save(self, name):
        Image.fromarray(self.a, "RGBA").save(os.path.join(OUT, name))


def checker(h, w, phase=0):
    yy, xx = np.mgrid[0:h, 0:w]
    return ((xx + yy + phase) % 2) == 0


BAYER4 = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]) / 16.0


def bayer(h, w, ox=0, oy=0):
    yy, xx = np.mgrid[0:h, 0:w]
    return BAYER4[(yy + oy) % 4, (xx + ox) % 4]


def shade(cv, m, hi, base, lo, lo2=None, cx=None, cy=None, rx=None, ry=None, rim=True):
    """Light from top-left: highlight up-left, shadow down-right, dithered band."""
    ys, xs = np.nonzero(m)
    if len(xs) == 0:
        return
    if cx is None:
        cx, cy = (xs.min() + xs.max() + 1) / 2, (ys.min() + ys.max() + 1) / 2
        rx, ry = max(1, (xs.max() - xs.min() + 1) / 2), max(1, (ys.max() - ys.min() + 1) / 2)
    yy, xx = cv.grid()
    v = ((xx + 0.5 - cx) / rx + (yy + 0.5 - cy) / ry) / 2.0
    ck = checker(cv.h, cv.w)
    cv.mask(m, base)
    cv.mask(m & (v > 0.18) & ck, lo)
    cv.mask(m & (v > 0.38), lo)
    if lo2:
        cv.mask(m & (v > 0.62) & ck, lo2)
        cv.mask(m & (v > 0.78), lo2)
    cv.mask(m & (v < -0.32) & ck, hi)
    cv.mask(m & (v < -0.5), hi)
    if rim:
        up = np.zeros_like(m); up[1:] = m[:-1]
        lf = np.zeros_like(m); lf[:, 1:] = m[:, :-1]
        cv.mask(m & ~up & (v < 0.1), hi)
        cv.mask(m & ~lf & (v < 0.0) & ~ck, hi)


def outline(obj, c="ink"):
    """Return new Cv: obj plus a 1px 4-neighbour outline around it."""
    m = obj.alpha()
    d = ndimage.binary_dilation(m, structure=np.array([[0, 1, 0], [1, 1, 1], [0, 1, 0]]))
    res = Cv(obj.w, obj.h)
    res.a[:] = obj.a
    res.mask(d & ~m, c)
    return res


def compose(*layers):
    w, h = layers[0].w, layers[0].h
    r = Cv(w, h)
    for L in layers:
        r.over(L)
    return r


# ---------------------------------------------------------------- noise
def vnoise(X, Y, scale, seed):
    xs, ys = X / scale, Y / scale
    x0, y0 = np.floor(xs), np.floor(ys)
    fx, fy = xs - x0, ys - y0

    def h(ix, iy):
        v = np.sin(ix * 127.1 + iy * 311.7 + seed * 74.7) * 43758.5453
        return v - np.floor(v)

    u, v = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    a, b = h(x0, y0), h(x0 + 1, y0)
    c, d = h(x0, y0 + 1), h(x0 + 1, y0 + 1)
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v


def fbm(X, Y, scale, seed, oct=3):
    t, amp, tot = 0, 1.0, 0
    for i in range(oct):
        t = t + amp * vnoise(X, Y, scale / (2 ** i), seed + i * 13)
        tot += amp; amp *= 0.5
    return t / tot


class RNG:
    def __init__(self, s):
        self.s = s & 0xffffffff or 1

    def r(self):
        self.s ^= (self.s << 13) & 0xffffffff
        self.s ^= self.s >> 17
        self.s ^= (self.s << 5) & 0xffffffff
        return self.s / 0xffffffff

    def ri(self, a, b):
        return a + int(self.r() * (b - a + 1))


# ================================================================ LAYOUT
W, H = 1920, 1080
PLAY = (650, 320, 1270, 760)
EDGE = "navy"

# id, display name, centre, sprite size, future?
PLACES = [
    ("beach", "Beach", (742, 668), (112, 92), False),
    ("battlefield", "Old Battlefield", (930, 560), (116, 88), False),
    ("ruins", "Ancient Ruins", (1130, 430), (112, 100), False),
]
LABEL_W, LABEL_H = 120, 40


def place_geom(p):
    pid, name, (cx, cy), (w, h), fut = p
    x, y = cx - w // 2, cy - h // 2
    return dict(id=pid, name=name, future=fut, centre=[cx, cy],
                landmark=dict(x=x, y=y, w=w, h=h),
                pin_tip=[cx, y + 8],
                label_centre=[cx, y + h + LABEL_H // 2],
                label_rect=[cx - LABEL_W // 2, y + h, LABEL_W, LABEL_H])


GEOM = [place_geom(p) for p in PLACES]
G = {g["id"]: g for g in GEOM}

# path control points (world). Each segment starts/ends at landmark sides.
PATH_SEGS = [
    ("beach", "battlefield", [(782, 668), (806, 650), (832, 616), (858, 588), (876, 572)]),
    ("battlefield", "ruins", [(986, 552), (1010, 528), (1032, 500), (1054, 472), (1078, 452)]),
]
# a little start spur from the pier into the island
START_SPUR = [(730, 676), (760, 684), (782, 676)]


def catmull(pts, step=0.35):
    pts = [pts[0]] + list(pts) + [pts[-1]]
    out = []
    for i in range(1, len(pts) - 2):
        p0, p1, p2, p3 = map(np.array, pts[i - 1:i + 3])
        L = np.linalg.norm(p2 - p1)
        n = max(2, int(L / step))
        for k in range(n):
            t = k / n
            t2, t3 = t * t, t * t * t
            q = 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2
                       + (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
            out.append(q)
    out.append(np.array(pts[-2], float))
    return out


def check_layout():
    px0, py0, px1, py1 = PLAY
    for g in GEOM:
        L = g["landmark"]; lr = g["label_rect"]; cx, cy = g["centre"]
        assert px0 + 50 <= cx <= px1 - 50 and py0 + 50 <= cy <= py1 - 50, g["id"]
        assert L["x"] >= px0 and L["x"] + L["w"] <= px1, g["id"]
        assert L["y"] >= py0 and lr[1] + lr[3] <= py1, (g["id"], lr)
        assert lr[0] >= px0 and lr[0] + lr[2] <= px1, g["id"]
        assert 96 <= L["w"] <= 128 and 80 <= L["h"] <= 110, g["id"]
    for i, a in enumerate(GEOM):
        for b in GEOM[i + 1:]:
            d = math.dist(a["centre"], b["centre"])
            assert d >= 130, (a["id"], b["id"], d)

            def blk(g):
                L = g["landmark"]
                x0 = min(L["x"], g["label_rect"][0]); x1 = max(L["x"] + L["w"], g["label_rect"][0] + LABEL_W)
                return x0, L["y"], x1, L["y"] + L["h"] + LABEL_H
            A, B = blk(a), blk(b)
            # landmark boxes may not overlap each other; labels may not overlap landmarks
            la, lb = a["landmark"], b["landmark"]
            assert not (la["x"] < lb["x"] + lb["w"] and lb["x"] < la["x"] + la["w"] and
                        la["y"] < lb["y"] + lb["h"] and lb["y"] < la["y"] + la["h"]), (a["id"], b["id"])
            for g1, g2 in ((a, b), (b, a)):
                r = g1["label_rect"]; L = g2["landmark"]
                assert not (r[0] < L["x"] + L["w"] and L["x"] < r[0] + r[2] and
                            r[1] < L["y"] + L["h"] and L["y"] < r[1] + r[3]), ("label", g1["id"], g2["id"])


check_layout()
