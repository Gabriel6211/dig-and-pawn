"""What's solid on each painted map, in the picture's own pixels (1536x864).

Rectangles are (left, top, right, bottom). Objects painted into the ground are
solid all over: the player is always drawn over the picture, so standing
behind one would look wrong. A map's "props" are the exception: build.py cuts
them out as sprites that the game draws in front of or behind the player (see
BEACH_PROPS), so only their foot is solid.
"""


def around(points, w, h):
    """Same-sized rectangles from their top-left corners."""
    return [(x, y, x + w, y + h) for x, y in points]


BEACH = {
    "scale": 2,  # 1920x1080 pixel art, drawn at 2x
    "start": (768, 728),
    "solid": [
        # The boat, tower, sandcastle and umbrellas are props (BEACH_PROPS).
        # Rocks on the sand.
        (1330, 174, 1366, 208), (1244, 232, 1272, 259), (1220, 210, 1240, 225),
        (1225, 181, 1238, 193), (1198, 217, 1212, 229), (1368, 223, 1384, 237),
        (1287, 199, 1302, 211), (718, 280, 731, 290), (18, 263, 32, 276),
        # Rocks by the water line (the rest of the sea is found by colour).
        (1425, 194, 1466, 236),
        # Pier rails.
        (425, 60, 434, 238), (479, 60, 486, 238),
    ],
    "polygons": [],
    "open": [(436, 0, 478, 244), (745, 686, 791, 864)],  # pier, boardwalk
    "no_dig": [(420, 0, 492, 244), (735, 680, 800, 864)],
}

BATTLEFIELD = {
    "scale": 2,
    "start": (57, 768),
    "solid": [
        # Barbed wire.
        *[(a, 284, b, 291) for a, b in [(0, 88), (148, 344), (400, 664), (716, 926),
                                        (970, 1060), (1244, 1420), (1486, 1536)]],
        *[(a, 550, b, 558) for a, b in [(0, 52), (124, 408), (534, 726), (790, 1066),
                                        (1128, 1344), (1406, 1536)]],
        # Short trenches across.
        (606, 38, 634, 198), (990, 618, 1018, 774), (268, 750, 298, 864),
        # Sandbags (the bunkers are props, BATTLEFIELD_PROPS).
        (217, 257, 262, 268), (501, 246, 546, 256), (1057, 245, 1102, 254),
        (1314, 270, 1358, 280), (165, 663, 211, 673), (599, 653, 643, 663),
        (877, 640, 922, 650), (1212, 654, 1256, 664),
        # Crates.
        *[(x - 7, y - 7, x + 7, y + 7) for x, y in [
            (141, 56),
            (249, 78),
            (138, 112),
            (489, 189),
            (21, 240),
            (466, 389),
            (798, 123),
            (369, 764),
            (484, 778),
            (1379, 669),
            (1500, 538),
        ]],
        # Brick ruin: four walls with gaps.
        (1253, 690, 1298, 702), (1313, 690, 1343, 702), (1378, 690, 1408, 702),
        (1253, 690, 1262, 760), (1253, 782, 1262, 812), (1398, 690, 1408, 812),
        (1253, 800, 1298, 812), (1318, 800, 1368, 812),
        # Craters.
        (367, 52, 440, 120),
        (450, 82, 485, 112),
        (393, 170, 422, 190),
        (150, 322, 167, 335),
        (187, 320, 237, 355),
        (450, 322, 482, 350),
        (482, 350, 510, 372),
        (542, 325, 607, 360),
        (647, 305, 687, 335),
        (340, 402, 377, 432),
        (122, 417, 137, 432),
        (1350, 15, 1398, 52),
        (975, 74, 1000, 95),
        (1145, 350, 1183, 380),
        (1130, 377, 1155, 400),
        (1100, 390, 1138, 420),
        (1380, 330, 1423, 367),
        (115, 462, 152, 489),
        (302, 454, 342, 484),
        (234, 482, 250, 494),
        (260, 492, 305, 527),
        (720, 462, 740, 477),
        (611, 502, 627, 517),
        (705, 519, 720, 534),
        (442, 632, 477, 659),
        (327, 689, 365, 719),
        (230, 789, 250, 804),
        (656, 797, 672, 812),
        (965, 492, 1010, 527),
        (995, 522, 1028, 547),
        (1088, 464, 1128, 497),
        (1277, 449, 1312, 479),
        (1232, 519, 1263, 544),
        (832, 506, 847, 521),
        (1023, 482, 1035, 494),
    ],
    "polygons": [],
    # The two trench lines, traced from the picture (see build.py).
    "trench_bands": [(160, 280), (560, 680)],
    # Plank bridges.
    "open": [
        (118, 180, 142, 256), (372, 180, 396, 256), (677, 180, 702, 256), (930, 180, 955, 256),
        (1447, 180, 1472, 256), (81, 580, 105, 652), (480, 590, 504, 668), (758, 580, 784, 656),
        (1087, 590, 1111, 668), (1369, 580, 1393, 656),
        (600, 109, 640, 131), (984, 687, 1024, 709), (264, 728, 300, 749), (264, 799, 300, 822),
    ],
    "no_dig": [],
}
BATTLEFIELD["no_dig"] = BATTLEFIELD["open"]

