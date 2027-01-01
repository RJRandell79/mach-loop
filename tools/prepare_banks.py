"""Find the low growth along the rivers in the Welsh Government's laser survey. Run by hand; the result is committed.

    pip install numpy scipy opencv-python rasterio
    python tools/prepare_banks.py tools/surveys/mach-loop.json path/to/cache [path/for/pictures]

Run it after tools/prepare_survey.py, which only keeps what's over 1.3 m, and tools/prepare_fields.py, which finds the gravel bars. This looks for brambles, rushes and young willow from 0.5 to 1.3 m,
within 10 m of the water on the game's map, in the same survey (LiDAR at 1 m, Open Government Licence). One bush stands for about 3 m
of growth, closer together in some places than others. The survey can't say what any of it is. Nothing is planted on a gravel bar, because the
satellite picture, which is newer than the survey, shows nothing green there.

It writes banks.bin beside the region's files, gzipped: how many there are (uint32), then a list of each of these, one after another:
    tile     uint8     which tile it's in, as survey.bin counts them
    x, z     uint16    tenths of a metre from the top left of the tile
    tall     uint8     fiftieths of a metre
    wide     uint8     fiftieths of a metre, from the middle to the edge of its leaves
"""
import gzip, json, pathlib, struct, sys
import cv2, numpy as np

config = json.load(open(sys.argv[1])); cache = pathlib.Path(sys.argv[2]); cache.mkdir(parents=True, exist_ok=True)
pictures = pathlib.Path(sys.argv[3]) if len(sys.argv) > 3 else None
root = pathlib.Path(sys.argv[1]).resolve().parents[2]; data = root / config['region']; out = root / config['out']
ox, oy = config['origin']; WEST, NORTH, TILE = config['corner'][0] - ox, oy - config['corner'][1], 1000
REACH, LOW, HIGH, APART = 10, .5, 1.3, (2, 4.6)                             # metres from the water, from the ground, and from each other
tiles = sorted(((i, int(j)) for j, runs in config['rows'].items() for a, b in runs for i in range(a, b + 1)), key=lambda t: (t[1], t[0]))
round_ = lambda r: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1)); grown = lambda m, r: cv2.dilate(m.astype(np.uint8), round_(r)) > 0
info = json.load(open(data / 'region.json'))['cover']; cover = cv2.imread(str(data / 'cover.webp'), cv2.IMREAD_COLOR).astype(np.float32); b = np.fromfile(data / 'buildings.bin', np.uint8).reshape(-1, 8).astype(float)
houses = np.c_[b[:, 0] + b[:, 1] * 256 - 32768, b[:, 2] + b[:, 3] * 256 - 32768, b[:, 4:7]]
BASE = '/vsicurl/https://dmwproductionblob.blob.core.windows.net/cogs/lidar/wales_'


def survey(kind, x0, z0):
    f = cache / f'{kind}{x0}{z0:+d}-{TILE}.npy'
    if not f.exists():
        import rasterio
        from rasterio.windows import from_bounds
        with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif', GDAL_HTTP_MAX_RETRY='4', GDAL_HTTP_RETRY_DELAY='2'), rasterio.open(f'{BASE}{kind}_32bit_cog.tif') as d:
            a = d.read(1, window=from_bounds(x0 + ox, oy - z0 - TILE, x0 + TILE + ox, oy - z0, d.transform)); assert a.shape == (TILE, TILE) and (a != d.nodata).all(), f'the survey has gaps at {x0}, {z0}'
        np.save(f, a)
    return np.load(f)


# ── What's already planted, from survey.bin. src/terrain/survey.ts describes it ──
body = gzip.decompress((data / 'survey.bin').read_bytes()); at = 20; n, cells, rows, steps, trees = struct.unpack('<5I', body[:20])


def take(kind, shape):
    global at
    a = np.frombuffer(body, kind, int(np.prod(shape)), at).reshape(shape).astype(int); at += a.size * np.dtype(kind).itemsize
    return a


