"""Build every deliverable: python3 build.py"""
import json, os, zipfile
import numpy as np
from PIL import Image
from core import *
import bg as BG
from sprites import SPRITES, locked, pin, PIN_TIP, ruins

bgcv = BG.build_bg()
bgcv.save("map-bg.png")

sprites, locks = {}, {}
for g in GEOM:
    pid = g["id"]
    spr = SPRITES[pid]()
    L = g["landmark"]
    assert (spr.w, spr.h) == (L["w"], L["h"]), pid
    sprites[pid] = spr
    locks[pid] = locked(spr, keep_glow=(pid == "ruins"))
    if not g["future"]:
        spr.save(f"place-{pid}.png")
    else:
        spr.save(f"place-{pid}.png")   # unlocked look for when it ships
    locks[pid].save(f"place-{pid}-locked.png")

pins = {k: pin(k) for k in ("normal", "selected", "locked")}
pins["normal"].save("pin.png"); pins["selected"].save("pin-selected.png"); pins["locked"].save("pin-locked.png")


def place_pin(cv, g, kind):
    tx, ty = g["pin_tip"]
    cv.over(pins[kind], tx - PIN_TIP[0], ty - PIN_TIP[1])


# ---------------------------------------------------------------- animations
anims = []
# door glow on the ruins
rg = G["ruins"]["landmark"]
DX, DY, DW, DH = 46, 22, 20, 22
frames = []
for k in range(4):
    r = ruins(glow=k)
    frames.append(r.a[DY:DY + DH, DX:DX + DW].copy())
strip = np.concatenate(frames, axis=1)
assert (strip[..., 3] == 255).all()
Image.fromarray(strip, "RGBA").save(os.path.join(OUT, "anim-ruins-door.png"))
anims.append(dict(file="anim-ruins-door.png", place="ruins", frame_w=DW, frame_h=DH, frames=4, fps=5,
                  x=rg["x"] + DX, y=rg["y"] + DY, layer="above-landmark",
                  note="Play only while the ruins are unlocked; frame 0 equals the static sprite."))

# shore foam in the beach bay (on the background, below landmarks)
AX, AY, AW, AH = 596, 724, 96, 28
base = bgcv.a[AY:AY + AH, AX:AX + AW].copy()
sea = BG.SEA[AY:AY + AH, AX:AX + AW]
d = BG.DSEA[AY:AY + AH, AX:AX + AW]
yy, xx = np.mgrid[AY:AY + AH, AX:AX + AW].astype(float)
wframes = []
for k in range(4):
    f = base.copy()
    ring = sea & (d <= 4.5)
    # restore water under the foam band first
    f[ring] = col("blue")
    n = vnoise(xx + k * 3.0, yy - k * 1.0, 6, 12)
    reach = 1.0 + 1.6 * (0.5 + 0.5 * np.sin(k * np.pi / 2))
    f[sea & (d <= reach) & (n > 0.25)] = col("white")
    f[sea & (d > reach) & (d <= reach + 1.0) & checker(AH, AW, k) & (n > 0.4)] = col("lgrey")
    if k == 0:
        f = base.copy()
    wframes.append(f)
Image.fromarray(np.concatenate(wframes, axis=1), "RGBA").save(os.path.join(OUT, "anim-beach-foam.png"))
anims.append(dict(file="anim-beach-foam.png", place="beach", frame_w=AW, frame_h=AH, frames=4, fps=4,
                  x=AX, y=AY, layer="background",
                  note="Opaque crop of map-bg; frame 0 equals the background. Draw before landmarks."))

# ---------------------------------------------------------------- previews
def preview(unlocked_ids, selected):
    cv = Cv(W, H)
    cv.a[:] = bgcv.a
    for g in GEOM:
        pid = g["id"]; L = g["landmark"]
        cv.over(sprites[pid] if pid in unlocked_ids else locks[pid], L["x"], L["y"])
    for g in GEOM:
        pid = g["id"]
        kind = "selected" if pid == selected else ("normal" if pid in unlocked_ids else "locked")
        place_pin(cv, g, kind)
    return cv


