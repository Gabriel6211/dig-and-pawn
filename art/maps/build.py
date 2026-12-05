"""Turn the owner's painted maps into what the game loads.

    pip install pillow numpy scipy
    python3 art/maps/build.py        (from the repo root)

Writes public/assets/maps/: each map's picture, its .tmj (collision and
dig areas, from shapes.py), the beach's moving-shore frames and, for a map
with props, an atlas of them (<id>-props.webp and .json). The shore is the
painting's own pixels pushed up and down the sand; nothing is redrawn.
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
# Bits of a prop's box that aren't ground but are smaller than this (picture
# px) are sparkles, shells or starfish on the ground, not part of the prop,
# unless they're within NEAR px of a bigger bit (an umbrella's pole).
SPECK = 24
NEAR = 3
# Around a crown's centre: what's connected to this disc is the crown.
CROWN_CORE = 6
# A crown's holes are filled only up to this size (picture px): bigger ones
# are grass showing between its leaves, which mustn't cover the player.
CROWN_HOLE = 24
# A "ring" prop's ground: the colours covering this much of its box's edge.
RING_SHARE = 0.03
ATLAS_W = 1024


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
    # Props' feet and outlines (a dead tree's trunk, the oar) can be thinner
    # than a cell: any cell they touch is solid, not only half-covered ones.
    thin = Image.new("L", (W, H))
    td = ImageDraw.Draw(thin)
    for x0, y0, x1, y1 in spec.get("prop_solid", []):
        td.rectangle((x0, y0, x1 - 1, y1 - 1), fill=1)
    for bitmap in spec.get("solid_bitmaps", []):
        thin.paste(1, mask=Image.fromarray(bitmap.astype(np.uint8) * 255))
    # Trenches: in each band, every column is solid from the trench's
    # first dark pixel to its last. Bridges have none, so they stay open.
    if spec.get("trench_bands"):
        a = np.asarray(img, int)[..., :3]
        assert a.shape[:2] == (H, W)
        # Trenches are brown and black; the darkest grass speckles (3f4e25)
        # are as dark but green, and a patch of them made a wall over grass.
        dark = (a.mean(2) < 60) & (a[..., 1] <= a[..., 0] + 4)
        # A bush's or a dead tree's dark outline beside a trench isn't trench
        # (it stretched columns up into tall walls).
        for prop in spec.get("props", []):
            if "box" in prop:
                x0, y0, x1, y1 = (max(0, int(v)) for v in prop["box"])
                dark[y0:y1, x0:x1] = False
        # Only the long dark trench floors, not specks in the grass.
        labels, n = nd.label(nd.binary_closing(dark, np.ones((3, 3), bool)))
        sizes = nd.sum(dark, labels, range(1, n + 1))
        dark = np.isin(labels, 1 + np.nonzero(sizes >= 200)[0])
        for y0, y1 in spec["trench_bands"]:
            for x in range(W):
                # The trench is the column's longest dark run plus the runs
                # within 12 px of it (its stripes between the planks); a dark
                # patch of grass past the sand lip mustn't stretch the wall.
                runs, n = nd.label(dark[y0:y1, x])
                if n:
                    spans = sorted((np.nonzero(runs == i)[0][[0, -1]] for i in range(1, n + 1)),
                                   key=lambda r: r[0] - r[1])
                    top, bottom = spans[0]
                    for a0, a1 in sorted(spans[1:], key=lambda r: min(abs(r[0] - bottom), abs(top - r[1]))):
                        if a0 - bottom <= 12 and top - a1 <= 12:
                            top, bottom = min(top, a0), max(bottom, a1)
                    d.line((x, y0 + top - 3, x, y0 + bottom + 5), fill=1)
    for x0, y0, x1, y1 in spec["open"]:
        d.rectangle((x0, y0, x1 - 1, y1 - 1), fill=0)
    m = np.array(im)
    # A cell is solid when at least half of it is (or a prop touches it).
    t = np.array(thin)
    return ((m.reshape(ROWS, CELL, COLS, CELL).mean((1, 3)) >= 0.5)
            | t.reshape(ROWS, CELL, COLS, CELL).any((1, 3)))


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


def cut_props(spec, img):
    """Cut each prop out of the picture: the pixels in its box (or circle)
    that aren't a ground colour, without specks and with holes filled.
    Everything is in the picture's own pixels except foot and box (grid)."""
    k = img.shape[1] / W
    ground = [int(c, 16) for c in spec.get("ground", [])]
    key = (img[..., 0].astype(int) << 16) | (img[..., 1].astype(int) << 8) | img[..., 2]
    thing = ~np.isin(key, ground)
    props = []
    for p in spec.get("props", []):
        if "circle" in p:
            cx, cy, r = (v * k for v in p["circle"])
            x0, y0 = max(0, round(cx - r)), max(0, round(cy - r))
            x1 = min(img.shape[1], round(cx + r))
            y1 = min(img.shape[0], round(cy + r))
        else:
            x0, y0, x1, y1 = (round(v * k) for v in p["box"])
            x0, y0 = max(0, x0), max(0, y0)
            x1, y1 = min(img.shape[1], x1), min(img.shape[0], y1)
        if "colours" in p:
            # Painted in a few colours of its own that the ground also uses
            # (a dead tree's trunk, like the trenches): those colours, and
            # only the biggest shape, joined corner to corner like branches.
            m = np.isin(key[y0:y1, x0:x1], [int(c, 16) for c in p["colours"]])
            labels, n = nd.label(m, np.ones((3, 3)))
            assert n, f"prop {p['name']} is empty"
            sizes = nd.sum(m, labels, range(1, n + 1))
            tree = labels == 1 + np.argmax(sizes)
            for _ in range(3):  # and the twigs a pixel or two off it
                near = nd.binary_dilation(tree, iterations=NEAR)
                tree = np.isin(labels, np.unique(labels[near & m]))
            m = tree
        elif p.get("ground") == "ring":
            # Painted in the ground's own colours (a dead tree in dirt browns):
            # the ground here is whatever colours ring its box.
            box = key[y0:y1, x0:x1]
            ring = np.concatenate([box[:2].ravel(), box[-2:].ravel(),
                                   box[:, :2].ravel(), box[:, -2:].ravel()])
            # Specks on the ring don't count: only colours that cover RING_SHARE of it.
            u, c = np.unique(ring, return_counts=True)
            m = ~np.isin(box, u[c >= RING_SHARE * ring.size])
        else:
            m = thing[y0:y1, x0:x1].copy()
        ys, xs = np.mgrid[y0:y1, x0:x1]
        if "circle" in p:
            m &= (xs - cx) ** 2 + (ys - cy) ** 2 < r * r
        labels, n = nd.label(m, np.ones((3, 3)))  # diagonal twigs are one piece
        sizes = nd.sum(m, labels, range(1, n + 1))
        big = np.isin(labels, 1 + np.nonzero(sizes >= SPECK)[0])
        near = nd.binary_dilation(big, iterations=NEAR)
        keep = np.unique(labels[near & m])
        if "circle" in p:
            core = (xs - cx) ** 2 + (ys - cy) ** 2 < CROWN_CORE ** 2
            keep = np.intersect1d(keep, labels[core & m])
        m = np.isin(labels, keep)
        holes = nd.binary_fill_holes(m) & ~m
        if "circle" in p:
            hl, hn = nd.label(holes)
            small_holes = 1 + np.nonzero(nd.sum(holes, hl, range(1, hn + 1)) <= CROWN_HOLE)[0]
            holes = np.isin(hl, small_holes)
        m |= holes
        rows, cols = np.nonzero(m.any(1))[0], np.nonzero(m.any(0))[0]
        assert len(rows), f"prop {p['name']} is empty"
        top, bottom = rows[0], rows[-1] + 1
        left, right = cols[0], cols[-1] + 1
        m = m[top:bottom, left:right]
        rgba = np.dstack([img[y0 + top:y0 + bottom, x0 + left:x0 + right],
                          m * np.uint8(255)]).astype(np.uint8)
        prop = dict(name=p["name"], x=x0 + left, y=y0 + top, rgba=rgba,
                    overhead="circle" in p)
        if not prop["overhead"]:
            # The base is where it touches the ground: its lowest pixel. Its
            # lowest `foot` px are solid, on the grid like the other shapes.
            prop["base"] = int(y0 + bottom)
            prop["box"] = p["box"]
            if p["foot"] == "all":
                # Its own pixels, on the 1536 grid.
                full = np.zeros(img.shape[:2], np.uint8)
                full[y0 + top:y0 + bottom, x0 + left:x0 + right] = m * 255
                prop["bitmap"] = np.array(Image.fromarray(full).resize((W, H), Image.NEAREST)) > 0
            else:
                f = round(p["foot"] * k)
                fc = np.nonzero(m[-f:].any(0))[0]
                prop["foot"] = ((x0 + left + fc[0]) / k, (y0 + bottom - f) / k,
                                (x0 + left + fc[-1] + 1) / k, (y0 + bottom) / k)
        props.append(prop)
    return props


