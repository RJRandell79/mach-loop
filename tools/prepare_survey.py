"""Find the real hedges, trees and field shapes in the Welsh Government's laser survey. Run by hand; the results are committed.

    pip install numpy scipy opencv-python scikit-image rasterio
    python tools/prepare_survey.py tools/surveys/machynlleth.json path/to/cache [path/for/pictures]

The survey is LiDAR at 1 m, Open Government Licence, in two versions: bare ground, and with trees and buildings standing.
Only the part needed is downloaded, and it's kept in the cache folder. Behind a proxy, set CURL_CA_BUNDLE.

It writes four files beside the region's:
    survey.json    where the area is
    survey.bin     hedges and trees, gzipped. src/terrain/survey.ts describes what's in it
    fields.webp    grey. Top: distance from the field edge. Below it, at half the size: how wild the ground is
    owners.webp    grey. A number for each field

Heights above the ground come from the survey, but nothing here changes the ground itself: the game stands all this on its own.
Positions are game metres, x east and z south of the region's origin.
"""
import gzip, heapq, json, os, pathlib, struct, sys
import cv2, numpy as np
from scipy import ndimage as nd
from skimage.morphology import reconstruction, skeletonize
from skimage.segmentation import watershed

config = json.load(open(sys.argv[1])); cache = pathlib.Path(sys.argv[2]); cache.mkdir(parents=True, exist_ok=True)
pictures = pathlib.Path(sys.argv[3]) if len(sys.argv) > 3 else None
root = pathlib.Path(sys.argv[1]).resolve().parents[2]; data = root / config['region']; out = root / config['out']
west, south, east, north = config['bounds']; ox, oy = config['origin']
EDGE = 200                                                        # metres looked at beyond the area, so that its edge is like anywhere else
X0, Z0 = west - EDGE - ox, oy - north - EDGE; S = east - west + 2 * EDGE; SIZE = east - west
rng = np.random.default_rng(7)

# ── The survey ──
BASE = '/vsicurl/https://dmwproductionblob.blob.core.windows.net/cogs/lidar/wales_'


def survey(kind):
    f = cache / f'{config["name"]}-{kind}.npy'
    if not f.exists():
        import rasterio
        from rasterio.windows import from_bounds
        with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif'), rasterio.open(f'{BASE}{kind}_32bit_cog.tif') as d:
            a = d.read(1, window=from_bounds(west - EDGE, south - EDGE, east + EDGE, north + EDGE, d.transform)); assert (a != d.nodata).all(), 'the survey has gaps here'
        np.save(f, a)
    return np.load(f)


ground = survey('dtm'); high = np.clip(survey('dsm') - ground, 0, 60); print('survey', ground.shape)

