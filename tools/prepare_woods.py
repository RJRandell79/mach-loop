"""Find out what really stands in the mapped woods: clearings, edges, heights and kinds of tree. Run by hand; the result is committed.

    pip install numpy scipy opencv-python rasterio shapely
    python tools/prepare_woods.py tools/regions/mach-loop.json path/to/cache [path/for/pictures]

Run prepare_region.py first, because this starts from its map of woods, and doesn't change it. It uses two more sources, both under the
Open Government Licence, and keeps what it downloads in the cache folder. Behind a proxy, set CURL_CA_BUNDLE.

    Welsh Government LiDAR, 1 m       where the trees stand and how tall they are. Flown here in January and March 2022
    National Forest Inventory 2020    conifer or broadleaf. The Welsh Government's copy, geonode:nfi_wales_2020 on datamap.gov.wales

It writes two pictures beside the region's other files, without loss:
    clearings.webp   grey, on the same 16 m grid as cover.webp. Metres from the edge of a clearing, like the woods in cover.webp: 128 is the
                     edge, two steps to the metre, less in the clearing. It stops at 16 m either way, so most of it is one flat grey.
                     A place has trees if it's in a wood there and not in a clearing here
    trees.webp       32 m grid. Green: how tall the trees are, in metres. Blue: 0 where there's no wood, or 1 for conifers to 6 for broadleaves.
                     Where the inventory doesn't say which, it's the same as the nearest wood where it does

A clearing is a mapped wood without standing trees. The survey can't say what grows there now, and neither does this.
"""
import json, pathlib, sys, threading, urllib.parse, urllib.request, warnings
from concurrent.futures import ThreadPoolExecutor
import cv2, numpy as np
from scipy.ndimage import distance_transform_edt
from shapely.geometry import shape

config = json.load(open(sys.argv[1])); cache = pathlib.Path(sys.argv[2]); cache.mkdir(parents=True, exist_ok=True)
pictures = pathlib.Path(sys.argv[3]) if len(sys.argv) > 3 else None
out = pathlib.Path(sys.argv[1]).resolve().parents[2] / config['out']
west, north = config['cover']['northWest']; TEXEL, SIZE = config['cover']['texel'], config['cover']['size']
UP, FINE = 4, TEXEL // 4                    # the sums are done on a grid of 4 m
BLOCK, ROUND = 64, 2                        # texels to a block, and how many more to read on each side
TALL, GAP, ALONE, LIMIT = 3, 6, 6, 16       # metres: what counts as standing, gaps to ignore, clumps to ignore, and how far distances go
NONE = 255

mapped = cv2.imread(str(out / 'cover.webp'), cv2.IMREAD_UNCHANGED)[..., 2].astype(np.float32)               # cv2 puts red last
fine = lambda m: cv2.resize(m, (SIZE * UP, SIZE * UP), interpolation=cv2.INTER_LINEAR)
round_ = lambda r: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))

# ── What stands there ──
BASE = '/vsicurl/https://dmwproductionblob.blob.core.windows.net/cogs/lidar/wales_'; here = threading.local()


def read(kind, e, n, side):
    import rasterio
    from rasterio.windows import from_bounds
    if not hasattr(here, kind): setattr(here, kind, rasterio.open(f'{BASE}{kind}_32bit_cog.tif'))
    d = getattr(here, kind); a = d.read(1, window=from_bounds(e, n - side, e + side, n, d.transform)); assert a.shape == (side, side)
    return np.where(a == d.nodata, np.nan, a)


