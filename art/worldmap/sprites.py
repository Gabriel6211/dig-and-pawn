"""Landmark sprites, locked variants and pins. 1x pixel art, Endesga 32."""
import math
import numpy as np
from core import *


def new(w, h):
    return Cv(w, h), Cv(w, h)   # object layer (gets outline), ground layer (no outline)


def finish(o, s):
    return compose(s, outline(o))


def bricks(cv, x0, y0, x1, y1, line="slate", every=4, off=0):
    for y in range(y0 + every - 1, y1 + 1, every):
        for x in range(x0, x1 + 1):
            if cv.is_on(x, y):
                cv.p(x, y, line)
        row = (y - y0) // every
        for x in range(x0 + ((row + off) % 2) * 4 + 2, x1, 8):
            for yy in range(y - every + 1, y):
                if cv.is_on(x, yy):
                    cv.p(x, yy, line)


# ================================================================ BEACH
def beach():
    o, s = new(112, 92)
    # --- pier (into the sea, to the left)
    s.rect(3, 61, 36, 63, "navy")                       # shadow on water
    s.mask(checker(92, 112) & s.ell_mask(20, 64, 18, 1.6), "navy")
    o.rect(1, 52, 47, 58, "tan")
    o.rect(1, 52, 47, 52, "sand")
    for x in range(5, 47, 5):
        o.rect(x, 53, x, 58, "clay")
    o.rect(1, 59, 47, 60, "brown")
    for x in (3, 13, 23, 33):
        o.rect(x, 61, x + 1, 67, "brown"); o.p(x + 1, 61, "dbrown")
        s.rect(x - 1, 68, x + 2, 68, "white"); s.p(x - 2, 68, "lgrey"); s.p(x + 3, 68, "lgrey")
    o.rect(2, 48, 4, 51, "brown"); o.rect(2, 48, 3, 48, "clay")     # bollard
    o.rect(42, 48, 44, 51, "brown"); o.rect(42, 48, 43, 48, "clay")
    # --- lifeguard hut
    s.mask(s.ell_mask(84, 73, 21, 3.5), "tan")
    for lx in (61, 87):
        o.rect(lx, 42, lx + 1, 71, "clay"); o.rect(lx + 1, 42, lx + 1, 71, "brown")
    o.line(63, 46, 86, 67, "clay"); o.line(63, 67, 86, 46, "clay")
    o.rect(55, 40, 94, 43, "clay"); o.rect(55, 40, 94, 40, "tan"); o.rect(55, 43, 94, 43, "brown")
    # cabin
    o.rect(59, 21, 90, 39, "red")
    o.rect(59, 21, 59, 39, "pink")
    o.mask(o.poly_mask([(84, 21), (91, 21), (91, 40), (84, 40)]) & checker(92, 112), "crimson")
    o.rect(88, 21, 90, 39, "crimson")
    o.rect(59, 34, 90, 35, "white"); o.rect(86, 34, 90, 35, "lgrey")
    o.rect(65, 24, 80, 30, "lgrey"); o.rect(66, 25, 79, 29, "dslate")
    o.rect(66, 25, 72, 25, "slate"); o.p(67, 26, "cyan"); o.p(68, 26, "white")
    o.rect(72, 25, 72, 29, "lgrey")
    o.rect(83, 24, 86, 33, "crimson"); o.p(84, 29, "gold")              # door + knob
    # roof
    roof = o.poly([(54, 22), (59, 13), (90, 13), (96, 22)], "white")
    yy, xx = o.grid()
    o.mask(roof & (xx > 84) & checker(92, 112), "lgrey"); o.mask(roof & (xx > 90), "lgrey")
    o.rect(54, 21, 96, 22, "red"); o.rect(88, 21, 96, 22, "crimson")
    o.rect(60, 13, 89, 13, "white")
    # flag
    o.rect(75, 1, 75, 12, "lgrey")
    o.rect(76, 1, 83, 3, "red"); o.rect(76, 4, 83, 5, "yellow"); o.p(83, 5, None); o.p(83, 1, None)
    # lifebuoy on the leg
    ring = o.ell_mask(64, 50, 3.5, 3.5) & ~o.ell_mask(64, 50, 1.6, 1.6)
    o.mask(ring, "white")
    o.mask(ring & (((xx - 63) > 0) == ((yy - 49) > 0)), "red")
    # ramp
    ramp = o.poly([(54, 42), (59, 42), (50, 74), (44, 74)], "tan")
    for y in range(45, 74, 4):
        for x in range(40, 62):
            if ramp[y, x]:
                o.p(x, y, "clay")
    o.mask(ramp & (xx >= 0) & np.roll(~ramp, -1, 1), "clay")
    # --- umbrellas
    def umbrella(cx, cy, c1, c1d, c2, c2d, r=11):
        s.mask(s.ell_mask(cx + 5, cy + 10, r - 1, 2.6), "tan")
        o.rect(cx, cy, cx, cy + 9, "brown")
        m = o.ell_mask(cx + 0.5, cy + 0.5, r, 7.5) & (yy <= cy)
        # scalloped edge
        for x in range(cx - r, cx + r + 1):
            if (x - cx) % 4 == 2:
                o.p(x, cy + 1, None)
            elif m[cy, x] if 0 <= x < o.w else False:
                o.p(x, cy + 1, c1)
        ang = np.arctan2(yy + 0.5 - cy, xx + 0.5 - cx - 0.5)
        sec = ((ang + math.pi) / (math.pi / 5)).astype(int) % 2 == 0
        o.mask(m & sec, c1); o.mask(m & ~sec, c2)
        o.mask(m & sec & (xx > cx + 3), c1d); o.mask(m & ~sec & (xx > cx + 3) & checker(92, 112), c2d)
        o.mask(m & ~sec & (xx > cx + 6), c2d)
        lo = (yy == cy + 1) & (xx >= cx - r) & (xx <= cx + r)
        o.mask(lo & o.alpha() & (xx % 4 != (cx + 2) % 4), c1d)
        o.p(cx, cy - 8, c1d); o.p(cx, cy - 9, "brown")
    umbrella(98, 63, "navy", "navy", "white", "lgrey")
    o.mask(o.ell_mask(98.5, 63.5, 11, 7.5) & (yy <= 63) & (o.a[:, :, 0] == RGB["navy"][0]) &
           (xx < 102), "blue")
    umbrella(73, 79, "orange", "rust", "white", "lgrey")
    o.mask(o.ell_mask(73.5, 79.5, 11, 7.5) & (yy <= 79) & (o.a[:, :, 0] == RGB["orange"][0]) &
           (xx < 76), "gold")
    # towel + bucket + sandcastle (flat or tiny)
    s.rect(86, 80, 99, 85, "pink"); s.rect(86, 82, 99, 82, "white"); s.rect(86, 84, 99, 84, "white")
    s.rect(100, 80, 100, 85, "mauve")
    o.rect(31, 82, 41, 86, "tan"); o.rect(31, 82, 41, 82, "sand"); o.rect(39, 83, 41, 86, "clay")
    o.rect(33, 78, 39, 81, "tan"); o.rect(33, 78, 39, 78, "sand"); o.rect(38, 79, 39, 81, "clay")
    for x in (31, 35, 39):
        o.rect(x, 80, x + 1, 81, "tan") if x != 35 else None
    o.rect(35, 72, 35, 77, "brown"); o.rect(36, 72, 38, 74, "red")
    o.rect(32, 85, 33, 86, "brown")  # castle gate
    o.rect(22, 84, 25, 87, "blue"); o.rect(22, 84, 25, 84, "cyan"); o.rect(25, 85, 25, 87, "navy")
    o.line(23, 83, 24, 81, "lgrey")
    return finish(o, s)