# ── What the game's map already has: rows from the north, one to the metre ──
info = json.load(open(data / 'region.json'))['cover']; cover = cv2.imread(str(data / 'cover.webp'), cv2.IMREAD_COLOR).astype(np.float32)
along = np.arange(S) + .5; gx, gz = np.meshgrid(((along + X0 - info['west']) / info['texel'] - .5).astype(np.float32), ((along + Z0 - info['north']) / info['texel'] - .5).astype(np.float32))
inside = lambda channel: (cv2.remap(cover[..., channel], gx, gz, cv2.INTER_LINEAR) - 128) / 2           # metres inside, the same sum as Region.inside
roads, water, woods = inside(0), inside(1), inside(2)
round_ = lambda r: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))
grown = lambda m, r: cv2.dilate(m.astype(np.uint8), round_(r)) > 0
opened = lambda m, r: cv2.morphologyEx(m.astype(np.uint8), cv2.MORPH_OPEN, round_(r)) > 0
closed = lambda m, r: cv2.morphologyEx(m.astype(np.uint8), cv2.MORPH_CLOSE, round_(r)) > 0
depth = lambda m: cv2.distanceTransform(m.astype(np.uint8), cv2.DIST_L2, 5)
b = np.fromfile(data / 'buildings.bin', np.uint8).reshape(-1, 8).astype(float); mapped = np.zeros((S, S), np.uint8)
for x, z, l, w, t in zip(b[:, 0] + b[:, 1] * 256 - 32768 - X0, b[:, 2] + b[:, 3] * 256 - 32768 - Z0, b[:, 4], b[:, 5], b[:, 6] / 255 * np.pi):
    if -100 < x < S + 100 and -100 < z < S + 100:
        c, s = np.cos(t), np.sin(t); p = [[x + l / 2 * i * c + w / 2 * j * s, z - l / 2 * i * s + w / 2 * j * c] for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        cv2.fillPoly(mapped, [np.round(np.array(p) * 16).astype(np.int32)], 1, cv2.LINE_8, 4)

# ── What stands there ──
# Roofs and caravans are smooth on top, and leaves are ragged
smooth = opened((high > 2) & (np.abs(cv2.Laplacian(ground + high, cv2.CV_32F, ksize=1)) < .35), 2); lab, n = nd.label(smooth)
roofs = grown((np.bincount(lab.ravel()) > 25)[lab] & (lab > 0), 2); buildings = grown(mapped, 3) | roofs
plants = (high > .8) & (high < 45) & ~buildings & (water < -1)
thin = plants & ~opened(plants, 6)


def long(m, least):
    """Only the pieces that reach at least this far."""
    lab, n = nd.label(m, np.ones((3, 3))); keep = np.zeros(n + 1, bool)
    for i, (a, b) in enumerate(nd.find_objects(lab), 1): keep[i] = np.hypot(a.stop - a.start, b.stop - b.start) >= least
    return keep[lab]


# Ditches and banks are too low to count as standing, but show as sharp bends in the ground that keep going the same way
bend = [(nd.gaussian_filter(ground, 1.6, order=o) * 1.6 ** 2).astype(np.float32) for o in ((2, 0), (1, 1), (0, 2))]; crease = np.zeros((S, S), np.float32); REACH = 41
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

del sides, a, b, e, which, open_, middles, more, lab, smooth, thick, gx, gz, cover    # these are large

# ── The invented fields, from src/terrain/fields.ts. Those that reach past the area stay, so the join runs along field edges ──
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


ci, cj, gap = np.zeros((S, S), np.int32), np.zeros((S, S), np.int32), np.zeros((S, S), np.float32)
for r in range(0, S, 300):
    x, z = np.meshgrid(along + X0, along[r:r + 300] + Z0); ci[r:r + 300], cj[r:r + 300], gap[r:r + 300] = invented(x, z)
cell = (ci + 1000) * 4096 + cj + 1000; area = np.zeros((S, S), bool); area[EDGE:-EDGE, EDGE:-EDGE] = True
well = np.zeros((S, S), bool); well[EDGE + 5:-EDGE - 5, EDGE + 5:-EDGE - 5] = True; kept = np.intersect1d(np.unique(cell[~well]), np.unique(cell[area])); old = np.isin(cell, kept) | ~area; real = ~old
print(f'{len(kept)} invented fields kept round the edge, {real.sum() / 1e6:.1f} of {SIZE * SIZE / 1e6:.0f} sq km real')

# ── Lines: along the edges between fields and beside roads, and those that stop part of the way across a field ──
edge = np.zeros((S, S), bool); fixed = lambda f: (f == RIVER) | (f == WOOD) | ((f > CLUMP) & (f <= n))
for a, b, e in ((field[:, :-1], field[:, 1:], edge[:, :-1]), (field[:-1], field[1:], edge[:-1])): e |= (a != b) & ~fixed(a) & ~fixed(b)
edge &= ~grown(mapped, 1)
strong = long(opened((crease > .11) & (crease > 1.3 * craggy) & (craggy < .1), 1), 60)
loose = skeletonize(rows | strong) & ~grown(edge, 6) & ~road & ~river & (woods < -4) & (depth(~(river | road)) > 9) & ~opened(plants, 6); loose = long(loose, 25)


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


look = lambda grid, p: grid[np.clip(p[..., 1].astype(int), 0, S - 1), np.clip(p[..., 0].astype(int), 0, S - 1)]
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
MIN, MAX = 3, 11; chains, drawn, low, total = [], [], 0, 0.
blocked = (woods > -3) | (water > -4) | grown(road, 2) | grown(mapped, 2) | roofs | ~real; standing = high * plants
for p in paths:
    corners = cv2.approxPolyDP(p.astype(np.float32)[:, None], .8, False)[:, 0].astype(float); q = [corners[0]]
    for a, b in zip(corners, corners[1:]): q += [a + (b - a) * k / m for m in [max(1, int(np.ceil(np.hypot(*(b - a)) / MAX)))] for k in range(1, m + 1)]
    q = np.round(np.array(q) * 10) / 10; drawn.append(q); heights = []
    for a, b in zip(q, q[1:]):
        length = np.hypot(*(b - a)); t = (np.arange(0, max(1, int(length))) + .5) / max(1, int(length)); spine = a + (b - a) * t[:, None]; off = np.array([a[1] - b[1], b[0] - a[0]]) / max(length, .1)
        strip = look(standing, spine[:, None] + off * np.arange(-3, 4)[None, :, None]).max(1); ends = np.linspace(a, b, 7)
        tall = 0 if (strip > .8).mean() < .45 or look(blocked, ends).any() else float(np.percentile(strip[strip > .8], 40))
        # Trees over about 4.5 m are planted as trees, with an ordinary hedge below them
        heights.append(0 if not tall else np.clip(tall, 1, 3.6) if tall < 4.5 else 1.9); total += length * bool(tall)
    chains.append((q, heights))
print(f'{len(paths)} lines, {sum(np.hypot(*np.diff(q, axis=0).T).sum() for q in drawn) / 1000:.0f} km, with {total / 1000:.0f} km of hedge')

# ── Trees: the tops of whatever stands clear of the mapped woods. Closed woodland gets fewer, wider trees than it really has ──
hedge = np.zeros((S, S), np.uint8)
for q, heights in chains:
    for a, b, t in zip(q, q[1:], heights):
        if t: cv2.line(hedge, tuple(a.astype(int).tolist()), tuple(b.astype(int).tolist()), 1)
beside = depth(hedge == 0); crowns = cv2.GaussianBlur(np.where(plants, high, 0).astype(np.float32), (0, 0), 1.1); packed = depth(closed(plants & (high > 3), 1)); middle = cv2.blur((plants & (high > 3)).astype(np.float32), (25, 25))


def spread(x, z, tall):
    """How far a tree reaches: where, going outwards, half the directions are clear of it."""
    turn = np.arange(16) * np.pi / 8
    for r in np.arange(1.5, 7.6, .5):
        c, d = np.clip((x + r * np.cos(turn)).astype(int), 0, S - 1), np.clip((z + r * np.sin(turn)).astype(int), 0, S - 1)
        if (high[d, c] > tall * .4).mean() < .5: return r
    return 7.6


tops = (crowns == cv2.dilate(crowns, round_(2))) & (crowns > 1.3) & real & (woods < 0) & (water < -3) & ~road & ~buildings & plants; r, c = np.nonzero(tops); order = np.argsort(-crowns[r, c]); trees, grid = [], {}
for i in order:
    x, z = c[i] + .5, r[i] + .5; tall = float(high[max(0, r[i] - 1):r[i] + 2, max(0, c[i] - 1):c[i] + 2].max()); tree = tall > 3.6
    if not tree and beside[r[i], c[i]] < 4: continue                                                    # part of the hedge
    full = middle[r[i], c[i]]
    wide = np.clip(spread(x, z, tall) + .3, .26 * tall + .6, .36 * tall + 1.4) if tree else np.clip(tall * .6, .9, 2.2)
    wide = min(wide, 8.5); space = wide * (1.25 + .7 * full) if tree else wide * 1.6; k = (int(x // 14), int(z // 14))
    if any(np.hypot(x - a, z - b) < (space + s) / 2 for u in (-1, 0, 1) for v in (-1, 0, 1) for a, b, s in grid.get((k[0] + u, k[1] + v), ())): continue
    grid.setdefault(k, []).append((x, z, space)); trees.append((x, z, tall, wide, full))
del crowns, packed, middle, tops, beside, standing, blocked, bend
print(f'{len(trees)} trees and bushes, {sum(t[2] > 3.6 for t in trees)} of them over 3.6 m')

# ── The field map, one square for every few metres ──
SHOW = 42                                                                                                   # metres from the edge at full scale: a quarter of an invented field, as in the invented map
sheet = np.zeros((S * 2, S * 2), np.uint8)
for q in drawn: cv2.polylines(sheet, [np.round(q * 2 * 16).astype(np.int32)], False, 255, 1, cv2.LINE_8, 4)
sheet[cv2.resize((grown(old, 1) & real).astype(np.uint8), None, fx=2, fy=2, interpolation=cv2.INTER_NEAREST) > 0] = 255; away = cv2.resize(cv2.distanceTransform(255 - sheet, cv2.DIST_L2, 5), (S, S), interpolation=cv2.INTER_AREA); del sheet
away = np.clip(away / 2 / SHOW, 0, 1); away = np.where(old, np.clip(gap * 4, 0, 1), away)
shade = rng.permutation(np.linspace(0, 1, K)); number = np.where(old, h21(ci % FIELDS + 7.3, cj % FIELDS + 7.3), shade[field])
# Wild ground: under trees the map leaves out, and rough slopes. Grazed fields are smooth, and where bracken and rushes grow the survey is ragged
ragged = cv2.blur(((high > .12) & (high < 1.5)).astype(np.float32), (9, 9)) + 1.2 * np.clip(craggy - .12, 0, .5) * 2
mean = np.bincount(field.ravel(), ragged.ravel(), K) / np.maximum(1, np.bincount(field.ravel(), minlength=K)); under = cv2.GaussianBlur((plants & (high > 3) & (woods < 2)).astype(np.float32), (0, 0), 3)
wild = np.where(old, .5, .45 * np.clip((mean[field] - .10) / .35, 0, 1)); wild = np.maximum(wild, np.where(real, .5 + .5 * np.clip(under * 1.6, 0, 1), 0) * (under > .25))
part = lambda a, how: cv2.resize(a[EDGE:-EDGE, EDGE:-EDGE].astype(np.float32), (config['map'],) * 2, interpolation=how); q8 = lambda a: np.clip(np.round(a * 255), 0, 255).astype(np.uint8)
shown = wild; half = config['map'] // 2; wild = cv2.resize(part(cv2.GaussianBlur(wild.astype(np.float32), (0, 0), 3), cv2.INTER_AREA), (half, half), interpolation=cv2.INTER_AREA)
grey = lambda name, a, quality: cv2.imwrite(str(out / name), np.dstack([q8(a)] * 3), [cv2.IMWRITE_WEBP_QUALITY, quality])
grey('fields.webp', np.vstack([part(away, cv2.INTER_AREA), np.c_[wild, np.full((half, half), .5)]]), 72); grey('owners.webp', part(number, cv2.INTER_NEAREST), 101)

# ── Pack: counts, the kept fields, then each hedge as a start and a run of short steps, then the trees by where they stand ──
own = lambda p: p - EDGE
heads, steps = [], []
for q, heights in chains:
    k = 0
    while k < len(heights):
        if not heights[k]: k += 1; continue
        e = k
        while e < len(heights) and heights[e]: e += 1
        a = np.round(own(q[k:e + 1]) * 10).astype(int); heads.append((*a[0], e - k)); steps += [(*d, round(t * 20)) for d, t in zip(np.diff(a, axis=0), heights[k:e])]; k = e
trees = sorted(((round((x - EDGE) * 10), round((z - EDGE) * 10), min(255, round(t * 5)), round(w * 20), round(f * 255)) for x, z, t, w, f in trees), key=lambda t: (t[1] // 2000, t[0] // 2000, t[1], t[0]))
heads, steps, trees = np.array(heads), np.array(steps), np.array(trees); assert np.abs(steps[:, :2]).max() < 128 and heads.min() >= 0 and trees.min() >= 0
cells = np.c_[kept // 4096 - 1000, kept % 4096 - 1000]
body = struct.pack('<4I', len(cells), len(heads), len(steps), len(trees)) + b''.join(v.astype(t).tobytes() for v, t in (
    (cells.T, '<i2'), (heads.T, '<u2'), (trees[:, :2].T, '<u2'), (steps[:, :2].T, 'i1'), (steps[:, 2], 'u1'), (trees[:, 2:].T, 'u1')))
(out / 'survey.bin').write_bytes(gzip.compress(body, 9, mtime=0)); json.dump({'west': west - ox, 'north': oy - north, 'size': SIZE}, open(out / 'survey.json', 'w'), indent=1); open(out / 'survey.json', 'a').write('\n')
for f in ('survey.bin', 'fields.webp', 'owners.webp'): print(f, (out / f).stat().st_size)

# ── Pictures, to check by eye against the relief ──
if pictures:
    pictures.mkdir(parents=True, exist_ok=True); dy, dx = np.gradient(ground); sun = np.clip(.6 + (dx + dy) * .63, 0, 1).astype(np.float32); view = np.dstack([sun * 150] * 3); view[plants] = view[plants] * .4 + np.array([30, 95, 30]); view[wood] = view[wood] * .5 + np.array([0, 50, 0]); view[water > 0] = (170, 70, 10); view[road] = (100, 100, 190); view[mapped > 0] = (255, 0, 255); view[old] = view[old] * .5; big = cv2.resize(view.clip(0, 255).astype(np.uint8), None, fx=2, fy=2, interpolation=cv2.INTER_NEAREST)
    for q, heights in chains:
        for a, b, t in zip(q, q[1:], heights): cv2.line(big, tuple(np.round(a * 2).astype(int).tolist()), tuple(np.round(b * 2).astype(int).tolist()), (80, 255, 120) if t else (0, 210, 255), 3 if t else 2)
    for x, z, t, w, f in trees: cv2.circle(big, (round((x / 10 + EDGE) * 2), round((z / 10 + EDGE) * 2)), max(2, round(w / 10)), (90, 170, 255) if t > 18 else (255, 200, 90), 1)
    cv2.imwrite(str(pictures / 'overlay.png'), big); cv2.imwrite(str(pictures / 'wild.png'), cv2.resize((np.dstack([sun * 90, sun * (200 - 150 * shown), sun * (60 + 180 * shown)])).astype(np.uint8), (1800, 1800), interpolation=cv2.INTER_AREA))
