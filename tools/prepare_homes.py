"""Find every house and barn near the route in the Welsh Government's laser survey. Run by hand; the result is committed.

    pip install numpy scipy opencv-python rasterio
    python tools/prepare_homes.py tools/surveys/mach-loop.json path/to/cache [path/for/pictures]

The map (buildings.bin, from tools/prepare_region.py) only has the outline of each block of buildings, so a street of terraces is one big box.
The survey, LiDAR at 1 m under the Open Government Licence, shows each roof. Wherever the map has a building, this looks up to 90 m round
it for things that stand clear of the ground and are made of flat slopes, which trees aren't, and fits a rectangle, a height to the eaves
and a ridge to each. Long rows on a slope are cut into shorter ones that step down it.

It writes homes.bin beside the region's files, 10 bytes for each:
    x, z      uint16   half metres, from 32768 half metres west and north of the region's origin
    long      uint8    half metres along the ridge
    wide      uint8    quarter metres across it
    turn      uint8    256ths of half a turn, the way buildings.bin has it
    eaves     uint8    tenths of a metre above the ground
    rise      uint8    from the eaves to the ridge, in tenths of a metre
    kind      uint8    0 house, 1 big shed or works, 2 outbuilding

Heights above the ground come from the survey, but the game stands them on its own ground.
"""
import json, os, pathlib, sys
import cv2, numpy as np
from scipy import ndimage as nd

config = json.load(open(sys.argv[1])); cache = pathlib.Path(sys.argv[2]); cache.mkdir(parents=True, exist_ok=True)
pictures = pathlib.Path(sys.argv[3]) if len(sys.argv) > 3 else None
data = pathlib.Path(sys.argv[1]).resolve().parents[2] / config['region']
ox, oy = config['origin']; TILE, MARGIN, NEAR = 1000, 60, 90
b = np.fromfile(data / 'buildings.bin', np.uint8).reshape(-1, 8).astype(float)
blocks = np.c_[b[:, 0] + b[:, 1] * 256 - 32768, b[:, 2] + b[:, 3] * 256 - 32768, b[:, 4:7]]
BASE = '/vsicurl/https://dmwproductionblob.blob.core.windows.net/cogs/lidar/wales_'


def corners(x, z, l, w, turn):
    u = np.array([np.cos(turn), -np.sin(turn)]) * l / 2; v = np.array([np.sin(turn), np.cos(turn)]) * w / 2
    return np.array([[x, z] + i * u + j * v for i, j in ((1, 1), (1, -1), (-1, -1), (-1, 1))])


def survey(kind, x0, z0, size):
    f = cache / f'{kind}{x0}{z0:+d}-{size}.npy'
    if not f.exists():
        import rasterio
        from rasterio.windows import from_bounds
        with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif', GDAL_HTTP_MAX_RETRY='4', GDAL_HTTP_RETRY_DELAY='2'), rasterio.open(f'{BASE}{kind}_32bit_cog.tif') as d:
            a = d.read(1, window=from_bounds(x0 + ox, oy - z0 - size, x0 + size + ox, oy - z0, d.transform), boundless=True, fill_value=d.nodata); a[a == d.nodata] = np.nan
        np.save(f.with_suffix(f".{os.getpid()}.npy"), a); os.replace(f.with_suffix(f".{os.getpid()}.npy"), f)
    return np.load(f)


def flatness(s):
    """How far each metre and the eight round it are from lying in one plane, in metres. Leaves are rough, slates aren't."""
    y, x = np.mgrid[-1:2, -1:2].astype(np.float32); k = np.ones((3, 3), np.float32) / 9; f = lambda a, m: cv2.filter2D(a, cv2.CV_32F, m, borderType=cv2.BORDER_REPLICATE)
    s = s - np.nanmean(s); mean = f(s, k); return np.sqrt(np.maximum(0, f(s * s, k) - mean ** 2 - (f(s, x / 6) ** 2 + f(s, y / 6) ** 2) * 6 / 9))


