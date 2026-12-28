"""Turn Ordnance Survey open data into the files a run needs. Run by hand; the results are committed.

    pip install numpy scipy opencv-python pyshp shapely
    python tools/prepare_region.py tools/regions/mach-loop.json path/to/downloads

The downloads folder needs, from https://osdatahub.os.uk/downloads/open:
    terr50.zip                OS Terrain 50, ASCII grid, all of Great Britain
    vmd_SH.zip, vmd_SN.zip    OS VectorMap District, ESRI Shapefile, one per 100 km square

Positions are British National Grid metres. In the game x is east and z is south of the region's origin.
"""
import gzip, heapq, io, json, pathlib, sys, zipfile
import cv2, numpy as np, shapefile
from scipy.ndimage import distance_transform_edt, gaussian_filter, gaussian_filter1d, map_coordinates, maximum_filter1d
from shapely.geometry import LineString, Point, Polygon

config = json.load(open(sys.argv[1])); downloads = pathlib.Path(sys.argv[2])
out = pathlib.Path(sys.argv[1]).resolve().parents[2] / config['out']; out.mkdir(parents=True, exist_ok=True)
west, south, east, north = config['bounds']; ox, oy = config['origin']; CELL = 50
LETTERS = 'ABCDEFGHJKLMNOPQRSTUVWXYZ'


