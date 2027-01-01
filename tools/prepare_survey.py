"""Find the real hedges, trees and field shapes in the Welsh Government's laser survey. Run by hand; the results are committed.

    pip install numpy scipy opencv-python scikit-image rasterio
    python tools/prepare_survey.py tools/surveys/mach-loop.json path/to/cache [path/for/pictures]

The survey is LiDAR at 1 m, Open Government Licence, in two versions: bare ground, and with trees and buildings standing.
Only the part needed is downloaded, and it's kept in the cache folder. Behind a proxy, set CURL_CA_BUNDLE.

The country is a set of 1 km tiles, listed row by row in the settings: "corner" is the top left of tile 0, 0 in British National Grid,
and each row, counted southwards, has the first and last tile of each run. "quiet" is a list of circles, x, z and radius, where no loose
trees are planted because the game already has all it can draw there. Up to 4 by 4 tiles are worked on at a time, with 500 m
round them, so a field on the edge of a block looks the same from both sides.

It writes four files beside the region's:
    survey.json    where the tiles are
    survey.bin     hedges and trees, gzipped. src/terrain/survey.ts describes what's in it
    fields.webp    grey. Distance from the field edge, 256 by 256 for each tile, 16 tiles to a row
    wild.webp      grey, 68 by 68 for each tile. How wild the ground is
and owners-numbers.webp in the cache: a made-up number for each field, the same way as fields.webp. tools/prepare_fields.py needs it next, to put
each field's real shade in owners.webp.

Heights above the ground come from the survey, but nothing here changes the ground itself: the game stands all this on its own.
Positions are game metres, x east and z south of the region's origin.
"""
import gzip, heapq, json, os, pathlib, pickle, struct, sys
import cv2, numpy as np
from scipy import ndimage as nd
from skimage.morphology import reconstruction, skeletonize
from skimage.segmentation import watershed

config = json.load(open(sys.argv[1])); cache = pathlib.Path(sys.argv[2]); cache.mkdir(parents=True, exist_ok=True)
pictures = pathlib.Path(sys.argv[3]) if len(sys.argv) > 3 else None
root = pathlib.Path(sys.argv[1]).resolve().parents[2]; data = root / config['region']; out = root / config['out']
ox, oy = config['origin']; WEST, NORTH = config['corner'][0] - ox, oy - config['corner'][1]; TILE, MARGIN, VERSION = 1000, 500, 3                                 # change the version whenever the detector changes
tiles = sorted(((i, int(j)) for j, runs in config['rows'].items() for a, b in runs for i in range(a, b + 1)), key=lambda t: (t[1], t[0])); have = set(tiles)
round_ = lambda r: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))
grown = lambda m, r: cv2.dilate(m.astype(np.uint8), round_(r)) > 0
opened = lambda m, r: cv2.morphologyEx(m.astype(np.uint8), cv2.MORPH_OPEN, round_(r)) > 0
closed = lambda m, r: cv2.morphologyEx(m.astype(np.uint8), cv2.MORPH_CLOSE, round_(r)) > 0
depth = lambda m: cv2.distanceTransform(m.astype(np.uint8), cv2.DIST_L2, 5)
info = json.load(open(data / 'region.json'))['cover']; cover = cv2.imread(str(data / 'cover.webp'), cv2.IMREAD_COLOR).astype(np.float32); b = np.fromfile(data / 'buildings.bin', np.uint8).reshape(-1, 8).astype(float)
houses = np.c_[b[:, 0] + b[:, 1] * 256 - 32768, b[:, 2] + b[:, 3] * 256 - 32768, b[:, 4:7]]


def inside_tiles(x, z):
    """Which places are in one of the tiles."""
    i, j = np.floor((np.asarray(x) - WEST) / TILE).astype(int), np.floor((np.asarray(z) - NORTH) / TILE).astype(int)
    return table[np.clip(j + 100, 0, 199), np.clip(i + 100, 0, 199)]


table = np.zeros((200, 200), bool)
for i, j in tiles: table[j + 100, i + 100] = True

# ── The invented fields, from src/terrain/fields.ts. Those that reach past the tiles stay, so the join runs along field edges ──
FIELDS, A, B = 24, .0056, .0021; fract = lambda v: v - np.floor(v)


def h21(x, y):
    a, b = fract(np.asarray(x) * .1031), fract(np.asarray(y) * .1031); d = a * (b + 33.33) + b * (a + 33.33) + a * (a + 33.33)
    return fract((a + d + b + d) * (a + d))