table, _, heads, spots, moves, heights, _ = take('<i2', (4, n)), take('<i2', (2, cells)), take('<u2', (3, rows)), take('<u2', (2, trees)), take('i1', (2, steps)), take('u1', (steps,)), take('u1', (3, trees))
assert [tuple(t) for t in table[:2].T] == tiles, 'survey.bin has other tiles in it'
shades = cv2.imread(str(data / 'owners.webp'), cv2.IMREAD_GRAYSCALE); found, r, k, p, strip, covered = [], 0, 0, 0, 0, 0
for tile, (i, j) in enumerate(tiles):
    planted = np.zeros((TILE, TILE), np.uint8)
    for head in heads[:, r:r + table[2, tile]].T: q = np.r_[[[0, 0]], np.cumsum(moves[:, k:k + head[2]].T, 0)] + head[:2]; cv2.polylines(planted, [np.round(q * 1.6).astype(np.int32)], False, 1, 1, cv2.LINE_8, 4); k += head[2]
    for x, z in spots[:, p:p + table[3, tile]].T // 10: planted[min(z, 999), min(x, 999)] = 1
    r += table[2, tile]; p += table[3, tile]
    x0, z0 = WEST + i * TILE, NORTH + j * TILE; X, Z = np.arange(TILE) + .5 + x0, np.arange(TILE) + .5 + z0
    grid = np.meshgrid(((X - info['west']) / info['texel'] - .5).astype(np.float32), ((Z - info['north']) / info['texel'] - .5).astype(np.float32)); roads, water, woods = ((cv2.remap(cover[..., c], *grid, cv2.INTER_LINEAR) - 128) / 2 for c in range(3))
    # Ditches are too narrow to show any water, so they have no banks. The same sum as in the ground shader, about
    beside = (water > -REACH) & (water < -1.5) & grown(water > 2, REACH + 3)
    if not beside.any(): continue
    # 250 texels of 4 m to a tile, with 3 on each side that belong to its neighbours
    gravel = cv2.resize((shades[tile // 16 * 256 + 3:tile // 16 * 256 + 253, tile % 16 * 256 + 3:tile % 16 * 256 + 253] == 255).astype(np.uint8), (TILE, TILE), interpolation=cv2.INTER_NEAREST)
    mapped = np.zeros((TILE, TILE), np.uint8)
    for x, z, l, w, t in houses:
        if -100 < x - x0 < TILE + 100 and -100 < z - z0 < TILE + 100:
            t *= np.pi / 255; c, s = np.cos(t), np.sin(t); q = [[x - x0 + l / 2 * a * c + w / 2 * e * s, z - z0 - l / 2 * a * s + w / 2 * e * c] for a, e in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; cv2.fillPoly(mapped, [np.round(np.array(q) * 16).astype(np.int32)], 1, cv2.LINE_8, 4)
    high = np.clip(survey('dsm', x0, z0) - survey('dtm', x0, z0), 0, 60); tall = cv2.dilate(high, np.ones((3, 3))); soft = cv2.GaussianBlur(high, (0, 0), .8)
    open_ = beside & (woods < -2) & (roads < -42) & ~grown(mapped, 4) & ~grown(planted, 1) & ~grown(gravel, 2); strip += open_.sum(); low = open_ & (high >= LOW) & (high <= HIGH) & (tall <= 3); covered += low.sum()
    a, c = np.nonzero(low); near = {}
    for m in np.argsort(-soft[a, c], kind='stable'):
        x, z = c[m] + .5, a[m] + .5; cell = (int(x // 5), int(z // 5)); apart = APART[0] + (APART[1] - APART[0]) * (np.sin(x * 12.9898 + z * 78.233) * 43758.5453 % 1) ** 1.5
        if any(np.hypot(x - u, z - v) < apart for g in (-1, 0, 1) for h in (-1, 0, 1) for u, v in near.get((cell[0] + g, cell[1] + h), ())): continue
        about = (high[max(0, a[m] - 1):a[m] + 2, max(0, c[m] - 1):c[m] + 2] > .35).sum()
        if about < 4: continue                                              # anything thinner is as likely to be a fence
        near.setdefault(cell, []).append((x, z)); found.append((tile, round(x * 10), round(z * 10), round(float(high[a[m], c[m]]) * 50), round((.5 + .1 * min(9, int(about))) * 50)))
    print(f'tile {i}, {j}: {len(found)} so far', flush=True)
    if pictures:
        pictures.mkdir(parents=True, exist_ok=True); look = np.dstack([np.clip(high * 60, 0, 255)] * 3).astype(np.uint8); look[water > 0] = (150, 70, 10)
        for t, x, z, *_ in found:
            if t == tile: cv2.circle(look, (x // 10, z // 10), 1, (80, 255, 255), -1)
        cv2.imwrite(str(pictures / f'banks{i}{j:+d}.png'), look)

a = np.array(found); body = struct.pack('<I', len(a)) + b''.join(a[:, k].astype(t).tobytes() for k, t in enumerate(('u1', '<u2', '<u2', 'u1', 'u1'))); (out / 'banks.bin').write_bytes(gzip.compress(body, 9, mtime=0))
print(f'{len(a)} bushes from {a[:, 3].min() / 50:.1f} to {a[:, 3].max() / 50:.1f} m tall. Growth this low covers {covered / strip:.1%} of the open ground beside the water. banks.bin', (out / 'banks.bin').stat().st_size // 1024, 'KB')