def square_name(e, n):
    """Grid reference of a 10 km square, such as SH71."""
    a, b = e // 100000, n // 100000
    first = (19 - b) - (19 - b) % 5 + (a + 10) // 5; second = (19 - b) * 5 % 25 + a % 5
    return LETTERS[first] + LETTERS[second] + str(e // 10000 % 10) + str(n // 10000 % 10)


# ── Height ──
terrain = zipfile.ZipFile(downloads / 'terr50.zip'); tiles = {n.split('/')[-1][:4].upper(): n for n in terrain.namelist() if n.endswith('.zip')}
rows, cols = (north - south) // CELL, (east - west) // CELL; height = np.zeros((rows, cols), np.float32)
for n in range(south, north, 10000):
    for e in range(west, east, 10000):
        name = square_name(e, n)
        if name not in tiles: continue                       # open sea
        inner = zipfile.ZipFile(io.BytesIO(terrain.read(tiles[name]))); lines = inner.read(next(x for x in inner.namelist() if x.endswith('.asc'))).decode().split('\n')
        head = dict(l.split() for l in lines[:5]); assert (int(head['xllcorner']), int(head['yllcorner'])) == (e, n), (name, head)
        r, c = (north - n) // CELL - 200, (e - west) // CELL; height[r:r + 200, c:c + 200] = np.array([l.split() for l in lines[5:205]], np.float32)
print(f'height: {cols} x {rows}, highest {height.max()} m')
tenths = np.round(height * 10).astype(np.int16); steps = tenths.copy(); steps[:, 1:] -= tenths[:, :-1]; steps[1:, 0] -= tenths[:-1, 0]   # each value as the change from its neighbour packs far smaller
raw = steps.astype('<i2').tobytes(); (out / 'height.bin').write_bytes(gzip.compress(raw[0::2] + raw[1::2], 9))


def ground(e, n, grid=height):
    return map_coordinates(grid, [(north - np.asarray(n, float)) / CELL - .5, (np.asarray(e, float) - west) / CELL - .5], order=1, mode='nearest')


# ── Woods, water and roads ──
mw, mn, texel, size = *config['cover']['northWest'], config['cover']['texel'], config['cover']['size']; box = (mw, mn - size * texel, mw + size * texel, mn); UP = 4


def shapes(layer, area=box, **k):
    for sq in config['squares']:
        z = zipfile.ZipFile(downloads / f'vmd_{sq}.zip'); part = {x.rsplit('.', 1)[1]: io.BytesIO(z.read(x)) for x in z.namelist() if f'/{sq}_{layer}.' in x}
        yield from shapefile.Reader(shp=part['shp'], shx=part['shx'], dbf=part['dbf'], encoding='latin1').iterShapeRecords(bbox=area)


def rings(shape):
    p = np.array(shape.points); cuts = list(shape.parts) + [len(p)]
    return [np.round(np.c_[(p[a:b, 0] - mw), (mn - p[a:b, 1])] / texel * UP * 16).astype(np.int32) for a, b in zip(cuts, cuts[1:])]


def filled(layers):
    im = np.zeros((size * UP, size * UP), np.uint8)
    for l in layers:
        for s in shapes(l): cv2.fillPoly(im, rings(s.shape), 255, cv2.LINE_8, 4)
    return im > 0


def distance(mask):
    """Metres inside (positive) or outside (negative), as a byte: 128 is the edge, two steps to the metre."""
    d = np.where(mask, distance_transform_edt(mask), -distance_transform_edt(~mask)) * texel / UP
    return np.clip(128 + cv2.resize(d.astype(np.float32), (size, size), interpolation=cv2.INTER_AREA) * 2, 0, 255).astype(np.uint8)


wood = distance(filled(['Woodland'])); water = distance(filled(['SurfaceWater_Area', 'TidalWater']))
road = np.zeros((size * UP, size * UP), np.uint8)
for s in shapes('Road'):
    kind = s.record['CLASSIFICA']; width = 10 if kind.startswith(('A Road', 'Primary')) else 7 if kind == 'B Road' else 4.5
    cv2.polylines(road, rings(s.shape), False, 255 if width > 5 else 150, max(1, round(width / texel * UP)), cv2.LINE_8, 4)
road = np.clip(cv2.resize(cv2.GaussianBlur(road, (0, 0), 1.2).astype(np.float32), (size, size), interpolation=cv2.INTER_AREA) * 1.9, 0, 255).astype(np.uint8)
cv2.imwrite(str(out / 'cover.webp'), np.dstack([road, water, wood]), [cv2.IMWRITE_WEBP_QUALITY, 101])      # red: woods, green: water, blue: roads

# ── The route: the lowest way along the valleys between the points given ──
low = gaussian_filter(height, 1.5); cell = lambda p: (int(round((north - p[1]) / CELL - .5)), int(round((p[0] - west) / CELL - .5)))


def leg(a, b):
    a, b = cell(a), cell(b); best, back, queue = {a: 0}, {}, [(0, a)]
    while queue:
        d, u = heapq.heappop(queue)
        if u == b: break
        if d > best[u]: continue
        for i in (-1, 0, 1):
            for j in (-1, 0, 1):
                v = (u[0] + i, u[1] + j)
                if v == u or not (0 <= v[0] < rows and 0 <= v[1] < cols): continue
                wall = max(low[max(0, v[0] - 6):v[0] + 7, max(0, v[1] - 6):v[1] + 7].max() - low[v] - 60, 0); c = d + np.hypot(i, j) * (1 + low[v] / 60 + wall / 90)
                if c < best.get(v, 1e18): best[v] = c; back[v] = u; heapq.heappush(queue, (c, v))
    path = [b]
    while path[-1] != a: path.append(back[path[-1]])
    return path[::-1]


way = np.array([p for a, b in zip(config['route'], config['route'][1:]) for p in leg(a, b)[:-1]], float)
def evenly(p, step):
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]; keep = np.r_[True, np.diff(s) > 0]; u = np.arange(int(s[-1] // step) + 1) * step
    return np.c_[np.interp(u, s[keep], p[keep, 0]), np.interp(u, s[keep], p[keep, 1])]
way = gaussian_filter1d(evenly(way, 1), 7, axis=0, mode='nearest'); way = evenly(np.c_[west + (way[:, 1] + .5) * CELL, north - (way[:, 0] + .5) * CELL], 100)
turn = np.unwrap(np.arctan2(*np.gradient(way, axis=0).T[::-1])); side = np.c_[-np.sin(turn), np.cos(turn)]; radius = 1 / np.abs(np.gradient(turn) / 100).max()
# The autopilot's height: clear of the ground just ahead and to each side, then smoothed so it can be flown
top = np.max([ground(*(way + side * o).T) for o in range(-120, 121, 30)], axis=0); fly = maximum_filter1d(top, 9) + config['clearance']
for _ in range(40): fly = np.maximum(gaussian_filter1d(fly, 1.5, mode='nearest'), top + config['clearance'] * .8)
fly = gaussian_filter1d(fly, 3, mode='nearest'); print(f'route: {len(way) / 10:.1f} km, tightest turn {radius:.0f} m, steepest {np.abs(np.gradient(fly) / 100).max():.2f}, clearance {(fly - top).min():.0f} to {(fly - ground(*way.T)).max():.0f} m')
along = [int(np.hypot(*(way - p).T).argmin()) for p in [g['at'] for g in config['gates']]]
gates = [{'name': g['name'], 's': i * 100} for g, i in zip(config['gates'], along)]
# Each marker has to be visible from the one before, or players miss the turn between them
MIDDLE = 76  # every marker is centred on 250 ft
for a, b, i, j in zip(gates, gates[1:], along, along[1:]):
    t = np.linspace(.02, .98, 300); ends = ground(*way[[i, j]].T) + MIDDLE; line = way[i] + (way[j] - way[i]) * t[:, None]
    sight = (ends[0] + (ends[1] - ends[0]) * t - ground(*line.T)).min()
    print(f"   {a['name']} to {b['name']}: {(j - i) / 10:.1f} km, sight line clears by {sight:.0f} m" + ('   HIDDEN' if sight < 5 else ''))
json.dump({'step': 100, 'gateSize': config['gateSize'], 'points': [[round(e - ox, 1), round(float(f), 1), round(oy - n, 1)] for (e, n), f in zip(way, fly)], 'gates': gates}, open(out / 'route.json', 'w'), separators=(',', ':'))

# ── Buildings near the route ──
line = LineString(way); homes = []
for s in shapes('Building'):
    p = Polygon(s.shape.points[:s.shape.parts[1] if len(s.shape.parts) > 1 else None]).buffer(0)
    if p.is_empty or p.area < 40 or line.distance(p.centroid) > config['buildingsWithin']: continue
    r = np.array(p.minimum_rotated_rectangle.exterior.coords)[:4]; a, b = r[1] - r[0], r[2] - r[1]
    if np.hypot(*a) < np.hypot(*b): a, b = b, a
    fill = min(1, p.area / max(1, np.hypot(*a) * np.hypot(*b))); homes.append((p.centroid.x - ox + 32768, oy - p.centroid.y + 32768, min(255, np.hypot(*a) * fill ** .5), min(255, np.hypot(*b) * fill ** .5), int(np.arctan2(-a[1], a[0]) % np.pi / np.pi * 255), 0))
data = np.zeros(len(homes), [('x', '<u2'), ('z', '<u2'), ('l', 'u1'), ('w', 'u1'), ('a', 'u1'), ('p', 'u1')])
for i, h in enumerate(homes): data[i] = tuple(int(v) for v in h)
(out / 'buildings.bin').write_bytes(data.tobytes()); print(len(homes), 'buildings')
json.dump({'west': west - ox, 'north': oy - north, 'cell': CELL, 'cols': cols, 'rows': rows, 'cover': {'west': mw - ox, 'north': oy - mn, 'texel': texel, 'size': size}}, open(out / 'region.json', 'w'), indent=1)
for f in sorted(out.iterdir()): print(f.name, f.stat().st_size // 1024, 'KB')