def cut(points, least=.76, gain=.9):
    """Rectangles that cover the points: one if it fits, or else the best straight cut and then each side of it."""
    (cx, cz), (l, w), a = cv2.minAreaRect(points.astype(np.float32)); l += 1; w += 1
    if len(points) < 18: return []
    if len(points) / (l * w) >= least or len(points) < 60: return [points]
    t = np.radians(a); u = points @ [np.cos(t), np.sin(t)]; v = points @ [-np.sin(t), np.cos(t)]; best = (l * w * gain, None)
    for d in (u, v):
        for at in np.arange(d.min() + 3, d.max() - 2.5, 1):
            low = d < at; sizes = [np.prod(np.add(cv2.minAreaRect(points[k].astype(np.float32))[1], 1)) if k.sum() > 2 else 1e9 for k in (low, ~low)]
            if sum(sizes) < best[0]: best = (sum(sizes), low)
    return [points] if best[1] is None else cut(points[best[1]], least, gain) + cut(points[~best[1]], least, gain)


def roof(points, h):
    """Fit a rectangle and a pitched roof: centre, length along the ridge, width, turn, eaves, rise."""
    (cx, cz), (l, w), a = cv2.minAreaRect(points.astype(np.float32)); t = np.radians(a); l += 1; w += 1
    # A stray corner makes that rectangle too big, so take in what 97% of it reaches
    best = None
    for turn, L, W in ((t, l, w), (t + np.pi / 2, w, l)):
        d = points - [cx, cz]; u = d @ [np.cos(turn), np.sin(turn)]; v = d @ [-np.sin(turn), np.cos(turn)]
        (u0, u1), (v0, v1) = np.percentile(u, [1.5, 98.5]), np.percentile(v, [1.5, 98.5]); L, W = u1 - u0 + 1, v1 - v0 + 1; vm = (v0 + v1) / 2; um = (u0 + u1) / 2
        inner = (np.abs(v - vm) < W / 2 - .9) & (np.abs(u - um) < L / 2 - .9)
        if inner.sum() < 8: inner[:] = True
        A = np.c_[np.ones(inner.sum()), W / 2 - np.abs(v[inner] - vm)]; k, *_ = np.linalg.lstsq(A, h[inner], rcond=None); err = np.sqrt(np.mean((A @ k - h[inner]) ** 2))
        c = np.array([cx, cz]) + um * np.array([np.cos(turn), np.sin(turn)]) + vm * np.array([-np.sin(turn), np.cos(turn)])
        # Where neither way fits much better, the ridge runs along the length
        score = err + (.12 if L < W else 0)
        if best is None or score < best[0]: best = (score, c[0], c[1], L, W, -turn % np.pi, k[0], max(0, k[1]) * W / 2, err)
    return best[1:]