RUINS = {
    "scale": 2,
    "start": (768, 832),
    "solid": [
        (565, 52, 973, 328), (743, 328, 796, 348),  # temple, foot of its stairs
        (697, 320, 720, 361), (817, 320, 840, 361),  # statues
        # The wall around it.
        (402, 12, 438, 32), (438, 22, 464, 32), (477, 14, 502, 32), (515, 12, 547, 32),
        (590, 12, 604, 32), (617, 12, 630, 32), (643, 12, 683, 32), (732, 12, 817, 32),
        (839, 12, 860, 32), (872, 14, 896, 32), (909, 12, 945, 32), (960, 12, 982, 32),
        (997, 12, 1106, 32),
        (402, 27, 418, 134), (418, 86, 430, 104), (402, 138, 417, 164), (403, 170, 417, 208),
        (417, 176, 430, 194), (403, 227, 418, 282), (403, 290, 418, 320), (403, 331, 416, 350),
        (402, 355, 421, 418), (402, 417, 528, 438), (539, 417, 592, 438), (604, 417, 684, 438),
        (686, 406, 704, 422), (614, 408, 628, 420),
        (858, 417, 872, 438), (883, 417, 922, 438), (934, 417, 1024, 438), (1054, 417, 1128, 438),
        (1128, 24, 1143, 48), (1128, 50, 1143, 74), (1128, 78, 1144, 148), (1128, 166, 1144, 233),
        (1128, 245, 1143, 272), (1128, 277, 1150, 426),
        # Columns along the path, standing and fallen.
        (667, 538, 678, 546), (674, 693, 686, 701), (667, 773, 678, 781),
        (853, 574, 864, 582), (833, 646, 844, 654),
        # Pool.
        (146, 458, 349, 600),
        # Small ruins: top left, top right, bottom left, right.
        (214, 117, 224, 144), (220, 114, 300, 132), (214, 206, 272, 221), (347, 127, 362, 221),
        (1194, 134, 1275, 146), (1292, 134, 1333, 146), (1194, 134, 1204, 250),
        (1322, 134, 1333, 250), (1194, 240, 1258, 250),
        (350, 690, 358, 796), (454, 744, 462, 796), (364, 692, 438, 708), (450, 694, 468, 718), (453, 718, 487, 744),
        (1100, 484, 1264, 494), (1094, 496, 1114, 512), (1129, 484, 1162, 500), (1152, 494, 1202, 512),
        (1240, 506, 1256, 532), (1239, 534, 1256, 616), (1256, 566, 1266, 612),
        # Pots.
        (533, 202, 545, 218), (1241, 241, 1253, 257), (1290, 229, 1302, 245), (382, 723, 394, 739), (397, 765, 409, 781), (439, 775, 451, 791), (485, 759, 497, 775), (1164, 468, 1176, 484),
        # Rocks.
        *[(x - 6, y - 6, x + 6, y + 6) for x, y in [
            (382, 162),
            (372, 281),
            (330, 314),
            (1190, 61),
            (1470, 87),
            (1404, 140),
            (1175, 205),
            (1437, 356),
            (85, 516),
            (129, 563),
            (456, 593),
            (614, 504),
            (302, 846),
            (876, 600),
            (879, 677),
            (1399, 539),
            (1433, 675),
            (1431, 717),
            (1233, 767),
            (1220, 782),
            (1309, 822),
            (1391, 451),
        ]],
    ],
    "polygons": [],
    "open": [],
    # Nothing under the plaza. The path stays diggable: the run starts on it,
    # and the tutorial's first find has to be close by.
    "no_dig": [(484, 0, 1052, 412)],
}