def pack(props):
    """Shelf-pack the props into one picture, 1 px apart. Returns the atlas
    and each prop's place in it."""
    order = sorted(range(len(props)), key=lambda i: -props[i]["rgba"].shape[0])
    places, x, y, shelf = {}, 0, 0, 0
    for i in order:
        h, w = props[i]["rgba"].shape[:2]
        if x + w > ATLAS_W:
            x, y, shelf = 0, y + shelf + 1, 0
        places[i] = (x, y)
        x, shelf = x + w + 1, max(shelf, h)
    atlas = np.zeros((y + shelf, ATLAS_W, 4), np.uint8)
    for i, (x, y) in places.items():
        h, w = props[i]["rgba"].shape[:2]
        atlas[y:y + h, x:x + w] = props[i]["rgba"]
    return atlas, [places[i] for i in range(len(props))]


def write_props(name, props):
    """The props' atlas, in Phaser's JSON hash format."""
    atlas, places = pack(props)
    frames = {}
    for p, (x, y) in zip(props, places):
        h, w = p["rgba"].shape[:2]
        frames[p["name"]] = dict(
            frame=dict(x=x, y=y, w=w, h=h), rotated=False, trimmed=False,
            spriteSourceSize=dict(x=0, y=0, w=w, h=h), sourceSize=dict(w=w, h=h))
    meta = dict(image=f"{name}-props.webp", format="RGBA8888", scale="1",
                size=dict(w=atlas.shape[1], h=atlas.shape[0]))
    with open(f"{OUT}/{name}-props.json", "w") as f:
        json.dump(dict(frames=frames, meta=meta), f, separators=(",", ":"))
    Image.fromarray(atlas).save(f"{OUT}/{name}-props.webp", lossless=True,
                                method=6, exact=True)
    print(name, len(props), "props", atlas.shape[1], "x", atlas.shape[0],
          os.path.getsize(f"{OUT}/{name}-props.webp") // 1024, "KB")


def write_map(name, spec, img):
    k = img.shape[1] / W  # picture pixels per grid pixel
    props = cut_props(spec, img)
    sorted_props = [p for p in props if not p["overhead"]]
    # Only a prop's foot is solid; no target is buried anywhere in its box,
    # where the player would dig hidden behind it.
    spec = dict(spec, prop_solid=[p["foot"] for p in sorted_props if "foot" in p],
                solid_bitmaps=[p["bitmap"] for p in sorted_props if "bitmap" in p],
                no_dig=spec["no_dig"] + [p["box"] for p in sorted_props])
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
    prop = lambda p: dict(
        id=next(oid), name=p["name"], type="", x=int(p["x"]), y=int(p["y"]),
        width=p["rgba"].shape[1], height=p["rgba"].shape[0],
        rotation=0, visible=True, properties=(
            [dict(name="overhead", type="bool", value=True)] if p["overhead"]
            else [dict(name="base", type="int", value=p["base"])]))
    layers = [
        dict(id=1, name="background", type="imagelayer", image=f"{name}.webp",
             opacity=1, visible=True, x=0, y=0),
        group(2, "collision", "#ff0044", [obj(*r) for r in walls]),
        group(3, "spawns", "#63c74d", [obj(*r) for r in blocks]
              + [obj(*spec["start"], 0, 0, "player-start", point=True)]),
    ]
    if props:
        # Frame names in <name>-props.json; x, y, base in the picture's pixels.
        layers.append(group(4, "props", "#f8c53a", [prop(p) for p in props]))
        write_props(name, props)
    tmj = dict(type="map", version="1.10", tiledversion="1.10.2", infinite=False,
               orientation="orthogonal", renderorder="right-down",
               width=img.shape[1] // TILE, height=img.shape[0] // TILE,
               tilewidth=TILE, tileheight=TILE,
               # World pixels per picture pixel (src/systems/tiledMap.ts).
               properties=[dict(name="scale", type="float", value=spec["scale"])],
               nextlayerid=len(layers) + 1, nextobjectid=next(oid), layers=layers, tilesets=[])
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