def look(i, j, only=None):
    """Every roof in a tile. With a list of blocks, look only just round those, and accept roofs broken up by chimneys and dormers."""
    reach, bumpy, least, third, off = (NEAR, .23, .42, .165, 1.6) if only is None else (7, .4, .3, .27, 2.2)
    x0, z0, size = i * TILE - MARGIN, j * TILE - MARGIN, TILE + 2 * MARGIN; ground, top = survey('dtm', x0, z0, size), survey('dsm', x0, z0, size); gap = np.isnan(ground) | np.isnan(top)
    ground, top = np.where(gap, 0, ground), np.where(gap, 0, top); h = top - ground; rough = flatness(top.astype(np.float32))
    near = np.zeros(h.shape, np.uint8)
    for x, z, l, w, a in blocks if only is None else only:
        if abs(x - x0 - size / 2) < size / 2 + 250 and abs(z - z0 - size / 2) < size / 2 + 250: cv2.fillPoly(near, [np.round(corners(x - x0, z - z0, l, w, a / 255 * np.pi)).astype(np.int32)], 1)
    near = cv2.distanceTransform(1 - near, cv2.DIST_L2, 5) < reach
    stands = (h > 1.9) & (h < 22) & near & ~gap; flat = stands & (rough < bumpy)
    core = cv2.morphologyEx(flat.astype(np.uint8), cv2.MORPH_OPEN, np.ones((2, 2), np.uint8))
    # A ridge or a step isn't flat, so join across it where it's still up there, but not across ragged ground
    joined = cv2.morphologyEx(core, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8)) & stands; lab, n = nd.label(joined); found = []
    for k, box in enumerate(nd.find_objects(lab), 1):
        r, c = box[0].start, box[1].start; m = lab[box] == k
        if m.sum() < 14: continue
        # The outer metre is an edge and never flat. Take it back where something stands there
        big = np.pad(m, 2); R0, C0 = r - 2, c - 2; s = np.s_[max(0, R0):R0 + big.shape[0], max(0, C0):C0 + big.shape[1]]; big = big[max(0, -R0):, max(0, -C0):][:stands[s].shape[0], :stands[s].shape[1]]
        full = cv2.dilate(big.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0; full &= stands[s]; share = flat[s][full].mean()
        if full.sum() < 20 or share < least: continue
        full = nd.binary_fill_holes(full); p = np.argwhere(full)[:, ::-1] + [s[1].start, s[0].start] + .5
        for q in cut(p):
            hh = h[q[:, 1].astype(int), q[:, 0].astype(int)]; rr = rough[q[:, 1].astype(int), q[:, 0].astype(int)]
            x, z, l, w, t, eaves, rise, err = roof(q, hh)
            # On a small roof most metres are at an edge or the ridge, so go by the flattest third
            if min(l, w) < 3.5 or l * w < 24 or err > off or np.percentile(rr, 33) > third or len(q) / (l * w) < .5 or max(l, w) / min(l, w) > 14: continue
            X, Z = x + x0, z + z0
            if not (i * TILE <= X < (i + 1) * TILE and j * TILE <= Z < (j + 1) * TILE): continue
            # The last metre is the wall seen from above, so the fitted edge sits about right: eaves are the lowest part of the slope
            found.append([X, Z, l, w, t, eaves, rise, err, float(np.percentile(rr, 33))])
    if only is not None: found = [f for f in found if 30 < f[2] * f[3] < 500 and f[5] + f[6] < 9.5]
    return found, (x0, z0, h, top)


def fill_in(i, j, homes):
    """Rows of old houses that share walls make one shape too ragged for look(). Cover what's still standing in the map's blocks, piece by piece."""
    x0, z0, size = i * TILE - MARGIN, j * TILE - MARGIN, TILE + 2 * MARGIN; h = np.nan_to_num(survey('dsm', x0, z0, size) - survey('dtm', x0, z0, size)); rough = flatness(np.nan_to_num(survey('dsm', x0, z0, size)).astype(np.float32))
    near, done, found = np.zeros(h.shape, np.uint8), np.zeros(h.shape, np.uint8), []
    for x, z, l, w, a in blocks:
        if abs(x - x0 - size / 2) < size / 2 + 250 and abs(z - z0 - size / 2) < size / 2 + 250: cv2.fillPoly(near, [np.round(corners(x - x0, z - z0, l, w, a / 255 * np.pi)).astype(np.int32)], 1)
    for f in homes:
        if abs(f[0] - x0 - size / 2) < size / 2 + 60 and abs(f[1] - z0 - size / 2) < size / 2 + 60: cv2.fillPoly(done, [np.round(corners(f[0] - x0, f[1] - z0, f[2] + 1, f[3] + 1, f[4]) - .5).astype(np.int32)], 1)
    left = ((h > 2.4) & (h < 17) & (cv2.distanceTransform(1 - near, cv2.DIST_L2, 5) < 15) & (done == 0) & (cv2.blur(rough, (3, 3)) < .55)).astype(np.uint8)
    left = cv2.morphologyEx(left, cv2.MORPH_OPEN, np.ones((4, 4), np.uint8)); lab, n = nd.label(left)
    for k, box in enumerate(nd.find_objects(lab), 1):
        p = np.argwhere(lab[box] == k)[:, ::-1] + [box[1].start, box[0].start] + .5
        for q in cut(p, .7, .985):
            hh = h[q[:, 1].astype(int), q[:, 0].astype(int)]; rr = rough[q[:, 1].astype(int), q[:, 0].astype(int)]
            if len(q) < 24: continue
            x, z, l, w, t, eaves, rise, err = roof(q, hh)
            smooth = np.percentile(rr, 33) < .13
            if min(l, w) < 4 or not 28 < l * w < (3500 if smooth else 900) or np.percentile(rr, 33) > .24 or np.median(rr) > .42 or len(q) / (l * w) < .55 or max(l, w) / min(l, w) > 9 or eaves + rise > (16 if smooth else 11.5): continue
            X, Z = x + x0, z + z0
            if i * TILE <= X < (i + 1) * TILE and j * TILE <= Z < (j + 1) * TILE: found.append((X, Z, l, w, t, eaves, rise, err, float(np.percentile(rr, 33))))
    return found


def sift(homes):
    """Leave out what's more likely a tree, a bush, a boat or a lorry. The limits come from looking at samples laid over the survey."""
    info = json.load(open(data / 'region.json'))['cover']; cover = (cv2.imread(str(data / 'cover.webp'), cv2.IMREAD_COLOR).astype(float) - 128) / 2; H = np.array(homes)
    u, v = ((H[:, 0] - info['west']) / info['texel']).astype(int), ((H[:, 1] - info['north']) / info['texel']).astype(int); roads, water, woods = cover[v, u].T
    area, top, rough = H[:, 2] * H[:, 3], H[:, 5] + H[:, 6], H[:, 8]
    good = ((rough < .1) & ((top < 14) | (area > 150))) | ((rough < .135) & (top < 11.5)) | ((rough < .15) & (top < 8) & (area > 45))
    # Where the map has a building it's far more likely to be one, so trust it with rougher roofs, and in woods
    mapped = np.zeros(len(H), bool)
    for x, z, l, w, t in blocks:
        dx, dz = H[:, 0] - x, H[:, 1] - z; mapped |= (np.abs(dx * np.cos(t / 255 * np.pi) - dz * np.sin(t / 255 * np.pi)) < l / 2 + 4) & (np.abs(dx * np.sin(t / 255 * np.pi) + dz * np.cos(t / 255 * np.pi)) < w / 2 + 4)
    good &= ((woods < 2) | ((rough < .08) & (top < 10))) & (water < 0) & ((area > 45) | (roads < -40)); good |= mapped & (rough < .16) & (top < 11.5) & (area > 30); kept = []
    # Biggest first, leaving out any that stand inside one already there
    for h in H[good][np.argsort(-area[good])]:
        near = [k for k in kept if abs(k[0] - h[0]) < 60 and abs(k[1] - h[1]) < 60]
        if not any(cv2.pointPolygonTest(corners(*k[:5]).astype(np.float32), (float(h[0]), float(h[1])), True) > .8 for k in near): kept.append(h)
    print(len(H), 'found,', len(kept), 'kept'); return sorted(map(tuple, kept))


def pack(homes):
    """Cut long rows where the ground falls away, sort them into kinds, and write them out."""
    out, pieces = [], 0
    homes = sift(homes); H = np.array(homes); empty = {}
    for q in blocks:
        if not (np.hypot(H[:, 0] - q[0], H[:, 1] - q[1]) < max(q[2], q[3]) / 2 + 12).any(): empty.setdefault((int(q[0] // TILE), int(q[1] // TILE)), []).append(q)
    more = [tuple(f) for (i, j), some in empty.items() for f in look(i, j, some)[0]]; print(sum(map(len, empty.values())), 'blocks had nothing in them. A closer look found', len(more), 'more'); homes += more
    todo = sorted({(int((x + a) // TILE), int((z + b) // TILE)) for x, z, *_ in blocks for a in (-60, 0, 60) for b in (-60, 0, 60)}); extra = [f for i, j in todo for f in fill_in(i, j, homes)]
    print('Filling in rows found', len(extra), 'more'); homes += extra
    for x, z, l, w, t, eaves, rise, *_ in homes:
        flat = rise / (w / 2) < .3; area = l * w
        kind = 1 if w > 14 or (flat and w > 9 and area > 110 and eaves < 6.5) else 2 if (area < 45 and eaves < 4) or eaves + rise < 3.1 else 0
        i, j = int(x // TILE), int(z // TILE); x0, z0 = i * TILE - MARGIN, j * TILE - MARGIN; ground = survey('dtm', x0, z0, TILE + 2 * MARGIN)
        along = np.arange(-.5, .51, .1) * l; px, pz = x + along * np.cos(t) - x0, z - along * np.sin(t) - z0
        fall = np.ptp(ground[pz.astype(int).clip(0, 1119), px.astype(int).clip(0, 1119)]); n = 1 if kind == 1 else max(1, min(int(fall / 1.1), int(l / 7.5)))
        for k in range(n):
            d = ((k + .5) / n - .5) * l; out.append((x + d * np.cos(t), z - d * np.sin(t), l / n, w, t, max(1.8, eaves), rise, kind))
        pieces += n > 1
    packed = np.zeros(len(out), [('x', '<u2'), ('z', '<u2'), ('l', 'u1'), ('w', 'u1'), ('t', 'u1'), ('e', 'u1'), ('r', 'u1'), ('k', 'u1')])
    for i, (x, z, l, w, t, e, r, k) in enumerate(out): packed[i] = (round((x + 16384) * 2), round((z + 16384) * 2), min(255, round(l * 2)), min(255, round(w * 4)), round(t / np.pi * 256) % 256, min(255, round(e * 10)), min(255, round(r * 10)), k)
    (data / 'homes.bin').write_bytes(packed.tobytes()); print(len(homes), 'roofs,', pieces, 'rows cut,', len(out), 'homes:', np.bincount(packed['k']).tolist(), 'houses, big sheds, outbuildings,', len(packed.tobytes()) // 1024, 'KB')


if __name__ == '__main__':
    todo = sorted({(int((x + a) // TILE), int((z + b) // TILE)) for x, z, *_ in blocks for a in (-100, 0, 100) for b in (-100, 0, 100)}); print(len(todo), 'tiles to look at')
    if os.environ.get('ONLY'): todo = [tuple(map(int, t.split(','))) for t in os.environ['ONLY'].split()]
    homes = np.load(cache / 'homes.npy').tolist() if os.environ.get('PACK') else []
    if homes: todo = []                                                                              # only pack what was found last time
    for n, (i, j) in enumerate(todo):
        found, (x0, z0, h, top) = look(i, j); homes += found; print(i, j, len(found), flush=True)
        if pictures and found:
            pictures.mkdir(parents=True, exist_ok=True); gy, gx = np.gradient(top); sh = np.clip(.6 + .35 * (gx + gy) / np.sqrt(1 + gx * gx + gy * gy), 0, 1)
            im = cv2.resize(np.stack([sh * 200, sh * 255, np.clip(h, 0, 12) / 12 * 255], -1).astype(np.uint8), None, fx=3, fy=3, interpolation=cv2.INTER_NEAREST)
            for f in found:
                c = (corners(f[0] - x0, f[1] - z0, *f[2:5]) * 3).round().astype(np.int32); cv2.polylines(im, [c], True, (0, 255, 255), 1, cv2.LINE_AA)
                r = corners(f[0] - x0, f[1] - z0, f[2], 0, f[4]) * 3
                if f[6] > .4: cv2.line(im, tuple(r[0].astype(int).tolist()), tuple(r[2].astype(int).tolist()), (255, 255, 255), 1, cv2.LINE_AA)
            cv2.imwrite(str(pictures / f'{i}{j:+d}.png'), im)
    np.save(cache / 'homes.npy', np.array(homes)); pack(homes)
