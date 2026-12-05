"""Turn the owner's painted maps into what the game loads.

    pip install pillow numpy scipy
    python3 art/maps/build.py        (from the repo root)

Writes public/assets/maps/: each map's picture, its .tmj (collision and
dig areas, from shapes.py) and the beach's moving-shore frames. The shore is
the painting's own pixels pushed up and down the sand; nothing is redrawn.
"""
import json
import os
import subprocess

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

import shapes

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "../../public/assets/maps")
# Shapes are traced on a 1536x864 grid; a bigger picture (the beach is
# 3840x2160) has them scaled up to its own pixels.
W, H = 1536, 864
TILE = 8  # Tiled's grid (divides 864 and 1080)
CELL = 4  # collision detail, in picture pixels
BLOCK = 8  # dig area detail
COLS, ROWS = W // CELL, H // CELL
# The walk limits in RunScene (walkBounds), in picture pixels.
WALK = (12, 69, W - 12, H - 4)
EDGE = 32  # targets stay this far from the picture's edge

SHORE_H = 288  # on the 1536 grid
FRAMES = 16
PER_SHEET = 4  # frames stacked in each sheet, so each stays under 4096 px
GAP = 2
# The beach picture's pixel size: the waves move whole art pixels only.
GRID = 1


def small(img):
    """The picture on the 1536x864 grid the shapes were traced on."""
    if img.shape[1] == W:
        return img
    return np.array(Image.fromarray(img).resize((W, H), Image.LANCZOS))


def load(name):
    return np.array(Image.open(f"{HERE}/{name}.png").convert("RGB"))


def shoreline(img):
    """The lowest row of water or foam in each column."""
    r, g, b = (img[..., i].astype(int) for i in range(3))
    sea = ((b > r + 15) | (np.minimum(np.minimum(r, g), b) > 195))
    sea[SHORE_H - 8:] = False
    sea = nd.binary_closing(np.pad(sea, 4, mode="edge"), iterations=2)[4:-4, 4:-4]
    labels, _ = nd.label(sea)
    sea = labels == labels[4, 4]
    line = np.array([np.nonzero(sea[:, x])[0].max() for x in range(W)], float)
    # The pier and the rock at the water's edge hide the line: join across.
    for a, b_ in [(422, 488), (1326, 1372)]:
        line[a:b_] = np.linspace(line[a - 1], line[b_], b_ - a)
    return nd.gaussian_filter1d(nd.median_filter(line, 9), 2)


def solid_mask(name, spec, img):
    im = Image.new("L", (W, H))
    d = ImageDraw.Draw(im)
    for p in spec["polygons"]:
        d.polygon(p, fill=1)
    if name == "beach":
        line = shoreline(img)
        for x in range(W):
            d.line((x, 0, x, int(line[x]) - 6), fill=1)
    for x0, y0, x1, y1 in spec["solid"]:
        d.rectangle((x0, y0, x1 - 1, y1 - 1), fill=1)
    # Trenches: in each band, every column is solid from the trench's
    # first dark pixel to its last. Bridges have none, so they stay open.
    if spec.get("trench_bands"):
        a = np.asarray(img, int)[..., :3]
        assert a.shape[:2] == (H, W)
        dark = a.mean(2) < 60
        # Only the long dark trench floors, not specks in the grass.
        labels, n = nd.label(nd.binary_closing(dark, np.ones((3, 3), bool)))
        sizes = nd.sum(dark, labels, range(1, n + 1))
        dark = np.isin(labels, 1 + np.nonzero(sizes >= 200)[0])
        for y0, y1 in spec["trench_bands"]:
            for x in range(W):
                ys = np.nonzero(dark[y0:y1, x])[0]
                if len(ys):
                    d.line((x, y0 + ys.min() - 3, x, y0 + ys.max() + 5), fill=1)
    for x0, y0, x1, y1 in spec["open"]:
        d.rectangle((x0, y0, x1 - 1, y1 - 1), fill=0)
    m = np.array(im)
    # A cell is solid when at least half of it is.
    return m.reshape(ROWS, CELL, COLS, CELL).mean((1, 3)) >= 0.5


def rects(mask, px):
    """Cover a grid with as few rectangles as a simple greedy pass finds."""
    left, out = mask.copy(), []
    for r in range(mask.shape[0]):
        for c in range(mask.shape[1]):
            if not left[r, c]:
                continue
            w = 1
            while c + w < mask.shape[1] and left[r, c + w]:
                w += 1
            h = 1
            while r + h < mask.shape[0] and left[r + h, c:c + w].all():
                h += 1
            left[r:r + h, c:c + w] = False
            out.append((c * px, r * px, w * px, h * px))
    return out