def invented(x, z):
    """The column and row of the field each place is in, and how much further off the next nearest is, in fields."""
    u, v, T = x * A + z * B, z * A - x * B, 2 * np.pi / FIELDS
    p = u + (np.sin(v * T * 5) + .6 * np.sin(v * T * 13 + u * T * 3)) * .07; q = v + (np.sin(u * T * 4 + 1) + .6 * np.sin(u * T * 11 - v * T * 2)) * .07
    i, j = np.floor(p), np.floor(q); first = np.full(p.shape, 9.); second = first.copy(); ci, cj = i.copy(), j.copy()
    for y in (-1, 0, 1):
        for x1 in (-1, 0, 1):
            c, r = (i + x1) % FIELDS, (j + y) % FIELDS; dx, dy = np.abs(x1 + .15 + .7 * h21(c, r) - (p - i)), np.abs(y + .15 + .7 * h21(c + 31.7, r + 31.7) - (q - j))
            d = np.maximum(dx, dy) * .6 + np.hypot(dx, dy) * .4; less = d < first
            second = np.where(less, first, np.minimum(second, d)); first = np.where(less, d, first); ci = np.where(less, i + x1, ci); cj = np.where(less, j + y, cj)
    return ci.astype(int), cj.astype(int), second - first


def keep_fields():
    """Every invented field that's partly in the tiles and partly out of them, or within 12 m of being so."""
    out, inn = set(), set()
    for i, j in {(i + a, j + b) for i, j in tiles for a in (-1, 0, 1) for b in (-1, 0, 1)}:
        x, z = np.meshgrid(WEST + i * TILE + np.arange(1, TILE, 2), NORTH + j * TILE + np.arange(1, TILE, 2)); ci, cj, _ = invented(x.astype(float), z.astype(float)); cell = (ci + 1000) * 4096 + cj + 1000
        here = inside_tiles(x, z); well = here.copy()
        for a, b in ((-12, -12), (12, -12), (-12, 12), (12, 12)): well &= inside_tiles(x + a, z + b)
        out.update(np.unique(cell[~well]).tolist()); inn.update(np.unique(cell[here | inside_tiles(x + 3, z) | inside_tiles(x - 3, z) | inside_tiles(x, z + 3) | inside_tiles(x, z - 3)]).tolist())
    return np.array(sorted(out & inn))


kept = keep_fields(); print(f'{len(tiles)} tiles, {len(kept)} invented fields kept round the edge')

# ── The survey ──
BASE = '/vsicurl/https://dmwproductionblob.blob.core.windows.net/cogs/lidar/wales_'


def survey(kind, x0, z0, w, h):
    f = cache / f'{kind}{x0}{z0:+d}-{w}x{h}.npy'
    if not f.exists():
        import rasterio
        from rasterio.windows import from_bounds
        with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif', GDAL_HTTP_MAX_RETRY='4', GDAL_HTTP_RETRY_DELAY='2'), rasterio.open(f'{BASE}{kind}_32bit_cog.tif') as d:
            a = d.read(1, window=from_bounds(x0 + ox, oy - z0 - h, x0 + w + ox, oy - z0, d.transform)); assert a.shape == (h, w) and (a != d.nodata).all(), f'the survey has gaps at {x0}, {z0}'
        np.save(f, a)
    return np.load(f)


def long(m, least):
    """Only the pieces that reach at least this far."""
    lab, n = nd.label(m, np.ones((3, 3))); keep = np.zeros(n + 1, bool)
    for i, (a, b) in enumerate(nd.find_objects(lab), 1): keep[i] = np.hypot(a.stop - a.start, b.stop - b.start) >= least
    return keep[lab]


