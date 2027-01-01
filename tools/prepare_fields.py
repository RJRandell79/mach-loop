"""Give each real field its own shade, and find the gravel bars on the rivers, in a satellite picture. Run by hand; the result is committed.

    pip install numpy scipy opencv-python rasterio
    python tools/prepare_fields.py tools/surveys/mach-loop.json path/to/cache [path/for/pictures]

Run this after tools/prepare_survey.py, with the same cache. That finds the fields, and gives each a made-up number, in owners.webp. This
writes owners.webp again with these in place of the numbers:
    0 to 225    how pale a field was, from lush to freshly cut. It's how much red light it reflected: the average over the whole field,
                keeping 10 m in from its edges, so each has only one number
    255         bare gravel beside a river

The pictures are Copernicus Sentinel-2, 10 m, and show one day: "scene" in the settings. Only the part needed is downloaded. They aren't in
the game, or committed. The notice "Contains modified Copernicus Sentinel data 2023" must be shown, with the year of the scene.

Invented fields have no real shade. Theirs are the made-up numbers, bent so that they're spread like the real ones. SPREAD in
src/terrain/fields.ts is the same sum, because a field on the edge of the surveyed country is drawn partly from each.
"""
import gzip, json, pathlib, struct, sys
import cv2, numpy as np
from scipy import ndimage as nd

config = json.load(open(sys.argv[1])); cache = pathlib.Path(sys.argv[2]); cache.mkdir(parents=True, exist_ok=True)
pictures = pathlib.Path(sys.argv[3]) if len(sys.argv) > 3 else None
root = pathlib.Path(sys.argv[1]).resolve().parents[2]; data = root / config['region']; out = root / config['out']
ox, oy = config['origin']; WEST, NORTH = config['corner'][0] - ox, oy - config['corner'][1]; TILE, TEXEL, PAD = 1000, 4, 3
MOST, GRAVEL = 225, 255                                                     # the palest field, and a bar
spread = lambda u: .46 * u ** .65 + .54 * u ** 7                             # the same sum as SPREAD in src/terrain/fields.ts
tiles = sorted(((i, int(j)) for j, runs in config['rows'].items() for a, b in runs for i in range(a, b + 1)), key=lambda t: (t[1], t[0]))
numbered = cache / 'owners-numbers.webp'
if not numbered.exists(): sys.exit(f'{numbered} is missing. Run tools/prepare_survey.py first, which leaves the made-up numbers there')


def sheet(name):
    """A picture of all the tiles, 16 to a row, as one map with a texel every 4 m, and -1 where there's no tile."""
    a = cv2.imread(str(name), cv2.IMREAD_GRAYSCALE); SIDE = TILE // TEXEL; whole = np.full((rows * SIDE, cols * SIDE), -1, np.int16)
    for k, (i, j) in enumerate(tiles):
        r, c = k // 16 * 256 + PAD, k % 16 * 256 + PAD; whole[(j - top) * SIDE:(j - top + 1) * SIDE, (i - left) * SIDE:(i - left + 1) * SIDE] = a[r:r + SIDE, c:c + SIDE]
    return whole


left, top = np.min(tiles, 0); cols, rows = np.max(tiles, 0) - (left, top) + 1; x0, z0 = WEST + left * TILE, NORTH + top * TILE
numbers = sheet(numbered); edge = sheet(data / 'fields.webp') * (42 / 255); inside = numbers >= 0; H, W = numbers.shape
X, Z = np.meshgrid((x0 + (np.arange(W) + .5) * TEXEL).astype(np.float32), (z0 + (np.arange(H) + .5) * TEXEL).astype(np.float32))

# ── The satellite picture, laid on the same grid ──
BASE = 'https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/'