def reachable(solid, start):
    """Cells the feet (about 3x1 cells) can walk to from the start."""
    free = ~nd.binary_dilation(solid, np.ones((3, 5), bool))
    x0, y0, x1, y1 = (v // CELL + e for v, e in zip(WALK, (1, 1, -1, -1)))
    free[:y0] = free[y1:] = False
    free[:, :x0] = free[:, x1:] = False
    labels, _ = nd.label(free)
    at = labels[start[1] // CELL, start[0] // CELL]
    assert at, "the start is blocked"
    return labels == at


def write_map(name, spec, img):
    k = img.shape[1] / W  # picture pixels per grid pixel
    solid = solid_mask(name, spec, small(img))
    ok = reachable(solid, spec["start"])
    ok &= ~nd.binary_dilation(solid, np.ones((7, 7), bool))
    for x0, y0, x1, y1 in spec["no_dig"]:
        ok[y0 // CELL:-(-y1 // CELL), x0 // CELL:-(-x1 // CELL)] = False
    e = EDGE // CELL
    ok[:e] = ok[-e:] = False
    ok[:, :e] = ok[:, -e:] = False
    # Coarser blocks than the walls: far fewer rectangles.
    b = BLOCK // CELL
    blocks = ok.reshape(ROWS // b, b, COLS // b, b).all((1, 3))
    blocks = rects(blocks, BLOCK)
    walls = rects(solid, CELL)
    oid = iter(range(1, 100000))
    obj = lambda x, y, w, h, n="", **kw: dict(
        id=next(oid), name=n, type="", x=round(x * k), y=round(y * k),
        width=round(w * k), height=round(h * k),
        rotation=0, visible=True, **kw)
    group = lambda i, n, color, o: dict(
        id=i, name=n, type="objectgroup", draworder="topdown", color=color,
        objects=o, opacity=0.5, visible=True, x=0, y=0)
    layers = [
        dict(id=1, name="background", type="imagelayer", image=f"{name}.webp",
             opacity=1, visible=True, x=0, y=0),
        group(2, "collision", "#ff0044", [obj(*r) for r in walls]),
        group(3, "spawns", "#63c74d", [obj(*r) for r in blocks]
              + [obj(*spec["start"], 0, 0, "player-start", point=True)]),
    ]
    tmj = dict(type="map", version="1.10", tiledversion="1.10.2", infinite=False,
               orientation="orthogonal", renderorder="right-down",
               width=img.shape[1] // TILE, height=img.shape[0] // TILE,
               tilewidth=TILE, tileheight=TILE,
               # World pixels per picture pixel (src/systems/tiledMap.ts).
               properties=[dict(name="scale", type="float", value=spec["scale"])],
               nextlayerid=4, nextobjectid=next(oid), layers=layers, tilesets=[])
    with open(f"{OUT}/{name}.tmj", "w") as f:
        json.dump(tmj, f, separators=(",", ":"))
    # Lossless: lossy webp blurs the edges.
    Image.fromarray(img).save(f"{OUT}/{name}.webp", lossless=True, method=6)
    print(name, len(walls), "walls", len(blocks), "spawns",
          f"{sum(w * h for _, _, w, h in blocks) / W / H:.0%} diggable",
          os.path.getsize(f"{OUT}/{name}.webp") // 1024, "KB")
    return solid, blocks


def shore_frames(img):
    """The sea strip, FRAMES times: water and foam slide up the sand and back.
    Distances are on the 1536 grid, times k in the picture's own pixels."""
    k = img.shape[1] / W
    w, sh = img.shape[1], round(SHORE_H * k)
    still = Image.new("L", (w, sh))
    d = ImageDraw.Draw(still)
    for x0, y0, x1, y1 in shapes.BEACH_STILL:
        d.rectangle((x0 * k, y0 * k, x1 * k - 1, y1 * k - 1), fill=1)
    for e in shapes.BEACH_ROCKS:
        d.ellipse([v * k for v in e], fill=1)
    still = np.array(still, bool)
    src = img[:sh]
    # What's behind the still things: the nearest water or sand.
    idx = nd.distance_transform_edt(still, return_distances=False, return_indices=True)
    plate = src[idx[0], idx[1]]

    line = np.interp(np.arange(w) / k, np.arange(W), shoreline(small(img))) * k
    xs, ys = np.meshgrid(np.arange(w), np.arange(sh))
    depth = line[None, :] - ys  # > 0 in the sea
    # Full push at the foam; gone 24 px up the sand, so dry sand never moves,
    # and gentler out at sea.
    push = np.where(depth >= 0, 0.25 + 0.75 * np.exp(-np.maximum(depth, 0) / (55 * k)),
                    np.clip(1 + depth / (24 * k), 0, 1))
    sway = np.clip(depth / (30 * k), 0, 1)
    frames = []
    for f in range(FRAMES):
        t = 2 * np.pi * f / FRAMES
        x = 2 * np.pi * xs / w
        # Whole waves across the picture and whole turns of t, so it loops.
        wave = 0.7 * np.sin(t + 3 * x) + 0.3 * np.sin(t - 7 * x + 1)
        dy = (np.rint(6 * k * wave * push / GRID) * GRID).astype(int)
        dx = np.zeros_like(dy)  # sideways moves are under one art pixel
        out = plate[np.clip(ys - dy, 0, sh - 1), np.clip(xs + dx, 0, w - 1)].copy()
        out[still] = src[still]
        # The strip's last rows must match the picture under it.
        out[-round(4 * k):] = src[-round(4 * k):]
        frames.append(out)
    return frames


def main():
    for name, spec in [("beach", shapes.BEACH), ("battlefield", shapes.BATTLEFIELD),
                       ("ruins", shapes.RUINS)]:
        img = load(name)
        write_map(name, spec, img)
    frames = shore_frames(load("beach"))
    # Each frame's edge repeats into the gap after it, or a line of the next
    # frame shows at the strip's bottom. Lossless: the pixel art has few colours.
    for i in range(0, FRAMES, PER_SHEET):
        sheet = np.vstack([np.pad(f, ((0, GAP), (0, GAP), (0, 0)), mode="edge")
                           for f in frames[i:i + PER_SHEET]])
        tmp = f"{OUT}/shore.png"
        Image.fromarray(sheet).save(tmp)
        out = f"{OUT}/beach-shore-{i // PER_SHEET}.webp"
        subprocess.run(["cwebp", "-quiet", "-lossless", "-m", "6", tmp, "-o", out],
                       check=True)
        os.remove(tmp)
        print(out, sheet.shape, os.path.getsize(out) // 1024, "KB")


if __name__ == "__main__":
    main()