# Drawn on top of the moving water: the pier and anything the waves reach.
BEACH_STILL = [
    (400, 20, 512, 66), (402, 60, 408, 76), (505, 60, 512, 76), (425, 58, 486, 240),
    (1330, 173, 1367, 209), (1225, 180, 1239, 193), (1287, 198, 1303, 212),
    (1220, 209, 1241, 226), (1198, 216, 1213, 229), (1368, 222, 1385, 238),
    (1398, 238, 1412, 250), (268, 228, 286, 246),
]
BEACH_ROCKS = [  # ellipses, in the sea
    (1273, 125, 1311, 161), (1325, 101, 1359, 132), (1388, 119, 1419, 149),
    (1413, 161, 1429, 177), (1453, 157, 1478, 180), (1425, 194, 1467, 236),
]


# The beach's jungle is open grass: only palm trunks and bushes are solid
# (owner, 2026-12-04: "do not stop the player going to the grass").
# Measured on the 1920x1080 picture, converted to the 1536 grid.
_PALMS = [  # crown centres; the trunk runs down from there
    (301, 908), (274, 962), (406, 945), (193, 977), (39, 976), (20, 951),
    (575, 935), (511, 971), (721, 971), (231, 1041), (170, 1053), (109, 1068),
    (441, 1066), (643, 1066), (1304, 934), (1511, 968), (1497, 1005), (1722, 963),
    (1712, 1023), (1061, 975), (1041, 1001), (1421, 1063), (1520, 1058),
    (1805, 1063), (1852, 1067),
]
_BUSHES = [  # centre and radius
    (744, 875, 22), (815, 883, 15), (676, 906, 14), (788, 934, 14), (859, 974, 15),
    (782, 1013, 13), (775, 1027, 14), (844, 1029, 16), (890, 1063, 15),
    (1138, 885, 12), (1395, 937, 22), (1627, 943, 16), (1832, 970, 18),
    (1862, 982, 18), (1900, 987, 12), (1159, 1021, 22), (1225, 1037, 22),
    (1275, 1037, 22), (1130, 1065, 18), (1190, 1070, 15),
]
_k = 1536 / 1920
BEACH["solid"] += [
    (round((x - 8) * _k), round(y * _k), round((x + 10) * _k), min(864, round((y + 55) * _k)))
    for x, y in _PALMS
] + [
    (round((x - r) * _k), round((y - r) * _k), round((x + r) * _k), round((y + r) * _k))
    for x, y, r in _BUSHES
]


_UMBRELLAS = [(253, 365), (565, 382), (1147, 337), (944, 414), (355, 503),
              (153, 564), (664, 562), (1219, 501), (1071, 578), (868, 609),
              (484, 617)]
_TOWELS = [(294, 367), (608, 385), (1188, 340), (985, 418), (396, 506),
           (196, 565), (706, 565), (1262, 502), (1113, 581), (909, 612),
           (526, 619)]  # top-left corners; 20x38
# Towels are walkable, but no target is buried on one.
BEACH["no_dig"] += [(x, y, x + 20, y + 38) for x, y in _TOWELS]
# A crown whose coconut and trunk are below the picture's edge (1920 px).
_CROWNS_ONLY = [(1640, 1082)]