def trace(mask):
    """Follow one-pixel lines from end to end, or from fork to fork."""
    on = {(int(r), int(c)) for r, c in np.argwhere(mask)}; NEXT = [(0, 1), (1, 0), (0, -1), (-1, 0), (1, 1), (1, -1), (-1, -1), (-1, 1)]

    def round_about(p):
        flat = [(p[0] + a, p[1] + b) for a, b in NEXT[:4] if (p[0] + a, p[1] + b) in on]
        return flat + [q for a, b in NEXT[4:] if (q := (p[0] + a, p[1] + b)) in on and (p[0] + a, p[1]) not in on and (p[0], p[1] + b) not in on]
    links = {p: round_about(p) for p in on}; used = set(); found = []
    for ends in (True, False):
        for p in sorted(on):
            if ends == (len(links[p]) == 2): continue
            for q in links[p]:
                if (p, q) in used: continue
                path = [p, q]; used |= {(p, q), (q, p)}
                while len(links[path[-1]]) == 2:
                    step = next((s for s in links[path[-1]] if (path[-1], s) not in used), None)
                    if step is None: break
                    used |= {(path[-1], step), (step, path[-1])}; path.append(step)
                found.append(np.array(path, float)[:, ::-1] + .5)                                             # x, z in metres from the corner
    return found


def even(p, step):
    """The same line with points this far apart."""
    d = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]; k = max(1, round(d[-1] / step)); at = np.linspace(0, d[-1], k + 1)
    return np.c_[np.interp(at, d, p[:, 0]), np.interp(at, d, p[:, 1])]