# ================================================================ BATTLEFIELD
def battlefield():
    o, s = new(116, 88)
    yy, xx = o.grid()
    ck = checker(88, 116)
    # ground marks
    for (cx, cy, r) in ((101, 80, 8), (9, 63, 5), (60, 82, 5)):
        s.mask(s.ell_mask(cx, cy, r + 1.5, r / 2 + 1.2), "skin2")
        s.mask(s.ell_mask(cx, cy, r, r / 2), "brown")
        s.mask(s.ell_mask(cx + 0.5, cy + 0.5, r * 0.6, r * 0.3), "dbrown")
    # trench (zig-zag), drawn flat
    tr = [(1, 79), (14, 72), (27, 80), (40, 73), (51, 81)]
    for i in range(len(tr) - 1):
        (x1, y1), (x2, y2) = tr[i], tr[i + 1]
        for k in range(0, 40):
            t = k / 39
            x, y = round(x1 + (x2 - x1) * t), round(y1 + (y2 - y1) * t)
            s.rect(x - 1, y - 2, x + 1, y + 1, "dbrown")
            s.p(x, y + 2, "brown"); s.p(x, y - 3, "skin2")
            if k % 8 == 0:
                s.p(x, y - 1, "clay"); s.p(x, y, "clay")
    for i in range(len(tr) - 1):
        (x1, y1), (x2, y2) = tr[i], tr[i + 1]
        for k in range(0, 4):
            t = (k + 0.5) / 4
            x, y = round(x1 + (x2 - x1) * t), round(y1 + (y2 - y1) * t) - 5
            o.rect(x - 2, y, x + 1, y + 1, "tan"); o.rect(x - 2, y + 1, x + 1, y + 1, "skin2")
    # bunker (concrete pillbox)
    s.mask(s.ell_mask(32, 49, 24, 3.2), "brown")
    dome = o.ell_mask(26, 42, 21, 22) & (yy <= 42)
    shade(o, dome, "lgrey", "grey", "slate", "dslate", 26, 30, 21, 14)
    front = (xx >= 5) & (xx <= 47) & (yy >= 40) & (yy <= 46)
    o.mask(front, "grey"); o.mask(front & (xx > 38), "slate"); o.mask(front & (yy == 46), "slate")
    o.mask(front & (xx < 9) & (yy < 45), "lgrey")
    o.rect(13, 33, 38, 36, "ink2"); o.rect(13, 32, 38, 32, "dslate"); o.rect(13, 37, 38, 37, "lgrey")
    o.line(31, 22, 34, 27, "slate"); o.line(34, 27, 32, 30, "slate")
    o.line(12, 39, 15, 44, "slate")
    o.mask(dome & (yy < 26) & (xx < 26) & ck, "mgreen")
    o.mask(dome & (yy < 23) & (xx < 22), "dgreen")
    o.p(18, 21, "mgreen"); o.p(16, 23, "green"); o.p(20, 22, "green")
    for x in range(5, 47, 5):  # sandbags
        o.rect(x, 47, x + 4, 49, "tan"); o.rect(x, 49, x + 4, 49, "skin2"); o.p(x + 4, 48, "skin2")
    # tattered flag
    o.rect(41, 6, 41, 30, "brown")
    o.rect(42, 7, 51, 12, "red"); o.rect(42, 11, 51, 12, "crimson")
    o.p(51, 7, None); o.p(50, 12, None); o.p(51, 11, None); o.p(47, 9, None); o.p(48, 10, None)
    o.rect(44, 8, 46, 8, "pink")
    # wrecked tank
    s.mask(s.ell_mask(80, 70, 33, 4), "brown")
    s.mask(s.ell_mask(80, 70, 33, 4) & ck, "dbrown")
    hull = o.poly_mask([(51, 56), (58, 45), (101, 43), (110, 55), (106, 58)])
    shade(o, hull, "green", "mgreen", "dgreen", "ddgreen", 80, 48, 30, 8)
    o.mask(hull & (yy <= 46), "green")
    trk = (xx >= 52) & (xx <= 107) & (yy >= 57) & (yy <= 68)
    trk &= ~((xx < 55) & (yy > 65)) & ~((xx > 104) & (yy > 65))
    o.mask(trk, "ink2"); o.mask(trk & (yy == 57), "slate")
    for x in range(53, 107, 3):
        o.p(x, 68, "dslate"); o.p(x, 57, "dslate")
    for wx in range(58, 104, 8):
        w = o.ell_mask(wx + 0.5, 63, 3.2, 3.2)
        shade(o, w, "grey", "slate", "dslate", None, wx + 0.5, 63, 3.2, 3.2, rim=False)
        o.p(wx, 62, "lgrey")
    # rust + scorch hole
    o.mask(o.ell_mask(91, 51, 3.5, 3), "ink2"); o.p(89, 49, "ochre"); o.p(94, 50, "rust")
    o.p(93, 53, "rust"); o.p(88, 53, "ochre")
    for (x, y) in ((63, 50), (64, 51), (75, 47), (100, 52), (101, 53), (70, 54)):
        o.p(x, y, "rust")
    # turret + broken barrel
    tur = o.ell_mask(77, 42, 14, 7) & (yy <= 44)
    shade(o, tur, "green", "mgreen", "dgreen", "ddgreen", 77, 40, 13, 6)
    o.rect(66, 44, 88, 44, "dgreen")
    o.rect(71, 34, 75, 35, "dgreen"); o.rect(71, 33, 75, 33, "mgreen")   # open hatch lid
    o.rect(73, 36, 76, 37, "ink2")
    for k in range(0, 22):
        x = 63 - k; y = 40 + k // 5
        o.p(x, y, "mgreen"); o.p(x, y + 1, "dgreen")
    o.p(41, 45, "dgreen"); o.p(42, 45, "mgreen"); o.p(41, 44, None)
    o.rect(40, 44, 41, 45, "slate")
    # mud on the tracks (sinking)
    o.mask(o.ell_mask(66, 69, 9, 2.5) & (yy >= 66), "clay")
    o.mask(o.ell_mask(96, 69, 8, 2.5) & (yy >= 67), "clay")
    # barbed wire
    for px in (106, 113):
        o.rect(px, 70, px, 81, "brown"); o.p(px - 1, 70, "brown"); o.p(px + 1, 72, "brown")
    for k in range(7):
        o.p(106 + k, 73 + (k % 2), "slate"); o.p(106 + k, 77 + ((k + 1) % 2), "grey")
    return finish(o, s)