# Props: tall things cut out of the picture (build.py) and drawn sorted
# against the player by their base, the y where they touch the ground. A
# "box" prop is everything in its box that isn't ground; only its lowest
# `foot` px are solid, so the player can step behind it and be hidden
# (foot="all": solid wherever it's drawn).
# A "circle" prop is overhead: always drawn above the player (palm crowns).
BEACH_PROPS = [
    # Umbrellas, by the umbrella's top-left corner, up to its towel's left
    # edge: the towel lies flat, so it stays painted on the ground.
    *[dict(name=f"umbrella-{i}", box=(x - 3, y - 4, tx, y + 47), foot=8)
      for i, ((x, y), (tx, _)) in enumerate(zip(_UMBRELLAS, _TOWELS))],
    dict(name="sandcastle", box=(562, 448, 652, 537), foot=14),  # with the bucket
    dict(name="lifeguard-tower", box=(780, 284, 836, 370), foot=10),
    # It lies flat: solid wherever it's drawn, oar included.
    dict(name="boat", box=(84, 284, 212, 352), foot="all"),
    *[dict(name=f"palm-{i}", circle=(round(x * _k), round(y * _k), 56))
      for i, (x, y) in enumerate(_PALMS + _CROWNS_ONLY)],
]
BEACH["props"] = BEACH_PROPS
# The ground's colours: sand, grass, and the shadows cast on them (shadows
# stay painted on the ground, so they never cover the player).
BEACH["ground"] = [
    "dcab5c", "e8bb6a", "f0c879", "f6d690",  # sand
    "a88c55", "a2834a", "9a7840", "ac9665", "b29749",  # shadows on the sand
    "4d942d", "6ea92b", "286728", "35822d", "a1ca24",  # grass
    "366820", "4d761e", "255b20", "718d19",  # shadows on the grass
]


# Battlefield props. Bunkers are concrete blocks; dead trees by their trunk.
_BF_BUNKERS = [(731, 98, 784, 144), (482, 380, 523, 408), (383, 672, 436, 712),
               (1306, 80, 1348, 108), (1133, 420, 1176, 449)]
_BF_DEAD_TREES = [
    (281, 25, 289, 48),
    (543, 30, 551, 58),
    (367, 95, 375, 113),
    (71, 310, 79, 341),
    (608, 385, 616, 416),
    (398, 416, 406, 444),
    (834, 165, 842, 193),
    (1224, 108, 1232, 141),
    (1503, 0, 1511, 31),
    (656, 555, 664, 590),
    (575, 725, 583, 758),
    (911, 437, 919, 470),
    (1295, 660, 1303, 688),
    (1441, 650, 1449, 678),
    (1469, 432, 1477, 465),
]
_BF_BUSHES = [  # centre and radius
    (42, 109, 9),
    (101, 95, 15),
    (276, 70, 12),
    (210, 115, 10),
    (491, 29, 11),
    (572, 95, 11),
    (35, 300, 8),
    (32, 412, 11),
    (1088, 30, 14),
    (1145, 75, 15),
    (1009, 174, 13),
    (1470, 140, 11),
    (1504, 149, 14),
    (1058, 320, 10),
    (1179, 325, 10),
    (1465, 327, 15),
    (96, 527, 15),
    (96, 814, 15),
    (520, 818, 14),
    (702, 664, 11),
    (745, 829, 11),
    (1197, 486, 14),
    (1387, 479, 11),
    (865, 700, 10),
    (1498, 704, 15),
    (1184, 813, 13),
]
# Ruins props.
_RUINS_TREES = [(70, 0, 155, 62), (1358, 8, 1440, 92), (1410, 365, 1495, 438),
                (69, 672, 151, 750)]
_RUINS_COLUMNS = [*[(698, y - 12, 712, y + 12) for y in (480, 538, 585, 640, 692, 748, 796)],
                  *[(822, y - 12, 836, y + 12) for y in (480, 532, 585, 643, 692, 745, 796)]]