def block(at):
    """One block of canopy as 4 m squares: whether trees stand there, 255 where there's no survey, and the top of the tallest."""
    r, c = at; f = cache / f'canopy-{r}-{c}.npy'; edge, side = ROUND * TEXEL, (BLOCK + 2 * ROUND) * TEXEL
    if not f.exists():
        e, n = west + c * BLOCK * TEXEL - edge, north - r * BLOCK * TEXEL + edge; high = read('dsm', e, n, side) - read('dtm', e, n, side)
        np.save(f, np.where(np.isnan(high), NONE, np.round(np.clip(np.nan_to_num(high), 0, 60) * 4)).astype(np.uint8))         # quarter metres
    high = np.load(f); gone = high == NONE; high = np.where(gone, 0, high)
    # Bare branches let the laser through, so a wood in winter is full of holes. Anything narrower than 12 m isn't a clearing
    trees = cv2.morphologyEx((high > TALL * 4).astype(np.uint8), cv2.MORPH_CLOSE, round_(GAP))
    # Nor is a clump narrower than that a wood, unless it's at the edge of one: many of the map's woods are only a belt of trees
    x, y = (((np.arange(side) + .5 + k * BLOCK * TEXEL - edge) / TEXEL - .5).astype(np.float32) for k in (c, r)); outside = cv2.remap(mapped, *np.meshgrid(x, y), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE) <= 128
    trees = cv2.morphologyEx(trees | outside, cv2.MORPH_OPEN, round_(ALONE))
    square = lambda a: a.reshape(side // FINE, FINE, side // FINE, FINE); cut = slice(ROUND * UP, -ROUND * UP)
    return at, np.where(square(gone).any((1, 3)), NONE, square(trees).mean((1, 3)) >= .5).astype(np.uint8)[cut, cut], square(high).max((1, 3))[cut, cut]


stands = np.ones((SIZE * UP, SIZE * UP), np.uint8); top = np.zeros_like(stands); B = BLOCK * UP
blocks = [(r, c) for r in range(SIZE // BLOCK) for c in range(SIZE // BLOCK) if mapped[r * BLOCK:(r + 1) * BLOCK, c * BLOCK:(c + 1) * BLOCK].max() > 120]
import rasterio
with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif', GDAL_HTTP_MAX_RETRY='4', GDAL_HTTP_RETRY_DELAY='2'), ThreadPoolExecutor(8) as pool:
    for k, ((r, c), s, t) in enumerate(pool.map(block, blocks)):
        stands[r * B:(r + 1) * B, c * B:(c + 1) * B] = s; top[r * B:(r + 1) * B, c * B:(c + 1) * B] = t
        if k % 100 == 0: print(f'{k} of {len(blocks)} blocks', flush=True)
inside = fine(mapped) > 128; unknown = stands == NONE; stands = stands > 0                                   # where there's no survey, the map is right
clear = inside & ~stands; print(f'mapped wood {inside.sum() * FINE ** 2 / 1e6:.1f} km², of which {clear.sum() / inside.sum():.1%} is open and {(unknown & inside).sum() / inside.sum():.1%} has no survey')
metres = lambda m: np.where(m, distance_transform_edt(m), -distance_transform_edt(~m)).astype(np.float32) * FINE
shrink = lambda m, n=SIZE: cv2.resize(m, (n, n), interpolation=cv2.INTER_AREA)
# The map draws a wood's outline, and the survey cuts into it. Where they agree, nothing moves
inner, cleared = (mapped - 128) / 2, shrink(metres(stands | ~inside)); grey = np.where(cleared < inner - .6, np.round(np.clip(cleared, -LIMIT, LIMIT)) * 2, LIMIT * 2) + 128
grey = grey.astype(np.uint8); standing = np.minimum(inner, (grey - 128.) / 2)

# ── How tall. The middle one of the crowns in each 32 m, and the nearest known height where there isn't one ──
HALF = SIZE // 2; per = 2 * UP
crowns = np.where(inside & stands & ~unknown & (top > TALL * 4), top / 4, np.nan).astype(np.float32).reshape(HALF, per, HALF, per).transpose(0, 2, 1, 3).reshape(HALF, HALF, -1)
warnings.simplefilter('ignore', RuntimeWarning); tall = np.nanmedian(crowns, axis=2); near = distance_transform_edt(np.isnan(tall), return_distances=False, return_indices=True)
close = shrink(standing.astype(np.float32), HALF) > -24; green = np.where(close, np.round(tall[tuple(near)] / 2) * 2, 0).astype(np.uint8)       # to 2 m, and nothing where nobody will look

# ── Conifer or broadleaf ──
inventory = cache / 'nfi.json'
if not inventory.exists():
    box = f'{west},{north - SIZE * TEXEL},{west + SIZE * TEXEL},{north},EPSG:27700'
    inventory.write_bytes(urllib.request.urlopen('https://datamap.gov.wales/geoserver/ows?' + urllib.parse.urlencode({'service': 'WFS', 'version': '2.0.0', 'request': 'GetFeature', 'typeNames': 'geonode:nfi_wales_2020', 'outputFormat': 'application/json', 'srsName': 'EPSG:27700', 'bbox': box}), timeout=300).read())
SAYS = {'Conifer': 0, 'Mixed mainly conifer': 64, 'Mixed mainly broadleaved': 192, 'Broadleaved': 254, 'Coppice': 254}
kind = np.full((SIZE * UP, SIZE * UP), NONE, np.uint8); types = {}
found = json.load(open(inventory))['features']
for n, name in enumerate(sorted({f['properties']['ift_ioa_en'] for f in found})): types[name] = n
which = np.full_like(kind, NONE)
for f in sorted(found, key=lambda f: -f['properties']['area_ha']):                                           # small ones last, as some lie inside others
    name = f['properties']['ift_ioa_en']; g = shape(f['geometry'])
    for p in getattr(g, 'geoms', [g]):
        rings = [np.round((np.array(r.coords)[:, :2] - (west, north)) * (1, -1) / FINE * 16).astype(np.int32) for r in (p.exterior, *p.interiors)]
        cv2.fillPoly(kind, rings, SAYS.get(name, NONE), cv2.LINE_8, 4); cv2.fillPoly(which, rings, types[name], cv2.LINE_8, 4)
wood = inside & stands; answered = kind != NONE
print(f'the inventory says what stands in {(answered & wood).sum() / wood.sum():.1%} of it. The rest:')
for name, n in types.items():
    if name not in SAYS and (k := ((which == n) & wood).sum() / wood.sum()) > .002: print(f'   {name} {k:.1%}')
print(f'   not in the inventory {((which == NONE) & wood).sum() / wood.sum():.1%}')
share = shrink(answered.astype(np.float32), HALF); says = np.where(share > 0, shrink(np.where(answered, kind, 0).astype(np.float32), HALF) / np.maximum(share, 1e-6), np.nan)
near = distance_transform_edt(np.isnan(says), return_distances=False, return_indices=True); blue = np.where(shrink(mapped, HALF) > 128 - 2 * 40, np.round(says[tuple(near)] / 254 * 5) + 1, 0).astype(np.uint8)

for name, picture in (('clearings', cv2.merge([grey] * 3)), ('trees', np.dstack([blue, green, 0 * green]))):
    cv2.imwrite(str(out / f'{name}.webp'), picture, [cv2.IMWRITE_WEBP_QUALITY, 101]); print(f'{name}.webp', (out / f'{name}.webp').stat().st_size // 1024, 'KB')
if pictures:
    pictures.mkdir(parents=True, exist_ok=True); big = lambda a: cv2.resize(a, (SIZE, SIZE), interpolation=cv2.INTER_NEAREST).astype(float); leaf = (big(blue) - 1) / 5 * 255
    look = np.where((standing > 0)[..., None], np.dstack([30 + leaf * .1, 90 + leaf * .4, 30 + leaf * .75]) * (.5 + big(green)[..., None] / 40), np.where((inner > 0)[..., None], (235, 200, 245), 245))
    cv2.imwrite(str(pictures / 'woods.png'), look.clip(0, 255).astype(np.uint8))
