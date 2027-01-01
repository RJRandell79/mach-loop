"""Read how the A roads really lie, from the Welsh Government's laser survey. Run by hand; the result is committed.

    pip install numpy scipy opencv-python rasterio
    python tools/prepare_cuttings.py tools/surveys/mach-loop.json path/to/cache [path/for/pictures]

The game's ground is 50 m from one height to the next, so a road drawn on it tilts and rolls with the hill. This measures the real ones in the
LiDAR (1 m, Open Government Licence), with trees and buildings taken out: every 8 m along each A road within 900 m of the route, the level of the
road and the ground at five places each side. Every second one is kept. It needs roads.bin and the course, and only downloads the parts of the
survey with a road in.

It writes cuttings.bin beside the region's files, gzipped. First, how many roads there are (uint32). Then how many places there are along each
(uint32), and where each begins, east and south, in sixteenths of a metre (int32, all the easts first). Then, for every place on every road, a
list of each of these, one after another:
    steps    int16     how far east, and then how far south, from the place before, in sixteenths of a metre. 0 for the first
    level    uint16    the height of the road, in centimetres
    sides    int8      ten lists: the ground above or below the road, in sixteenths of a metre, at SIDES metres across it
    use      uint8     how much of all this to use, from 0 for none to 255. None where a road crosses a river, as there's no bridge to carry it
"""
import gzip, json, pathlib, struct, sys
import cv2, numpy as np
from scipy import ndimage as nd

config = json.load(open(sys.argv[1])); cache = pathlib.Path(sys.argv[2]); cache.mkdir(parents=True, exist_ok=True)
pictures = pathlib.Path(sys.argv[3]) if len(sys.argv) > 3 else None
root = pathlib.Path(sys.argv[1]).resolve().parents[2]; data = root / config['region']; out = root / config['out']
ox, oy = config['origin']; TILE, A_ROAD = 1000, 3
STEP, REACH, START = 8, 900, 3000                                           # metres along, metres from the route, and how far along that flights begin
SIDES = [-15, -11, -8.5, -6.5, -5, 5, 6.5, 8.5, 11, 15]                     # the same as AT in src/terrain/cuttings.ts
LEVEL, EASE = .25, 32                                                       # the most that the road's edges differ from its middle, and metres to fade in
KEEP = 2                                                                    # places read for each one kept. Any closer together costs too much to draw
BASE = '/vsicurl/https://dmwproductionblob.blob.core.windows.net/cogs/lidar/wales_dtm_32bit_cog.tif'
tiles = {}


def survey(i, j):
    """One square km of ground, a height every metre. i and j count km east and south from the origin."""
    if (i, j) not in tiles:
        f = cache / f'dtm-{i}-{j}.npy'
        if not f.exists():
            import rasterio
            from rasterio.windows import from_bounds
            with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif', GDAL_HTTP_MAX_RETRY='4', GDAL_HTTP_RETRY_DELAY='2'), rasterio.open(BASE) as d:
                e, n = ox + i * TILE, oy - j * TILE; a = d.read(1, window=from_bounds(e, n - TILE, e + TILE, n, d.transform)); assert a.shape == (TILE, TILE) and (a != d.nodata).all(), f'the survey has gaps at {i}, {j}'
            np.save(f, a); print('downloaded', i, j, flush=True)
        tiles[i, j] = np.load(f)
    return tiles[i, j]


def height(x, z):
    """The real height anywhere, straight lines between the survey's points."""
    u, v = x - .5, z - .5; c, r = np.floor(u).astype(int), np.floor(v).astype(int); total = np.zeros(x.shape)
    for dc, dr in ((0, 0), (1, 0), (0, 1), (1, 1)):
        a, b = c + dc, r + dr; i, j = a // TILE, b // TILE; h = np.empty(x.shape)
        for k in set(zip(i.ravel(), j.ravel())): m = (i == k[0]) & (j == k[1]); h[m] = survey(*k)[b[m] - k[1] * TILE, a[m] - k[0] * TILE]
        total += h * np.abs(1 - dc - (u - c)) * np.abs(1 - dr - (v - r))
    return total


def lines():
    """The A roads in roads.bin, as tools/prepare_roads.py wrote them, without the ones up on a bridge, and where those begin and end."""
    b = (data / 'roads.bin').read_bytes(); at = 0; found, ends = [], []
    while at < len(b):
        kind, raised, n, x, z = struct.unpack_from('<BBHii', b, at); steps = np.frombuffer(b, '<i2', (n - 1) * 2, at + 12).reshape(-1, 2).astype(int); at += 12 + (n - 1) * 4
        p = np.vstack([[x, z], np.array([x, z]) + np.cumsum(steps, 0)]) / 16
        if kind == A_ROAD: (ends.extend([p[0], p[-1]]) if raised else found.append(p))
    return found, np.array(ends)


info = json.load(open(data / 'region.json'))['cover']; cover = cv2.imread(str(data / 'cover.webp'), cv2.IMREAD_COLOR)[..., 1].astype(np.float32)
water = lambda x, z: (cv2.remap(cover, ((x - info['west']) / info['texel'] - .5).astype(np.float32), ((z - info['north']) / info['texel'] - .5).astype(np.float32), cv2.INTER_LINEAR) - 128) / 2
route = np.array(json.load(open(data / 'route.json'))['points'])[START // 100:, [0, 2]]; roads, bridges = lines(); kept = []
for p in roads:
    p = p[np.r_[True, np.hypot(*np.diff(p, axis=0).T) > 1e-6]]; s = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]; n = max(1, round(s[-1] / STEP / KEEP)) * KEEP + 1
    q = np.c_[[np.interp(np.linspace(0, s[-1], n), s, p[:, k]) for k in (0, 1)]].T; near = np.nonzero(((q[:, None] - route[None]) ** 2).sum(2).min(1) < REACH ** 2)[0]
    if len(near) < 4: continue
    a, b = near[0] // KEEP * KEEP, -(-near[-1] // KEEP) * KEEP; kept.append((q[a:b + 1], a > 0, b < n - 1))