def band(name):
    """How much light of one colour comes back from each texel, from 0 to 1."""
    f = cache / f"{config['scene'].split('/')[-1]}-{name}.npz"
    import rasterio
    from rasterio.warp import transform, transform_bounds
    from rasterio.windows import from_bounds
    if not f.exists():
        with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', GDAL_HTTP_MAX_RETRY='4', GDAL_HTTP_RETRY_DELAY='2'), rasterio.open(f"/vsicurl/{BASE}{config['scene']}/{name}.tif") as d:
            box = transform_bounds('EPSG:27700', d.crs, x0 + ox, oy - z0 - H * TEXEL, x0 + W * TEXEL + ox, oy - z0); w = from_bounds(box[0] - 200, box[1] - 200, box[2] + 200, box[3] + 200, d.transform).round_offsets().round_lengths()
            np.savez(f, light=d.read(1, window=w), at=np.array(d.window_transform(w))[:6], crs=d.crs.to_epsg())
    got = np.load(f); at = got['at']
    if band.at is None:                                                     # the two grids are at a slight angle. Every 200 m is enough to know how they lie
        few = [np.linspace(0, v - 1, v // 50 + 1) for v in (H, W)]; r, c = np.meshgrid(*few, indexing='ij'); e, n = transform('EPSG:27700', f"EPSG:{got['crs']}", (x0 + ox + (c + .5) * TEXEL).ravel(), (oy - z0 - (r + .5) * TEXEL).ravel())
        fine = np.meshgrid(*(np.linspace(0, len(f) - 1, v).astype(np.float32) for f, v in ((few[1], W), (few[0], H)))); band.at = [cv2.remap(np.reshape(v, r.shape).astype(np.float32), *fine, cv2.INTER_LINEAR) for v in ((np.array(e) - at[2]) / at[0] - .5, (np.array(n) - at[5]) / at[4] - .5)]
    return cv2.remap(got['light'].astype(np.float32), *band.at, cv2.INTER_LINEAR) / 10000


band.at = None; red, near = band('B04'), band('B08'); green = (near - red) / np.maximum(near + red, .001)

# ── What the game's map has ──
info = json.load(open(data / 'region.json'))['cover']; cover = cv2.imread(str(data / 'cover.webp'), cv2.IMREAD_COLOR).astype(np.float32)
at = [((v - info[k]) / info['texel'] - .5).astype(np.float32) for v, k in ((X, 'west'), (Z, 'north'))]; road, water, wood = ((cv2.remap(cover[..., k], *at, cv2.INTER_LINEAR) - 128) / 2 for k in range(3))   # metres inside
b = np.fromfile(data / 'buildings.bin', np.uint8).reshape(-1, 8).astype(float); blocks = np.zeros((H, W), np.uint8)
for x, z, l, w, t in np.c_[b[:, 0] + b[:, 1] * 256 - 32768, b[:, 2] + b[:, 3] * 256 - 32768, b[:, 4:7]]:
    t *= np.pi / 255; c, s = np.cos(t), np.sin(t); p = [[x + l / 2 * i * c + w / 2 * j * s - x0, z - l / 2 * i * s + w / 2 * j * c - z0] for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    cv2.fillPoly(blocks, [np.round(np.array(p) / TEXEL * 16).astype(np.int32)], 1, cv2.LINE_8, 4)
built = nd.distance_transform_edt(blocks == 0) * TEXEL < 12

# ── Gravel: bare, touching the river, and grey. Ploughed soil is redder, and a caravan park isn't beside anything wide enough to be a river ──
bare = (red > .06) & (green < .35) & inside & (road < -44) & ~built; patch, n = nd.label(bare, np.ones((3, 3))); away = nd.distance_transform_edt(~(water > 3)) * TEXEL
numbers_ = np.arange(1, n + 1); size = np.bincount(patch.ravel(), minlength=n + 1)[1:] * TEXEL ** 2; soil = nd.mean(red / np.maximum(band('B03'), .001), patch, numbers_); near_ = nd.minimum(-water, patch, numbers_) < 8; far = nd.median(away, patch, numbers_)
bars = [k for k in numbers_ if size[k - 1] >= 300 and near_[k - 1] and soil[k - 1] < 1.2 and far[k - 1] < 80]; gravel = np.isin(patch, bars)
# The picture blurs the water into the bar, so the strip between the two counts as gravel, and so does a little under the water
close = nd.distance_transform_edt(~gravel) * TEXEL; wet = water > 0; both = cv2.morphologyEx((gravel | wet).astype(np.uint8), cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7))) > 0
bed = gravel | (both & (close <= 12))

# ── Each field: every piece of ground with one number ──
field = np.zeros((H, W), np.int32); n = 0
for v in range(256): lab, k = nd.label(numbers == v); field[lab > 0] = lab[lab > 0] + n; n += k
ok = inside & (water < -6) & (road < -44) & (wood < -4) & ~built & (close > 14); shade = np.full(n + 1, np.nan)
for keep in (10, 6, 2, -1):                                                 # a small field has no middle, so go nearer to its edges
    m = ok & (edge > keep); area = np.bincount(field[m], minlength=n + 1); use = np.isnan(shade) & (area >= 6); shade[use] = (np.bincount(field[m], red[m], n + 1) / np.maximum(area, 1))[use]
    if keep == 10: middle = area * TEXEL ** 2
pale = lambda v: np.clip((v - .018) / .067, 0, 1) ** .8 * MOST
real = pale(shade).astype(np.float32); value = real[field]; value = value[tuple(nd.distance_transform_edt(np.isnan(value), return_distances=False, return_indices=True))]      # roads, rivers, woods and yards: like whatever's beside them

# ── The invented fields, from src/terrain/fields.ts, that reach in from outside ──
FIELDS, A, B = 24, .0056, .0021; fract = lambda v: v - np.floor(v); body = gzip.decompress((data / 'survey.bin').read_bytes()); count = struct.unpack('<2I', body[:8]); cells = np.frombuffer(body, '<i2', count[1] * 2, 20 + count[0] * 8).reshape(2, -1).astype(int); kept = (cells[0] + 1000) * 4096 + cells[1] + 1000


def h21(x, y):
    a, b = fract(np.asarray(x) * .1031), fract(np.asarray(y) * .1031); d = a * (b + 33.33) + b * (a + 33.33) + a * (a + 33.33)
    return fract((a + d + b + d) * (a + d))


def invented(x, z):
    """The column and row of the field each place is in."""
    u, v, T = x * A + z * B, z * A - x * B, 2 * np.pi / FIELDS
    p = u + (np.sin(v * T * 5) + .6 * np.sin(v * T * 13 + u * T * 3)) * .07; q = v + (np.sin(u * T * 4 + 1) + .6 * np.sin(u * T * 11 - v * T * 2)) * .07
    i, j = np.floor(p), np.floor(q); first = np.full(p.shape, 9.); ci, cj = i.copy(), j.copy()
    for y in (-1, 0, 1):
        for x1 in (-1, 0, 1):
            c, r = (i + x1) % FIELDS, (j + y) % FIELDS; dx, dy = np.abs(x1 + .15 + .7 * h21(c, r) - (p - i)), np.abs(y + .15 + .7 * h21(c + 31.7, r + 31.7) - (q - j))
            d = np.maximum(dx, dy) * .6 + np.hypot(dx, dy) * .4; less = d < first; first = np.where(less, d, first); ci = np.where(less, i + x1, ci); cj = np.where(less, j + y, cj)
    return ci.astype(int), cj.astype(int)


SIDE = TILE // TEXEL; madeup = np.zeros((H, W), bool)
for i, j in tiles:
    at = slice((j - top) * SIDE, (j - top + 1) * SIDE), slice((i - left) * SIDE, (i - left + 1) * SIDE); ci, cj = invented(X[at].astype(float), Z[at].astype(float)); old = np.isin((ci + 1000) * 4096 + cj + 1000, kept)
    madeup[at] = old; value[at] = np.where(old, spread(h21(ci % FIELDS + 7.3, cj % FIELDS + 7.3)) * MOST, value[at])

# ── Out again, a tile at a time ──
value[bed] = GRAVEL; whole = np.pad(value, PAD, mode='edge'); atlas = np.zeros((-(-len(tiles) // 16) * 256, 16 * 256), np.uint8)
for k, (i, j) in enumerate(tiles): r, c = (j - top) * SIDE, (i - left) * SIDE; atlas[k // 16 * 256:(k // 16 + 1) * 256, k % 16 * 256:(k % 16 + 1) * 256] = np.clip(np.round(whole[r:r + 256, c:c + 256]), 0, 255)
cv2.imwrite(str(out / 'owners.webp'), np.dstack([atlas] * 3), [cv2.IMWRITE_WEBP_QUALITY, 101]); print('owners.webp', (out / 'owners.webp').stat().st_size // 1024, 'KB')

# ── What was found ──
wild = cv2.imread(str(data / 'wild.webp'), cv2.IMREAD_GRAYSCALE); rough = np.ones((H, W), np.float32)
for k, (i, j) in enumerate(tiles): r, c = k // 16 * 68 + 2, k % 16 * 68 + 2; rough[(j - top) * SIDE:(j - top + 1) * SIDE, (i - left) * SIDE:(i - left + 1) * SIDE] = cv2.resize(wild[r:r + 64, c:c + 64], (SIDE, SIDE)) / 255
m = ok & (edge > 10) & ~madeup; area = np.bincount(field[m], minlength=len(real)); pasture = (area > 40) & (np.bincount(field[m], rough[m], len(real)) / np.maximum(area, 1) < .2); order = np.argsort(real[pasture]); share = np.cumsum(area[pasture][order]) / area[pasture].sum(); tenths = np.linspace(.1, .9, 9)
print(f'{pasture.sum()} pasture fields, {area[pasture].sum() * TEXEL ** 2 / 1e6:.1f} square km. Tenths of their area, from lush to cut: {np.interp(tenths, share, real[pasture][order]).round().astype(int).tolist()}'); print(f'   and of the invented ones: {(spread(tenths) * MOST).round().astype(int).tolist()}')
land = gravel & ~wet; print(f'{len(bars)} gravel bars, {gravel.sum() * TEXEL ** 2 / 1e4:.1f} ha, {land.sum() / gravel.sum():.0%} of it on what the map calls land')
for k in sorted(bars, key=lambda k: -size[k - 1])[:12]: r, c = nd.center_of_mass(patch == k); print(f'   {size[k - 1] / 1e4:.2f} ha at {x0 + c * TEXEL:.0f}, {z0 + r * TEXEL:.0f}')
if pictures:
    pictures.mkdir(parents=True, exist_ok=True); look = (np.dstack([band('B02'), band('B03'), red]) * 1600).clip(0, 255).astype(np.uint8); cv2.imwrite(str(pictures / 'satellite.png'), look)
    for m, colour in ((wet, (255, 140, 0)), (gravel, (0, 0, 255)), (edge < 1.5, (0, 220, 255))): look[m & (nd.uniform_filter(m.astype(np.float32), 3) < .99)] = colour
    look[~inside] //= 3; cv2.imwrite(str(pictures / 'fields.png'), look)