# ================================================================ RUINS
def ruins(glow=0):
    """glow: 0..3 animation phase for the door."""
    o, s = new(112, 100)
    yy, xx = o.grid()
    ck = checker(100, 112)
    # plaza
    pl = s.ell_mask(56, 89, 54, 10)
    s.mask(pl, "grey")
    s.mask(pl & ((yy % 4 == 0) | (((xx + (yy // 4) * 3) % 7) == 0)), "slate")
    s.mask(pl & (s.ell_mask(20, 92, 14, 5) | s.ell_mask(96, 90, 12, 5)) & ck, "mgreen")
    s.mask(s.ell_mask(64, 86, 44, 4) & pl & ck, "slate")

    def tier(x0, x1, ytop, ytopf, yfront_end):
        o.rect(x0, ytop, x1, ytopf, "lgrey")
        o.rect(x0, ytopf + 1, x1, yfront_end, "grey")
        bricks(o, x0, ytopf + 1, x1, yfront_end, "slate", 4, x0 // 8)
        o.mask((xx >= x1 - 6) & (xx <= x1) & (yy > ytopf) & (yy <= yfront_end) & ck, "slate")
        o.rect(x1 - 2, ytopf + 1, x1, yfront_end, "slate")
        o.rect(x0, yfront_end, x1, yfront_end, "dslate")
        o.rect(x0, ytop, x0, yfront_end - 1, "lgrey")
    tier(14, 97, 68, 71, 86)
    tier(22, 89, 54, 57, 67)
    tier(30, 81, 40, 43, 53)
    # shrine
    o.rect(38, 22, 73, 39, "grey")
    bricks(o, 38, 22, 73, 39, "slate", 4, 1)
    o.mask((xx >= 67) & (xx <= 73) & (yy >= 22) & (yy <= 39) & ck, "slate")
    o.rect(71, 22, 73, 39, "slate"); o.rect(38, 22, 38, 39, "lgrey")
    o.rect(34, 16, 77, 21, "grey"); o.rect(34, 16, 77, 17, "lgrey"); o.rect(34, 21, 77, 21, "slate")
    o.rect(74, 18, 77, 21, "slate")
    o.rect(48, 11, 63, 15, "grey"); o.rect(48, 11, 63, 11, "lgrey"); o.rect(61, 12, 63, 15, "slate")
    o.rect(53, 7, 58, 10, "grey"); o.rect(53, 7, 58, 7, "lgrey"); o.rect(58, 8, 58, 10, "slate")
    # stairs
    for y in range(40, 87):
        c = "lgrey" if (y % 3 == 0) else ("grey" if y % 3 == 1 else "slate")
        o.rect(48, y, 63, y, c)
    o.rect(47, 40, 47, 86, "dslate"); o.rect(64, 40, 64, 86, "dslate")
    # broken corner of tier 2 + rubble
    o.mask(o.poly_mask([(83, 53), (90, 53), (90, 62), (86, 60), (84, 56)]), None)
    o.rect(83, 54, 85, 55, "lgrey")
    # door (glowing)
    door = ((xx >= 50) & (xx <= 61) & (yy >= 29) & (yy <= 39)) | o.ell_mask(56, 29.5, 6, 4.5) & (yy <= 29)
    ring = np.zeros_like(door)
    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        ring |= np.roll(np.roll(door, dy, 0), dx, 1)
    ring &= ~door
    halo = np.zeros_like(door)
    for dx in range(-3, 4):
        for dy in range(-3, 3):
            halo |= np.roll(np.roll(door, dy, 0), dx, 1)
    halo &= ~door & ~ring
    levels = [("blue", "cyan", "cyan"), ("cyan", "cyan", "white"),
              ("cyan", "white", "white"), ("cyan", "cyan", "white")][glow % 4]
    o.mask(halo & ck & o.alpha(), "cyan" if glow in (1, 2) else "blue")
    if glow == 2:
        o.mask(halo & o.alpha() & (yy > 34), "cyan")
    o.mask(ring, "dslate")
    o.mask(door, levels[0])
    inner = door & (xx >= 52) & (xx <= 59) & (yy >= 29)
    o.mask(inner, levels[1])
    core = door & (xx >= 54) & (xx <= 57) & (yy >= 31)
    o.mask(core & ck, levels[2])
    o.mask(core & (yy >= 35), levels[2])
    # light spill on stairs + carved glyphs
    for y in range(41, 87, 3):
        if (y + glow) % 6 < 3:
            o.rect(53, y, 58, y, "cyan")
        else:
            o.p(54, y, "cyan"); o.p(57, y, "cyan")
    for (gx, gy) in ((42, 27), (42, 31), (69, 27), (69, 31), (34, 61), (77, 61)):
        o.p(gx, gy, "cyan" if glow != 0 else "blue"); o.p(gx + 1, gy, "blue")
    # vines
    rng = RNG(42)
    for _ in range(26):
        x = rng.ri(15, 96); y0 = [72, 58, 44, 23][rng.ri(0, 3)]
        if 46 <= x <= 65 or not o.is_on(x, y0):
            continue
        ln = rng.ri(2, 7)
        for k in range(ln):
            if o.is_on(x, y0 + k):
                o.p(x, y0 + k, "mgreen" if k % 2 else "green")
        if o.is_on(x + 1, y0 + 1):
            o.p(x + 1, y0 + 1, "dgreen")
    for x in range(36, 46):
        if x % 3: o.p(x, 16, "green")
    # columns
    def column(x0, top, bottom, broken=False):
        o.rect(x0, top, x0 + 7, bottom, "grey")
        o.rect(x0, top, x0 + 1, bottom, "lgrey")
        o.rect(x0 + 6, top, x0 + 7, bottom, "slate")
        o.rect(x0 + 3, top, x0 + 3, bottom, "slate")
        o.mask((xx == x0 + 5) & (yy >= top) & (yy <= bottom) & ck, "slate")
        o.rect(x0 - 1, bottom + 1, x0 + 8, bottom + 3, "grey"); o.rect(x0 - 1, bottom + 1, x0 + 8, bottom + 1, "lgrey")
        o.rect(x0 + 6, bottom + 2, x0 + 8, bottom + 3, "slate")
        if broken:
            for k, d in enumerate([0, 3, 1, 4, 2, 0, 5, 2]):
                for yy2 in range(top, top + d):
                    o.p(x0 + k, yy2, None)
            o.p(x0 + 1, top + 1, "lgrey")
        else:
            o.rect(x0 - 1, top - 4, x0 + 8, top - 1, "grey"); o.rect(x0 - 1, top - 4, x0 + 8, top - 4, "lgrey")
            o.rect(x0 + 6, top - 3, x0 + 8, top - 1, "slate")
            o.rect(x0 - 2, top - 6, x0 + 9, top - 5, "lgrey"); o.rect(x0 + 7, top - 5, x0 + 9, top - 5, "grey")
    column(2, 32, 88)
    column(101, 62, 88, broken=True)
    for (x, y) in ((4, 50), (5, 51), (6, 60), (102, 70), (103, 71), (8, 40)):
        o.p(x, y, "mgreen")
    # fallen drum
    d = o.ell_mask(89, 93, 6, 3)
    shade(o, d, "lgrey", "grey", "slate", None, 89, 93, 6, 3)
    o.mask(o.ell_mask(84.5, 93, 1.5, 3), "lgrey")
    return finish(o, s)


# ================================================================ WRECK COAST
def wreck():
    o, s = new(112, 88)
    yy, xx = o.grid()
    ck = checker(88, 112)
    s.mask(s.ell_mask(62, 74, 46, 6), "tan")
    s.mask(s.ell_mask(62, 74, 46, 6) & ck & (xx > 60), "skin2")
    # barrels + chest
    for (bx, by) in ((14, 74), (23, 79)):
        b = o.ell_mask(bx, by, 4, 5)
        shade(o, b, "tan", "clay", "brown", None, bx, by, 4, 5, rim=False)
        o.rect(bx - 4, by - 2, bx + 3, by - 2, "dbrown"); o.rect(bx - 4, by + 2, bx + 3, by + 2, "dbrown")
    # hull (heeled over)
    hull = o.poly_mask([(6, 56), (20, 46), (90, 36), (108, 26), (104, 44), (92, 60), (34, 72), (14, 70)])
    shade(o, hull, "clay", "brown", "dbrown", None, 58, 48, 48, 14)
    for k in range(-6, 40, 4):     # plank seams following the tilt
        for x in range(4, 110):
            y = int(round(k + 44 - (x - 6) * 0.17 + (0.0006 * (x - 56) ** 2) * 10))
            if 0 <= y < 88 and hull[y, x]:
                o.p(x, y, "dbrown")
    gun = o.poly_mask([(19, 45), (90, 35), (108, 25), (109, 27), (91, 38), (20, 48)])
    o.mask(gun & hull | gun, "tan")
    o.mask(gun & (yy % 2 == 0) & (xx % 7 == 0), "clay")
    # broken planks: exposed ribs
    hole = o.poly_mask([(40, 50), (64, 46), (68, 60), (58, 63), (44, 64)])
    o.mask(hole & hull, "ink2")
    for x in range(42, 68, 4):
        o.mask(hole & (xx == x), "clay")
        o.mask(hole & (xx == x + 1) & ck, "brown")
    # seaweed + barnacles on the keel
    for (x, y) in ((30, 69), (31, 70), (46, 67), (47, 68), (70, 62), (71, 63), (85, 58), (94, 56)):
        o.p(x, y, "mgreen")
    for (x, y) in ((38, 66), (60, 62), (78, 59)):
        o.p(x, y, "lgrey")
    # bowsprit
    o.line(105, 27, 110, 22, "brown")
    # broken mast + yard + tattered sail
    for k in range(0, 41):
        x = round(60 - k * 0.32); y = 44 - k
        o.p(x, y, "clay"); o.p(x + 1, y, "brown")
    o.line(36, 13, 62, 19, "brown"); o.line(36, 12, 62, 18, "clay")
    sail = o.poly_mask([(38, 15), (60, 20), (58, 34), (53, 30), (49, 37), (44, 31), (40, 33)])
    o.mask(sail, "sand")
    o.mask(sail & (xx > 52) & ck, "lgrey"); o.mask(sail & (xx > 56), "lgrey")
    o.mask(sail & (xx < 42), "white")
    for (x, y) in ((47, 22), (48, 22), (47, 23), (54, 26), (43, 27)):
        o.p(x, y, None)
    o.rect(51, 5, 54, 7, "brown"); o.rect(51, 5, 54, 5, "clay")   # crow's nest
    # rope
    o.line(46, 8, 24, 47, "tan")
    # half-buried treasure chest
    o.rect(80, 69, 91, 75, "clay"); o.rect(80, 69, 91, 70, "ochre"); o.rect(88, 71, 91, 75, "brown")
    o.rect(80, 72, 91, 72, "gold"); o.rect(85, 72, 86, 74, "gold"); o.p(85, 73, "dbrown")
    o.rect(80, 69, 80, 75, "gold")
    s.rect(78, 76, 93, 77, "skin2")
    o.p(83, 68, "yellow")
    # rocks
    for (rx, ry, w, h) in ((100, 66, 9, 6), (106, 72, 5, 4), (4, 62, 6, 4)):
        r = o.ell_mask(rx, ry, w / 2, h / 2)
        shade(o, r, "lgrey", "grey", "slate", "dslate", rx, ry, w / 2, h / 2)
    return finish(o, s)


# ================================================================ RIVER FALLS
def river(phase=0):
    o, s = new(104, 88)
    yy, xx = o.grid()
    ck = checker(88, 104)
    # foam + mist at the base (flat)
    s.mask(s.ell_mask(52, 59, 15, 4.5), "lgrey")
    s.mask(s.ell_mask(52, 59, 13, 3.5), "white")
    s.mask(s.ell_mask(52, 60, 20, 6) & ~s.ell_mask(52, 59, 15, 4.5) & ck, "white")
    # ledge
    top = [(4, 36), (10, 26), (20, 22), (30, 20), (40, 18), (64, 18), (74, 20), (86, 22), (96, 28), (100, 40),
           (98, 52), (88, 56), (70, 54), (64, 52), (40, 52), (34, 54), (16, 56), (6, 50)]
    led = o.poly_mask(top)
    o.mask(led, "grey")
    face = led & (yy >= 30)
    shade(o, face, "grey", "slate", "dslate", "ink2", 52, 44, 50, 10, rim=False)
    topf = led & (yy < 30)
    o.mask(topf, "grey"); o.mask(topf & (yy < 24) & ck, "lgrey"); o.mask(topf & (yy < 22), "lgrey")
    o.mask(led & (yy >= 29) & (yy <= 30), "lgrey")
    o.mask(topf & (o.ell_mask(22, 24, 12, 4) | o.ell_mask(82, 24, 10, 4)), "mgreen")
    o.mask(topf & (o.ell_mask(22, 24, 12, 4) | o.ell_mask(82, 24, 10, 4)) & ck & (yy < 24), "green")
    # cracks
    o.line(24, 34, 28, 44, "dslate"); o.line(78, 36, 75, 46, "dslate"); o.line(14, 40, 18, 48, "dslate")
    # river on the ledge top + the falls
    wtop = (xx >= 47) & (xx <= 57) & (yy >= 14) & (yy <= 29)
    o.mask(wtop, "blue")
    o.mask(wtop & ((xx + yy + phase) % 5 == 0), "cyan")
    o.rect(46, 28, 58, 29, "cyan"); o.rect(47, 28, 57, 28, "white")
    fall = (xx >= 45) & (xx <= 59) & (yy >= 30) & (yy <= 56)
    o.mask(fall, "lgrey")
    pat = ["white", "cyan", "white", "lgrey", "white", "cyan", "blue", "white", "lgrey", "white", "cyan",
           "white", "lgrey", "white", "white"]
    for x in range(45, 60):
        c = pat[x - 45]
        for y in range(30, 57):
            if (y + x * 3 + phase * 2) % 9 == 0:
                o.p(x, y, "white" if c != "white" else "cyan")
            else:
                o.p(x, y, c)
    o.rect(59, 30, 59, 56, "blue"); o.rect(45, 30, 45, 56, "white")
    # mossy boulders flanking
    for (bx, by, rx, ry) in ((16, 56, 11, 8), (88, 58, 10, 7), (68, 66, 5, 3.5)):
        b = o.ell_mask(bx, by, rx, ry)
        shade(o, b, "lgrey", "grey", "slate", "dslate", bx, by, rx, ry)
        o.mask(b & (yy < by - ry * 0.3) & ck, "mgreen")
    # reeds / cattails
    for (x, y, h) in ((30, 72, 9), (33, 73, 12), (36, 72, 8), (72, 74, 10), (75, 75, 13), (78, 74, 9)):
        o.rect(x, y - h, x, y, "mgreen"); o.p(x - 1, y, "green"); o.p(x + 1, y, "mgreen")
        o.rect(x, y - h, x, y - h + 2, "brown"); o.p(x, y - h, "clay")
    # little pine on the ledge (silhouette)
    for i, (w, y0) in enumerate(((3, 0), (5, 4), (7, 9), (9, 14))):
        cx = 30
        m = o.poly_mask([(cx + 0.5, y0), (cx + 0.5 + w, y0 + 7), (cx + 0.5 - w, y0 + 7)])
        o.mask(m, "dgreen"); o.mask(m & (xx < cx), "mgreen"); o.mask(m & (xx > cx + 3), "ddgreen")
    o.rect(30, 21, 31, 24, "brown")
    return finish(o, s)


# ================================================================ MEADOW (future farm)
def meadow():
    o, s = new(104, 86)
    yy, xx = o.grid()
    ck = checker(86, 104)
    # tree shadow
    s.mask(s.ell_mask(70, 58, 26, 5), "mgreen")
    s.mask(s.ell_mask(70, 58, 26, 5) & ck, "dgreen")
    # wild golden grass field (one blob with a ragged top)
    field = o.ell_mask(52, 70, 48, 13)
    rng = RNG(9)
    for x in range(5, 100):
        col_top = None
        ys = np.nonzero(field[:, x])[0]
        if len(ys):
            t = ys.min()
            for k in range(rng.ri(0, 5) if x % 2 else rng.ri(0, 2)):
                field[t - k - 1, x] = True
    o.mask(field, "tan")
    o.mask(field & (yy < 66) & ck, "gold")
    o.mask(field & (yy < 62), "gold")
    o.mask(field & (yy % 3 == 1) & (yy >= 66) & ck, "gold")
    o.mask(field & (yy > 74) & ck, "skin2")
    o.mask(field & (yy > 79), "skin2")
    o.mask(field & (xx > 70) & (yy > 64) & ck, "skin2")
    o.mask(field & (xx < 34) & (yy < 66) & ck, "yellow")
    # green blades mixed in
    rng2 = RNG(31)
    for _ in range(70):
        x, y = rng2.ri(6, 98), rng2.ri(60, 82)
        if field[y, x] and field[y - 1, x]:
            o.p(x, y, "mgreen"); o.p(x, y - 1, "green")
    # stalk tips
    for x in range(6, 98, 3):
        ys = np.nonzero(field[:, x])[0]
        if len(ys):
            o.p(x, ys.min(), "yellow"); o.p(x, ys.min() + 1, "gold")
    # poppies
    for (x, y) in ((20, 68), (34, 74), (47, 66), (66, 76), (79, 70), (88, 74), (27, 79), (58, 81), (12, 74)):
        o.p(x, y, "red"); o.p(x + 1, y, "crimson")
    # gnarled lone tree
    trunk = o.poly_mask([(62, 62), (67, 62), (66, 50), (69, 40), (66, 36), (63, 42), (61, 50)])
    o.mask(trunk, "brown"); o.mask(trunk & (xx <= 63), "clay")
    o.line(65, 44, 76, 34, "brown"); o.line(64, 46, 54, 36, "brown"); o.line(63, 46, 53, 37, "clay")
    o.rect(59, 62, 70, 63, "brown"); o.p(58, 63, "brown"); o.p(71, 63, "brown")
    can = o.ell_mask(64, 24, 30, 13)
    for (cx, cy, rx, ry) in ((42, 30, 12, 8), (86, 28, 12, 8), (56, 14, 14, 9), (76, 14, 13, 8)):
        can |= o.ell_mask(cx, cy, rx, ry)
    shade(o, can, "green", "mgreen", "dgreen", "ddgreen", 60, 20, 34, 16)
    # underside dark band
    under = can & ~np.roll(can, -2, 0)
    o.mask(under, "dgreen")
    # apples / blossoms
    for (x, y) in ((48, 22), (70, 12), (82, 26), (58, 30), (90, 22), (38, 28)):
        o.p(x, y, "red"); o.p(x, y - 1, "pink")
    # boulder
    b = o.ell_mask(16, 58, 9, 6)
    shade(o, b, "lgrey", "grey", "slate", "dslate", 16, 58, 9, 6)
    o.mask(b & (yy < 56) & ck, "mgreen")
    # a mole hill: something to dig here
    o.mask(o.ell_mask(36, 82, 4, 2.2), "brown"); o.p(35, 80, "clay")
    return finish(o, s)


# ================================================================ FOREST
def forest():
    o, s = new(108, 96)
    yy, xx = o.grid()
    ck = checker(96, 108)
    s.mask(s.ell_mask(60, 84, 46, 7), "dgreen")
    s.mask(s.ell_mask(60, 84, 46, 7) & ck, "ddgreen")

    def pine(cx, top, hgt, half):
        o.rect(cx - 1, top + hgt - 6, cx + 1, top + hgt, "brown"); o.p(cx + 1, top + hgt - 6, "dbrown")
        for i in range(4):
            t0 = top + int(i * hgt * 0.2)
            t1 = t0 + int(hgt * 0.36)
            hw = half * (0.45 + 0.55 * i / 3)
            m = o.poly_mask([(cx + 0.5, t0), (cx + 0.5 + hw, t1), (cx + 0.5 - hw, t1)])
            o.mask(m, "dgreen")
            o.mask(m & (xx < cx) & ck, "mgreen"); o.mask(m & (xx < cx - hw * 0.35), "mgreen")
            o.mask(m & (xx < cx - hw * 0.6) & (yy > t1 - 3), "green")
            o.mask(m & (xx > cx + hw * 0.3) & ck, "ddgreen"); o.mask(m & (xx > cx + hw * 0.55), "ddgreen")
            o.mask(m & (yy == t1), "ddgreen")
    pine(17, 8, 78, 15)
    pine(92, 4, 78, 14)
    # great oak
    o.mask(o.poly_mask([(48, 86), (44, 90), (52, 88), (54, 60), (62, 60), (64, 88), (72, 90), (68, 86),
                         (66, 58), (50, 58)]), "brown")
    o.mask(o.poly_mask([(50, 58), (54, 58), (53, 88), (48, 86)]), "clay")
    o.mask(o.ell_mask(59, 74, 3, 4.5), "dbrown"); o.mask(o.ell_mask(59, 75, 2, 3), "ink2")
    o.p(60, 72, "gold"); o.p(58, 73, "gold")    # glinting eyes in the hollow
    can = o.ell_mask(57, 32, 30, 24)
    for (cx, cy, rx, ry) in ((36, 40, 13, 11), (80, 40, 12, 11), (48, 16, 14, 10), (70, 16, 13, 10),
                             (58, 48, 16, 9)):
        can |= o.ell_mask(cx, cy, rx, ry)
    shade(o, can, "green", "mgreen", "dgreen", "ddgreen", 55, 28, 32, 26)
    rng = RNG(5)
    for _ in range(40):      # leaf clumps texture
        x, y = rng.ri(30, 86), rng.ri(10, 54)
        if can[y, x] and can[y + 1, x + 1]:
            c = o.a[y, x]
            o.p(x + 1, y + 1, "dgreen")
            if tuple(c[:3]) == RGB["mgreen"]:
                o.p(x, y, "green")
    under = can & ~np.roll(can, -2, 0)
    o.mask(under & (yy > 40), "ddgreen")
    # mushrooms (fairy ring) + fallen log
    for (x, y) in ((30, 86), (36, 89), (80, 88), (86, 85), (75, 91)):
        o.rect(x, y, x + 1, y + 2, "sand")
        o.rect(x - 2, y - 2, x + 3, y - 1, "red"); o.rect(x - 1, y - 3, x + 2, y - 3, "red")
        o.p(x - 1, y - 2, "white"); o.p(x + 2, y - 3, "white"); o.rect(x + 3, y - 2, x + 3, y - 1, "crimson")
    log = (xx >= 90) & (xx <= 104) & (yy >= 88) & (yy <= 92)
    o.mask(log, "clay"); o.mask(log & (yy == 88), "tan"); o.mask(log & (yy == 92), "brown")
    o.mask(o.ell_mask(90, 90, 1.6, 2.6), "tan"); o.p(90, 90, "clay")
    o.p(95, 88, "mgreen"); o.p(96, 88, "green"); o.p(100, 88, "mgreen")
    return finish(o, s)


SPRITES = dict(beach=beach, battlefield=battlefield, ruins=ruins, wreck=wreck, river=river,
               meadow=meadow, forest=forest)

# ================================================================ locked look
MIST_RAMP = ["ink2", "dslate", "slate", "grey", "lgrey"]


def lum(rgb):
    r, g, b = rgb[..., 0] / 255, rgb[..., 1] / 255, rgb[..., 2] / 255
    return 0.3 * r + 0.55 * g + 0.15 * b


def locked(cv, keep_glow=False):
    """Misty, cool and dim; silhouettes stay. Only palette colours, ordered dither."""
    out = Cv(cv.w, cv.h)
    m = cv.alpha()
    L = lum(cv.a[..., :3].astype(float))
    # squash the value range so the shape stays readable but sits back in the mist
    t = 0.9 + L * 2.3            # 0.9 .. 3.2 on the ramp
    b = bayer(cv.h, cv.w)
    lo = np.clip(np.floor(t).astype(int), 0, 4)
    frac = t - np.floor(t)
    idx = np.where(b < frac, np.minimum(lo + 1, 4), lo)
    for i, c in enumerate(MIST_RAMP):
        out.mask(m & (idx == i), c)
    ink = m & np.all(cv.a[..., :3] == RGB["ink"], axis=-1)
    out.mask(ink, "dslate")
    if keep_glow:
        cy = np.all(cv.a[..., :3] == RGB["cyan"], axis=-1) | np.all(cv.a[..., :3] == RGB["white"], axis=-1)
        cy &= m & ~ink
        # only the bright core keeps a faint glow
        out.mask(cy & checker(cv.h, cv.w), "blue")
    # drifting mist bands across the lower half
    yy, xx = out.grid()
    rows = np.nonzero(m.any(axis=1))[0]
    low = rows.max() if len(rows) else cv.h
    feet = (yy >= low - 6) & ((yy - low + 6) * 0.25 + bayer(cv.h, cv.w) > 1.0)
    out.mask(m & feet & ~ink, "lgrey")
    return out


# ================================================================ pins
def pin(kind):
    o = Cv(24, 32)
    yy, xx = o.grid()
    head = o.ell_mask(12, 11, 10, 10)
    tip = o.poly_mask([(4.5, 16), (19.5, 16), (12.5, 31), (11.5, 31)])
    m = head | tip
    if kind == "locked":
        shade(o, m, "lgrey", "grey", "slate", "dslate", 12, 11, 10, 10)
        o.rect(9, 6, 14, 6, "dslate"); o.rect(8, 7, 8, 10, "dslate"); o.rect(15, 7, 15, 10, "dslate")
        o.rect(7, 10, 16, 16, "dslate"); o.rect(7, 10, 16, 10, "slate")
        o.rect(11, 12, 12, 14, "lgrey")
    elif kind == "selected":
        shade(o, m, "yellow", "gold", "orange", "rust", 12, 11, 10, 10)
        star = (((xx == 12) | (xx == 11)) & (yy >= 5) & (yy <= 16)) | ((yy == 10) | (yy == 11)) & (xx >= 6) & (xx <= 17)
        star |= o.ell_mask(12, 11, 3, 3)
        o.mask(star, "white")
        o.mask(o.ell_mask(12, 11, 1.2, 1.2), "yellow")
    else:
        shade(o, m, "pink", "red", "crimson", "plum", 12, 11, 10, 10)
        o.mask(o.ell_mask(12, 11, 4, 4), "white")
        o.mask(o.ell_mask(12.8, 11.8, 3, 3) & ~o.ell_mask(12, 11, 3, 3), "lgrey")
    # keep the 1px outline inside the 24x32 canvas
    o.a[0, :] = 0; o.a[-1, :] = 0; o.a[:, 0] = 0; o.a[:, -1] = 0
    return outline(o)


PIN_TIP = (12, 31)  # pixel inside pin.png that sits on the map's pin tip point