result = []
for k, (q, cut0, cut1) in enumerate(kept):
    way = np.gradient(q, axis=0); way /= np.hypot(*way.T)[:, None]; side = np.c_[-way[:, 1], way[:, 0]]; n = len(q)
    place = lambda across: (q[:, 0, None] + side[:, 0, None] * across, q[:, 1, None] + side[:, 1, None] * across)
    # The map's line isn't always down the middle of the road. Find the flattest 6 m within 3 m of it, and read the survey from there
    fine = np.arange(-6, 6.01, .5); h = height(*place(np.broadcast_to(fine, (n, len(fine))))); shifts = np.arange(-3, 3.01, .5); rough = []
    for c in shifts: part = h[:, np.abs(fine - c) <= 3]; u = np.arange(part.shape[1]) - (part.shape[1] - 1) / 2; part = part - part.mean(1, keepdims=True); rough.append((part - (part @ u / (u @ u))[:, None] * u).std(1) + .012 * abs(c))
    off = nd.gaussian_filter1d(nd.median_filter(shifts[np.argmin(rough, 0)], 9, mode='nearest'), 2, mode='nearest')[:, None]
    level = np.median(height(*place(off + np.array([-2, -1, 0, 1, 2.]))), 1); sides = height(*place(off + np.array(SIDES)))
    # Bridges are taken out of the survey too, so a road drops into whatever it crosses. Fill any dip that's over within 70 m
    filled = nd.grey_closing(level, 9, mode='nearest'); gap = nd.binary_dilation(filled - level > 1.2); level = np.where(gap, filled, level)
    level = nd.gaussian_filter1d(nd.median_filter(level, 3, mode='nearest'), 1.3, mode='nearest'); sides = nd.gaussian_filter1d(sides, .7, axis=0, mode='nearest') - level[:, None]
    sides[gap, 3:7] = 0; sides[:, 4:6] = np.clip(sides[:, 4:6], -LEVEL, LEVEL)
    # Nothing on a river, or where the road goes on to one of the game's own bridges, or where it stops and no other A road takes over
    blocked = water(*place(np.broadcast_to([-5., 0, 5], (n, 3)))).max(1) > -1
    others = np.vstack([o for m, (o, *_) in enumerate(kept) if m != k] or [np.empty((0, 2))])
    gone = lambda end, to, near: len(to) and np.hypot(*(to - q[end]).T).min() < near
    for end, rows, cut in ((0, slice(KEEP * 2 + 1), cut0), (-1, slice(-KEEP * 2 - 1, None), cut1)): blocked[rows] |= bool(cut or gone(end, bridges, 20) or not gone(end, others, 12))
    use = np.minimum(1, nd.distance_transform_edt(~blocked) * STEP / EASE) if blocked.any() else np.ones(n); use = nd.minimum_filter1d(use * use * (3 - 2 * use), KEEP * 2 - 1)
    result.append([v[::KEEP] for v in (q, level, sides, use)]); print(f'road {k + 1} of {len(kept)}: {(n - 1) * STEP / 1000:.1f} km, {gap.sum()} places filled, {(use < 1).sum()} eased out, map off by {np.abs(off).mean():.1f} m on average', flush=True)

at = [np.round(q * 16).astype(int) for q, *_ in result]; join = lambda k: np.concatenate([r[k] for r in result]); steps = np.concatenate([np.diff(a, axis=0, prepend=a[:1]) for a in at]); starts = np.array([a[0] for a in at])
body = struct.pack('<I', len(result)) + np.array([len(a) for a in at], '<u4').tobytes() + starts.T.astype('<i4').tobytes() + steps.T.astype('<i2').tobytes() + np.round(join(1) * 100).astype('<u2').tobytes()
body += np.clip(np.round(join(2) * 16), -127, 127).T.astype('i1').tobytes() + np.round(join(3) * 255).astype('u1').tobytes(); (out / 'cuttings.bin').write_bytes(gzip.compress(body, 9, mtime=0))
tilt = np.abs(join(2)[:, 5] - join(2)[:, 4]) / 10 * 100; wave = np.concatenate([r[1] - nd.gaussian_filter1d(r[1], 48 / STEP / KEEP, mode='nearest') for r in result]); banks = join(2)
print(f'{len(steps)} places on {len(steps) * STEP * KEEP / 1000:.0f} km. cuttings.bin', (out / 'cuttings.bin').stat().st_size // 1024, 'KB'); print(f'sideways tilt {np.median(tilt):.1f}%, nine tenths under {np.quantile(tilt, .9):.1f}%. Waves of {wave.std():.2f} m. A bank of over 1 m within 11 m at {(banks[:, 1:-1].max(1) > 1).mean():.0%}, a drop at {(banks[:, 1:-1].min(1) < -1).mean():.0%}')
if pictures:
    pictures.mkdir(parents=True, exist_ok=True); rows = [np.clip(128 + np.c_[r[2][:, :5], np.zeros(len(r[1])), r[2][:, 5:]] * 20, 0, 255).astype(np.uint8) for r in result]
    for k, r in enumerate(rows): cv2.imwrite(str(pictures / f'road{k + 1}.png'), cv2.resize(r, None, fx=12, fy=1, interpolation=cv2.INTER_NEAREST))