all_ids = [g["id"] for g in GEOM]
preview(all_ids, "beach").save("preview-all.png")
preview(["beach"], "beach").save("preview-start.png")

# ---------------------------------------------------------------- map.json
def seg_points(a, b):
    pts = BG.SEG_POINTS[(a, b)]
    out = []
    for p in pts[::14] + [pts[-1]]:
        q = [int(round(p[0])), int(round(p[1]))]
        if not out or out[-1] != q:
            out.append(q)
    return out


mj = dict(
    image="map-bg.png", width=W, height=H, scale="1:1 only (integer scales)",
    edge_colour="#" + PAL[EDGE],
    play_zone=dict(x=PLAY[0], y=PLAY[1], w=PLAY[2] - PLAY[0], h=PLAY[3] - PLAY[1]),
    pin=dict(normal="pin.png", selected="pin-selected.png", locked="pin-locked.png", w=24, h=32,
             tip_in_image=list(PIN_TIP)),
    places=[],
    future_spots=[],
    path=[],
    animations=anims,
)
for i, g in enumerate(GEOM):
    L = g["landmark"]
    e = dict(id=g["id"], order=i + 1, name=g["name"], future=g["future"],
             image=f"place-{g['id']}.png", image_locked=f"place-{g['id']}-locked.png",
             landmark=dict(x=L["x"], y=L["y"], w=L["w"], h=L["h"]),
             centre=g["centre"], pin_tip=g["pin_tip"], label_centre=g["label_centre"])
    mj["places"].append(e)
    if g["future"]:
        mj["future_spots"].append(dict(id=g["id"], centre=g["centre"]))
for a, b, _ in PATH_SEGS:
    mj["path"].append({"from": a, "to": b, "points": seg_points(a, b)})
if not mj["future_spots"]:
    del mj["future_spots"]
with open(os.path.join(OUT, "map.json"), "w") as f:
    json.dump(mj, f, indent=2)

# ---------------------------------------------------------------- validation
bad = []
for fn in sorted(os.listdir(OUT)):
    if not fn.endswith(".png") or fn.startswith("check-"):
        continue
    a = np.array(Image.open(os.path.join(OUT, fn)).convert("RGBA"))
    al = a[..., 3]
    if not np.isin(al, (0, 255)).all():
        bad.append((fn, "semi-transparent"))
    cols = {tuple(c) for c in a[al == 255][:, :3].reshape(-1, 3)}
    extra = cols - ALLOWED
    if extra:
        bad.append((fn, "off-palette", list(extra)[:5]))
    if (a[al == 255][:, :3] == 0).all(axis=-1).any():
        bad.append((fn, "pure black"))
bgA = np.array(Image.open(os.path.join(OUT, "map-bg.png")).convert("RGBA"))
assert (bgA[..., 3] == 255).all() and bgA.shape == (H, W, 4)
edge = np.concatenate([bgA[0], bgA[-1], bgA[:, 0], bgA[:, -1]])[:, :3]
assert (edge == RGB[EDGE]).all()
print("palette/alpha problems:", bad or "none")

# smallest-window crops for review
for name in ("preview-start", "preview-all"):
    im = Image.open(os.path.join(OUT, name + ".png"))
    im.crop((480, 270, 1440, 810)).save(os.path.join("/tmp", f"check-{name}-960x540.png"))

# ---------------------------------------------------------------- zip
here = os.path.dirname(os.path.abspath(__file__))
zp = os.path.join(here, "dig-and-pawn-map.zip")
with zipfile.ZipFile(zp, "w", zipfile.ZIP_DEFLATED) as z:
    for fn in sorted(os.listdir(OUT)):
        z.write(os.path.join(OUT, fn), fn)
    for src in ("core.py", "bg.py", "sprites.py", "build.py"):
        z.write(os.path.join(here, src), "generator/" + src)
print("zip:", zp)