_RUINS_BUSHES = [  # centre and radius
    (356, 17, 9),
    (374, 45, 16),
    (450, 147, 15),
    (102, 194, 8),
    (382, 234, 9),
    (260, 279, 10),
    (56, 292, 14),
    (134, 301, 7),
    (210, 311, 14),
    (296, 297, 9),
    (342, 296, 9),
    (365, 329, 11),
    (314, 349, 19),
    (124, 420, 15),
    (1178, 7, 10),
    (1180, 82, 16),
    (1084, 100, 16),
    (1415, 177, 14),
    (1462, 214, 8),
    (1355, 232, 8),
    (1399, 237, 9),
    (1424, 241, 9),
    (1379, 251, 8),
    (1487, 262, 11),
    (1321, 281, 8),
    (1368, 278, 8),
    (1225, 286, 9),
    (1275, 309, 8),
    (1184, 338, 8),
    (1282, 341, 8),
    (1208, 359, 8),
    (1239, 370, 8),
    (1308, 390, 16),
    (1380, 387, 7),
    (1255, 417, 9),
    (42, 447, 10),
    (659, 459, 8),
    (628, 514, 12),
    (692, 497, 9),
    (690, 569, 10),
    (583, 581, 9),
    (547, 603, 19),
    (502, 623, 10),
    (516, 662, 10),
    (50, 655, 10),
    (336, 659, 10),
    (221, 673, 10),
    (234, 735, 10),
    (145, 753, 9),
    (322, 776, 10),
    (628, 783, 15),
    (170, 810, 9),
    (574, 823, 9),
    (612, 821, 9),
    (91, 842, 7),
    (585, 853, 8),
    (955, 479, 9),
    (980, 473, 9),
    (984, 496, 9),
    (1183, 464, 8),
    (1494, 459, 9),
    (1068, 556, 8),
    (1013, 567, 9),
    (954, 604, 10),
    (978, 635, 20),
    (1467, 594, 19),
    (1480, 654, 9),
    (911, 718, 12),
    (1203, 742, 9),
    (1377, 733, 16),
    (883, 808, 8),
    (1025, 813, 8),
    (1067, 817, 8),
    (1370, 823, 10),
]


def _boxes(name, rects, pad, foot):
    return [dict(name=f"{name}-{i}", box=(x0 - pad, y0 - pad, x1 + pad, y1 + pad), foot=foot)
            for i, (x0, y0, x1, y1) in enumerate(rects)]


def _bushes(name, circles):
    """A bush's lower half is solid: you can stand behind its top."""
    return [dict(name=f"{name}-{i}", box=(x - r - 3, y - r - 3, x + r + 3, y + r + 3),
                 foot=max(4, r))
            for i, (x, y, r) in enumerate(circles)]


BATTLEFIELD["props"] = (
    _boxes("bunker", _BF_BUNKERS, 4, 12)
    # The branches spread above and beside the trunk.
    + [dict(name=f"dead-tree-{i}", box=((x0 + x1) // 2 - 18, y0 - 14, (x0 + x1) // 2 + 18, y1 + 3),
            foot=6, colours=["2a2219"])  # its shadow beside it is 4b3c2e
       for i, (x0, y0, x1, y1) in enumerate(_BF_DEAD_TREES)]
    + _bushes("bush", _BF_BUSHES))
RUINS["props"] = (
    _boxes("tree", _RUINS_TREES, 4, 24)
    + [dict(p, ground="ring") for p in _boxes("column", _RUINS_COLUMNS, 3, 8)]
    # The statues stay painted in: they stand on a floor of their own greys.
    + _bushes("bush", _RUINS_BUSHES))
# The ground's colours (see BEACH["ground"]); shadows stay painted too.
BATTLEFIELD["ground"] = [
    "4f5d29", "654835", "76553d", "886545", "737d37", "5d6d2f", "4b3c2e", "3f4e25",
    "a47c50", "8c9440", "8a6844", "b48a5a", "2a2219", "2a2a22", "86603c", "a87a4a",
    "4a4c4a",  # grass, dirt, trenches, wire
    "37411d", "414c21", "505826", "533c2b", "473225", "5f4730",  # shadows
]
RUINS["ground"] = [
    "739533", "aa6d3f", "bb7a4a", "8e5a32", "5f872b", "4f7427", "92a93c", "395c24",
    "c98a58", "506824", "7a4a2a", "633f23",  # grass and dirt
    "7d7d77", "63645c", "96958e", "4a4a3e", "b4b2aa", "3a3a32", "585753", "696863",  # stone
    "0a5467", "1a6e82", "063848",  # pool
    "425e1e", "37511b", "835534", "774c2c",  # shadows on grass and dirt
]