def detect(core, x0, z0, W, H):
    """Everything in one block: a window W by H metres with its corner at x0, z0, of which only the core tiles are kept."""
    ground = survey('dtm', x0, z0, W, H); high = np.clip(survey('dsm', x0, z0, W, H) - ground, 0, 60)
    X, Z = np.arange(W) + .5 + x0, np.arange(H) + .5 + z0

    # What the game's map already has
    gx, gz = np.meshgrid(((X - info['west']) / info['texel'] - .5).astype(np.float32), ((Z - info['north']) / info['texel'] - .5).astype(np.float32))
    roads, water, woods = ((cv2.remap(cover[..., k], gx, gz, cv2.INTER_LINEAR) - 128) / 2 for k in range(3)); del gx, gz      # metres inside, the same sum as Region.inside
    mapped = np.zeros((H, W), np.uint8)
    for x, z, l, w, t in houses:
        if -100 < x - x0 < W + 100 and -100 < z - z0 < H + 100:
            t *= np.pi / 255; c, s = np.cos(t), np.sin(t); p = [[x - x0 + l / 2 * i * c + w / 2 * j * s, z - z0 - l / 2 * i * s + w / 2 * j * c] for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
            cv2.fillPoly(mapped, [np.round(np.array(p) * 16).astype(np.int32)], 1, cv2.LINE_8, 4)
    mine = np.zeros((H, W), bool); old = np.zeros((H, W), bool)
    for i, j in core: a, b = WEST + i * TILE - x0, NORTH + j * TILE - z0; mine[b:b + TILE, a:a + TILE] = True
    for r in range(0, H, 300): x, z = np.meshgrid(X, Z[r:r + 300]); ci, cj, _ = invented(x, z); old[r:r + 300] = np.isin((ci + 1000) * 4096 + cj + 1000, kept) | ~inside_tiles(x, z)

    # ── What stands there ──
    # Roofs and caravans are smooth on top, and leaves are ragged
    smooth = opened((high > 2) & (np.abs(cv2.Laplacian(ground + high, cv2.CV_32F, ksize=1)) < .35), 2); lab, n = nd.label(smooth)
    roofs = grown((np.bincount(lab.ravel()) > 25)[lab] & (lab > 0), 2); buildings = grown(mapped, 3) | roofs
    plants = (high > .8) & (high < 45) & ~buildings & (water < -1)
    thin = plants & ~opened(plants, 6)

    # Ditches and banks are too low to count as standing, but show as sharp bends in the ground that keep going the same way
    bend = [(nd.gaussian_filter(ground, 1.6, order=o) * 1.6 ** 2).astype(np.float32) for o in ((2, 0), (1, 1), (0, 2))]; crease = np.zeros((H, W), np.float32); REACH = 41
    for k in range(24):
        t = np.pi * k / 24; c, s = np.cos(t), np.sin(t); half = REACH // 2; stroke = np.zeros((REACH, REACH), np.float32)
        cv2.line(stroke, (round(half - half * c), round(half - half * s)), (round(half + half * c), round(half + half * s)), 1); stroke /= stroke.sum()
        across = bend[2] * s * s - 2 * bend[1] * s * c + bend[0] * c * c
        for sign in (1, -1): crease = np.maximum(crease, cv2.filter2D(np.clip(sign * across, -.05, .4).astype(np.float32), -1, stroke))
    craggy = np.sqrt(cv2.blur(np.clip(bend[0] + bend[2], -.5, .5) ** 2, (81, 81)))                             # where everything bends, a bend means less
    lines = long(opened((crease > .055) & (crease > craggy), 1), 40); rows = long(closed(thin, 3), 18); clumps = long(opened(plants, 6), 40)

    # ── Fields: basins between the lines. A gateway or a gap doesn't join two fields, because each fills from its own middle ──
    road, river, wood = roads > -40, water > -2, woods > 0; barrier = lines | rows | clumps | grown(mapped, 4) | roofs; seen = grown(lines | rows, 2)
    open_ = cv2.GaussianBlur(depth(~(barrier | road | river | wood)), (0, 0), 4)
    middles, n = nd.label(open_ - reconstruction(open_ - 4, open_) > 3); thick = depth(clumps) > 9; middles[thick] = 0; more, m = nd.label(thick); middles[thick] = more[thick] + n
    CLUMP, n = n, n + m; ROAD, RIVER, WOOD = n + 1, n + 2, n + 3; K = n + 4
    for mask, number in ((wood, WOOD), (road, ROAD), (river, RIVER)): middles[mask] = number
    field = watershed(-open_ * 4 + np.minimum(depth(barrier), 12) * 4, middles)
    # Two basins are one field unless there's a line along most of the edge between them
    sides = []
    for a, b, e in ((field[:, :-1], field[:, 1:], seen[:, :-1] | seen[:, 1:]), (field[:-1], field[1:], seen[:-1] | seen[1:])):
        m = a != b; sides.append((np.minimum(a[m], b[m]), np.maximum(a[m], b[m]), e[m]))
    a, b, e = (np.concatenate(v) for v in zip(*sides)); pair, which = np.unique(a.astype(np.int64) * K + b, return_inverse=True); near = {}
    for p, l, s in zip(pair, np.bincount(which), np.bincount(which, e)):
        i, j = int(p // K), int(p % K); near.setdefault(i, {})[j] = [l, s]; near.setdefault(j, {})[i] = [l, s]
    size = np.bincount(field.ravel(), minlength=K).astype(float); into = np.arange(K); queue = []; stamp = np.zeros(K, int); clump = lambda i: CLUMP < i <= n


    def offer(i, j):
        if i > n or j > n or clump(i) != clump(j): return
        l, s = near[i][j]; score = s / l - (.35 if min(size[i], size[j]) < 1800 else 0)
        if score < .62: heapq.heappush(queue, (score, i, j, stamp[i], stamp[j]))


    for i in near:
        for j in near[i]:
            if i < j: offer(i, j)
    while queue:
        _, i, j, a, b = heapq.heappop(queue)
        if a != stamp[i] or b != stamp[j]: continue
        if size[j] > size[i]: i, j = j, i
        into[j] = i; size[i] += size[j]; stamp[i] += 1; stamp[j] = -1
        for k, (l, s) in near.pop(j).items():
            near[k].pop(j)
            if k != i: v = near[i].setdefault(k, [0, 0]); v[0] += l; v[1] += s; near[k][i] = v
        for k in near[i]: offer(i, k)
    for _ in range(20): into = into[into]
    field = into[field].astype(np.int32)


    # ── Lines: along the edges between fields and beside roads, and those that stop part of the way across a field ──
    edge = np.zeros((H, W), bool); fixed = lambda f: (f == RIVER) | (f == WOOD) | ((f > CLUMP) & (f <= n))
    for a, b, e in ((field[:, :-1], field[:, 1:], edge[:, :-1]), (field[:-1], field[1:], edge[:-1])): e |= (a != b) & ~fixed(a) & ~fixed(b)
    edge &= ~grown(mapped, 1)
    strong = long(opened((crease > .11) & (crease > 1.3 * craggy) & (craggy < .1), 1), 60)
    loose = skeletonize(rows | strong) & ~grown(edge, 6) & ~road & ~river & (woods < -4) & (depth(~(river | road)) > 9) & ~opened(plants, 6); loose = long(loose, 25)
    look = lambda grid, p: grid[np.clip(p[..., 1].astype(int), 0, H - 1), np.clip(p[..., 0].astype(int), 0, W - 1)]
    straight = lambda p: np.hypot(*(p[-1] - p[0])) / max(1, np.hypot(*np.diff(even(p, 4), axis=0).T).sum())
    paths = []
    for p in [p for p in trace(skeletonize(edge)) if len(p) >= 6] + [p for p in trace(loose) if len(p) >= 25 and straight(p) > .9]:
        p = even(p, 2); ends = p[[0, -1]].copy()
        # Move each point sideways to the middle of the hedge, or to where the ditch is deepest
        way = np.gradient(nd.gaussian_filter1d(p, 3, axis=0, mode='nearest'), axis=0) if len(p) > 2 else np.diff(p, axis=0)[[0, 0]]
        side = np.c_[-way[:, 1], way[:, 0]] / np.maximum(1e-6, np.hypot(*way.T))[:, None]; reach = np.arange(-4, 5)
        spots = p[:, None] + side[:, None] * reach[None, :, None]; weight = np.clip(look(high, spots), 0, 4) * look(thin, spots) + 4 * look(crease, spots) + .02
        p = p + side * nd.gaussian_filter1d((weight * reach).sum(1) / weight.sum(1), 2.5, mode='nearest')[:, None]
        p = nd.gaussian_filter1d(p, 1.5, axis=0, mode='nearest'); p[0], p[-1] = (p[0] + ends[0]) / 2, (p[-1] + ends[1]) / 2; paths.append(p)

    # ── Hedges: the pieces of line where something is growing ──
    MAX = 11; chains = []
    blocked = (woods > -3) | (water > -4) | grown(road, 3) | (roads > -46) | grown(mapped, 2) | roofs | old; standing = high * plants
    for p in paths:
        corners = cv2.approxPolyDP(p.astype(np.float32)[:, None], .8, False)[:, 0].astype(float); q = [corners[0]]
        for a, b in zip(corners, corners[1:]): q += [a + (b - a) * k / m for m in [max(1, int(np.ceil(np.hypot(*(b - a)) / MAX)))] for k in range(1, m + 1)]
        q = np.round(np.array(q) * 10) / 10; heights = []
        for a, b in zip(q, q[1:]):
            if not look(mine, (a + b) / 2): heights.append(-1); continue                                  # the next block has this piece
            length = np.hypot(*(b - a)); t = (np.arange(0, max(1, int(length))) + .5) / max(1, int(length)); spine = a + (b - a) * t[:, None]; off = np.array([a[1] - b[1], b[0] - a[0]]) / max(length, .1)
            strip = look(standing, spine[:, None] + off * np.arange(-3, 4)[None, :, None]).max(1); ends = np.linspace(a, b, 7)
            tall = 0 if (strip > .8).mean() < .45 or look(blocked, ends).any() else float(np.percentile(strip[strip > .8], 40))
            # Trees over about 4.5 m are planted as trees, with an ordinary hedge below them
            heights.append(0 if not tall else np.clip(tall, 1, 3.6) if tall < 4.5 else 1.9)
        chains.append((q, heights))

    # ── Trees: the tops of whatever stands clear of the mapped woods. Closed woodland gets fewer, wider trees than it really has ──
    hedge = np.zeros((H, W), np.uint8)
    for q, heights in chains:
        for a, b, t in zip(q, q[1:], heights):
            if t > 0: cv2.line(hedge, tuple(a.astype(int).tolist()), tuple(b.astype(int).tolist()), 1)
    beside = depth(hedge == 0); crowns = cv2.GaussianBlur(np.where(plants, high, 0).astype(np.float32), (0, 0), 1.1); middle = cv2.blur((plants & (high > 3)).astype(np.float32), (25, 25))


    def spread(x, z, tall):
        """How far a tree reaches: where, going outwards, half the directions are clear of it."""
        turn = np.arange(16) * np.pi / 8
        for r in np.arange(1.5, 7.6, .5):
            c, d = np.clip((x + r * np.cos(turn)).astype(int), 0, W - 1), np.clip((z + r * np.sin(turn)).astype(int), 0, H - 1)
            if (high[d, c] > tall * .4).mean() < .5: return r
        return 7.6


    tops = (crowns == cv2.dilate(crowns, round_(2))) & (crowns > 1.3) & mine & ~old & (woods < 0) & (water < -3) & ~road & ~buildings & plants; r, c = np.nonzero(tops); order = np.argsort(-crowns[r, c]); trees, grid = [], {}
    for i in order:
        x, z = c[i] + .5, r[i] + .5; tall = float(high[max(0, r[i] - 1):r[i] + 2, max(0, c[i] - 1):c[i] + 2].max()); tree = tall > 3.6
        if not tree and beside[r[i], c[i]] < 4: continue                                                    # part of the hedge
        full = middle[r[i], c[i]]
        if tall > 20 and full < .13: continue                                                               # too thin for its height: a mast or a pylon
        wide = np.clip(spread(x, z, tall) + .3, .26 * tall + .6, .36 * tall + 1.4) if tree else np.clip(tall * .6, .9, 2.2)
        wide = min(wide, 8.5); space = wide * (1.25 + .7 * full) if tree else wide * 1.6; k = (int(x // 14), int(z // 14))
        if any(np.hypot(x - a, z - b) < (space + s) / 2 for u in (-1, 0, 1) for v in (-1, 0, 1) for a, b, s in grid.get((k[0] + u, k[1] + v), ())): continue
        grid.setdefault(k, []).append((x, z, space)); trees.append((x, z, tall, wide, full))

    # What's needed to put the blocks together: the fields every 4 m, and how ragged each one is. Grazed fields are smooth, and where
    # bracken and rushes grow the survey is ragged
    ragged = cv2.blur(((high > .12) & (high < 1.5)).astype(np.float32), (9, 9)) + 1.2 * np.clip(craggy - .12, 0, .5) * 2; every = field[2::4, 2::4]
    under = cv2.resize(cv2.GaussianBlur((plants & (high > 3) & (woods < 2)).astype(np.float32), (0, 0), 3), (W // 4, H // 4), interpolation=cv2.INTER_AREA)
    if pictures:
        pictures.mkdir(parents=True, exist_ok=True); dy, dx = np.gradient(ground); sun = np.clip(.6 + (dx + dy) * .63, 0, 1).astype(np.float32); view = np.dstack([sun * 150] * 3); view[plants] = view[plants] * .4 + np.array([30, 95, 30]); view[wood] = view[wood] * .5 + np.array([0, 50, 0]); view[water > 0] = (170, 70, 10); view[road] = (100, 100, 190); view[mapped > 0] = (255, 0, 255); view[old | ~mine] *= .5; big = cv2.resize(view.clip(0, 255).astype(np.uint8), None, fx=2, fy=2, interpolation=cv2.INTER_NEAREST); del view
        for q, heights in chains:
            for a, b, t in zip(q, q[1:], heights):
                if t >= 0: cv2.line(big, tuple(np.round(a * 2).astype(int).tolist()), tuple(np.round(b * 2).astype(int).tolist()), (80, 255, 120) if t else (0, 210, 255), 3 if t else 2)
        for x, z, t, w, _ in trees: cv2.circle(big, (round(x * 2), round(z * 2)), max(2, round(w * 2)), (90, 170, 255) if t > 3.6 else (255, 200, 90), 1)
        cv2.imwrite(str(pictures / f'block{x0}{z0:+d}.jpg'), big)
    return {'x0': x0, 'z0': z0, 'core': core, 'field': every, 'ragged': np.bincount(field.ravel(), ragged.ravel(), K), 'size': np.bincount(field.ravel(), minlength=K), 'under': under, 'wild': (ROAD, RIVER, WOOD),
            'chains': [(q + [x0, z0], heights) for q, heights in chains if max(heights) >= 0], 'trees': [(x + x0, z + z0, t, w, f) for x, z, t, w, f in trees]}


# ── Work through the blocks. Each is kept in the cache, so a run that stops can carry on ──
blocks = {}
for t in tiles: blocks.setdefault((t[0] // 4, t[1] // 4), []).append(t)
found = []
for key, core in sorted(blocks.items()):
    a, b = np.array(core).min(0), np.array(core).max(0) + 1; x0, z0 = WEST + a[0] * TILE - MARGIN, NORTH + a[1] * TILE - MARGIN; W, H = (b - a) * TILE + 2 * MARGIN; f = cache / f'block{key[0]}{key[1]:+d}-{VERSION}.pickle'
    if not f.exists(): f.write_bytes(pickle.dumps(detect(core, int(x0), int(z0), int(W), int(H))))
    found.append(pickle.loads(f.read_bytes())); hedge = sum(np.hypot(*(q[k + 1] - q[k])) for q, hs in found[-1]['chains'] for k, h in enumerate(hs) if h > 0); print(f'block {key}: {len(core)} tiles, {hedge / 1000:.1f} km of hedge, {len(found[-1]["trees"])} trees', flush=True)

# ── Join up fields that cross from one block to the next: the same ground, seen from both sides ──
start = np.cumsum([0] + [len(f['size']) for f in found]); into = np.arange(start[-1])


def root(i):
    while into[i] != i: into[i] = into[into[i]]; i = into[i]
    return i


for m, a in enumerate(found):
    for n in range(m + 1, len(found)):
        b = found[n]; x, z = max(a['x0'], b['x0']), max(a['z0'], b['z0']); w, h = (min(f[k] + 4 * f['field'].shape[1 - d] for f in (a, b)) - v for d, k, v in ((0, 'x0', x), (1, 'z0', z)))
        if w <= 0 or h <= 0: continue
        p, q = (f['field'][(z - f['z0']) // 4:(z - f['z0'] + h) // 4, (x - f['x0']) // 4:(x - f['x0'] + w) // 4].ravel() for f in (a, b)); pair, count = np.unique(p.astype(np.int64) * 10 ** 7 + q, return_counts=True); P, Q = np.bincount(p), np.bincount(q)
        for v, c in zip(pair, count):
            i, j = int(v // 10 ** 7), int(v % 10 ** 7)
            if c > .5 * P[i] and c > .5 * Q[j]: into[root(start[n] + j)] = root(start[m] + i)
into = np.array([root(i) for i in range(start[-1])]); size, total = np.zeros(start[-1]), np.zeros(start[-1])
np.add.at(size, into, np.concatenate([f['size'] for f in found])); np.add.at(total, into, np.concatenate([f['ragged'] for f in found])); mean = (total / np.maximum(1, size))[into]; shade = h21(into % 977 + .3, into // 977 + .7)

# ── The field map, 4 m to a texel, with 3 texels round each tile that belong to the next, so that they blend ──
SHOW, PAD, SOFT = 42, 60, .9                                              # metres from the edge at full scale: a quarter of an invented field, as in the invented map
lines, sheets, numbers, wilds = {}, [], [], []
for f in found:
    for q, heights in f['chains']:
        for a, b, t in zip(q, q[1:], heights):
            if t < 0: continue
            m = (a + b) / 2
            for i in {int((m[0] + d - WEST) // TILE) for d in (-PAD, PAD)}:
                for j in {int((m[1] + d - NORTH) // TILE) for d in (-PAD, PAD)}: lines.setdefault((i, j), []).append((a, b))
for i, j in tiles:
    f, first = next((f, start[k]) for k, f in enumerate(found) if (i, j) in f['core']); x0, z0 = WEST + i * TILE - PAD, NORTH + j * TILE - PAD; n = TILE + 2 * PAD; x, z = np.meshgrid(x0 + np.arange(n) + .5, z0 + np.arange(n) + .5)
    ci, cj, gap = invented(x, z); old = np.isin((ci + 1000) * 4096 + cj + 1000, kept) | ~inside_tiles(x, z); sheet = np.zeros((2 * n, 2 * n), np.uint8)
    for a, b in lines.get((i, j), ()): cv2.line(sheet, *(tuple(np.round((v - [x0, z0]) * 32).astype(int).tolist()) for v in (a, b)), 255, 1, cv2.LINE_8, 4)
    sheet[cv2.resize((grown(old, 1) & ~old).astype(np.uint8), None, fx=2, fy=2, interpolation=cv2.INTER_NEAREST) > 0] = 255; away = cv2.resize(cv2.distanceTransform(255 - sheet, cv2.DIST_L2, 5), (n, n), interpolation=cv2.INTER_AREA) / 2
    away = np.where(old, np.clip(gap * 4, 0, 1), np.clip((away - SOFT) / SHOW, 0, 1)); four = lambda v: cv2.resize(v.astype(np.float32), (n // 4, n // 4), interpolation=cv2.INTER_AREA); crop = slice((PAD - 12) // 4, (PAD - 12) // 4 + 256)
    c, r = (x0 - f['x0']) // 4, (z0 - f['z0']) // 4; own = first + f['field'][r:r + n // 4, c:c + n // 4]; was = old[2::4, 2::4]; sheets.append(four(away)[crop, crop]); numbers.append(np.where(was, h21(ci[2::4, 2::4] % FIELDS + 7.3, cj[2::4, 2::4] % FIELDS + 7.3), shade[own])[crop, crop])
    # Wild ground: under trees the map leaves out, and rough slopes
    under = f['under'][r:r + n // 4, c:c + n // 4]; wild = np.where(was, .5, .45 * np.clip((mean[own] - .10) / .35, 0, 1)); wild = np.maximum(wild, np.where(was, 0, .5 + .5 * np.clip(under * 1.6, 0, 1)) * (under > .25))
    at = ((np.arange(68) - 1.5) * TILE / 64 + PAD) / 4 - .5; wilds.append(cv2.remap(cv2.GaussianBlur(wild.astype(np.float32), (0, 0), 1.6), *(v.astype(np.float32) for v in np.meshgrid(at, at)), cv2.INTER_LINEAR))


def atlas(name, parts, quality):
    """All the tiles in one grey picture, 16 to a row."""
    n = len(parts[0]); sheet = np.zeros((-(-len(parts) // 16) * n, 16 * n), np.uint8)
    for k, p in enumerate(parts): sheet[k // 16 * n:(k // 16 + 1) * n, k % 16 * n:(k % 16 + 1) * n] = np.clip(np.round(p * 255), 0, 255)
    cv2.imwrite(str(out / name), np.dstack([sheet] * 3), [cv2.IMWRITE_WEBP_QUALITY, quality])


atlas('fields.webp', sheets, 70); atlas((cache / 'owners-numbers.webp').resolve(), numbers, 101); atlas('wild.webp', wilds, 70)

# ── Pack: counts, the tiles, the kept fields, then each hedge as a start and a run of short steps, then the trees, tile by tile ──
place = {t: k for k, t in enumerate(tiles)}; rows, plants = [[] for _ in tiles], [[] for _ in tiles]
spot = lambda x, z: (lambda t: (place[t], round((x - WEST - t[0] * TILE) * 10), round((z - NORTH - t[1] * TILE) * 10)))((int((x - WEST) // TILE), int((z - NORTH) // TILE)))
for f in found:
    for q, heights in f['chains']:
        k = 0
        while k < len(heights):
            if heights[k] <= 0: k += 1; continue
            e = k
            while e < len(heights) and heights[e] > 0: e += 1
            while k < e:                                                    # begin again wherever a row's first point isn't in a tile
                if inside_tiles(*q[k]): t, x, z = spot(*q[k]); a = np.round(q[k:e + 1] * 10).astype(int); rows[t].append((x, z, [(*d, round(v * 20)) for d, v in zip(np.diff(a, axis=0), heights[k:e])])); k = e
                else: k += 1
    for x, z, t, w, full in f['trees']:
        if any(np.hypot(x - a, z - b) < r for a, b, r in config.get('quiet', ())): continue
        k, a, b = spot(x, z); plants[k].append((a, b, min(255, round(t * 5)), round(w * 20), round(full * 255)))
for v in plants: v.sort(key=lambda t: (t[1] // 2000, t[0] // 2000, t[1], t[0]))
table_ = np.array([(i, j, len(rows[k]), len(plants[k])) for k, (i, j) in enumerate(tiles)]); heads = np.array([(x, z, len(s)) for v in rows for x, z, s in v]); steps = np.array([d for v in rows for _, _, s in v for d in s]); trees = np.array([t for v in plants for t in v]); cells = np.c_[kept // 4096 - 1000, kept % 4096 - 1000]
assert np.abs(steps[:, :2]).max() < 128 and heads.min() >= 0 and trees.min() >= 0 and max(heads.max(), trees[:, :2].max()) <= TILE * 10
body = struct.pack('<5I', len(tiles), len(cells), len(heads), len(steps), len(trees)) + b''.join(v.astype(t).tobytes() for v, t in (
    (table_.T, '<i2'), (cells.T, '<i2'), (heads.T, '<u2'), (trees[:, :2].T, '<u2'), (steps[:, :2].T, 'i1'), (steps[:, 2], 'u1'), (trees[:, 2:].T, 'u1')))
(out / 'survey.bin').write_bytes(gzip.compress(body, 9, mtime=0)); open(out / 'survey.json', 'w').write(json.dumps({'west': WEST, 'north': NORTH, 'tile': TILE}, indent=2) + '\n')
print(f'{np.hypot(*steps[:, :2].T).sum() / 10000:.0f} km of hedge, {len(trees)} trees and bushes'); [print(n, (out / n).stat().st_size) for n in ('survey.bin', 'fields.webp', 'wild.webp')]
