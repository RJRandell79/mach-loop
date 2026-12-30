"""Turn Ordnance Survey road centre lines into the lines that the ground shader paints. Run by hand; the result is committed.

    pip install numpy scipy pyshp shapely
    python tools/prepare_roads.py tools/regions/mach-loop.json path/to/downloads

The downloads folder needs vmd_SH.zip and vmd_SN.zip, OS VectorMap District, as for tools/prepare_region.py.

It joins the pieces of each road up, takes the corners off the bends, and writes roads.bin beside the region's other files:
    for each line   uint8    kind: 0 lane, 1 street, 2 B road, 3 A road
                    uint8    1 where it's up on a bridge, so nothing is painted on the ground, and otherwise 0
                    uint16   number of points
                    int32    x and z of the first, in sixteenths of a metre from the region's origin
                    int16    x and z of each of the others, from the one before
On A and B roads every piece between two points is a whole number of 9 m long, the spacing of the dashes down the middle.

The region's settings can name stretches that are "raised" on a bridge, from one place to another, and "extra" lines that the map leaves
out, such as a road closed to traffic. Both are in game metres.
"""
import io, json, pathlib, struct, sys, zipfile
import numpy as np, shapefile
from collections import defaultdict
from scipy.ndimage import gaussian_filter1d
from shapely.geometry import LineString, MultiLineString, Point
from shapely.ops import linemerge

config = json.load(open(sys.argv[1])); downloads = pathlib.Path(sys.argv[2]); out = pathlib.Path(sys.argv[1]).resolve().parents[2] / config['out']
ox, oy = config['origin']; (mw, mn), span = config['cover']['northWest'], config['cover']['texel'] * config['cover']['size']; box = (mw, mn - span, mw + span, mn)
DASH, LONGEST, OFF, UNIT = 9, 36, .15, 16
KINDS = {'Primary Road': 3, 'A Road': 3, 'B Road': 2, 'Local Street': 1, 'Minor Road': 0, 'Private Road Publicly Accessible': 0}

roads = defaultdict(dict)
for sq in config['squares']:
    z = zipfile.ZipFile(downloads / f'vmd_{sq}.zip'); part = {x.rsplit('.', 1)[1]: io.BytesIO(z.read(x)) for x in z.namelist() if f'/{sq}_Road.' in x}
    for s in shapefile.Reader(shp=part['shp'], shx=part['shx'], dbf=part['dbf'], encoding='latin1').iterShapeRecords(bbox=box):
        kind = KINDS[s.record['CLASSIFICA'].split(',')[0]]; ends = list(s.shape.parts) + [len(s.shape.points)]
        for a, b in zip(ends, ends[1:]):
            p = np.array(s.shape.points[a:b]); key = tuple(np.round(p[[0, len(p) // 2, -1]], 1).ravel())     # the two squares share the roads across their edge
            roads[kind, s.record['ROADNUMBER'] if kind > 1 else ''][key] = p


def smooth(p):
    """A point every metre along the line, with the corners rounded a little and both ends where they were."""
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]; keep = np.r_[True, np.diff(s) > 0]; n = max(2, int(round(s[-1])) + 1); u = np.linspace(0, s[-1], n)
    q = np.c_[np.interp(u, s[keep], p[keep, 0]), np.interp(u, s[keep], p[keep, 1])]; w = min(14, n - 1)
    padded = np.r_[2 * q[0] - q[w:0:-1], q, 2 * q[-1] - q[-2:-w - 2:-1]]; return gaussian_filter1d(padded, 3.5, axis=0, mode='nearest')[w:w + n]


def pieces(q, step):
    """As few points as will do: go on from each one until the line strays too far from straight."""
    n = len(q) - 1; stops = np.unique(np.r_[np.arange(0, n + 1, step), n]); keep = [0]; i = 0
    while i < len(stops) - 1:
        j = i + 1
        while j + 1 < len(stops) and stops[j + 1] - stops[i] <= LONGEST:
            a, b = q[stops[i]], q[stops[j + 1]]; d = (b - a) / np.hypot(*(b - a)); m = q[stops[i]:stops[j + 1] + 1] - a
            if np.abs(m[:, 0] * d[1] - m[:, 1] * d[0]).max() > OFF: break
            j += 1
        keep.append(stops[j]); i = j
    return q[keep]


def split(k, number):
    """The line in parts, with whether each is on a bridge. It's cut at the points on it nearest to where the bridge starts and ends."""
    for r in config.get('raised', []):
        if r['road'] != number: continue
        line, ends = LineString(k), [Point(x + ox, oy - z) for x, z in (r['from'], r['to'])]
        if max(line.distance(e) for e in ends) > 5: continue
        along = np.r_[0, np.cumsum(np.hypot(*np.diff(k, axis=0).T))]; a, b = sorted(line.project(e) for e in ends)
        part = lambda lo, hi: np.array([line.interpolate(lo).coords[0], *k[(along > lo + 1) & (along < hi - 1)], line.interpolate(hi).coords[0]])
        return [(part(0, a), 0), (part(a, b), 1), (part(b, line.length), 0)]
    return [(k, 0)]


data, count, long, moved = b'', 0, defaultdict(float), []
for e in config.get('extra', []): roads[e['kind'], ''][tuple(np.ravel(e['points']))] = np.array([[x + ox, oy - z] for x, z in e['points']], float)
for (kind, number), parts in sorted(roads.items()):
    whole = linemerge(MultiLineString([LineString(p) for p in parts.values()])) if len(parts) > 1 else LineString(next(iter(parts.values())))
    for line in getattr(whole, 'geoms', [whole]):
        p = np.array(line.coords); q = smooth(p); moved += [line.distance(LineString([a, a + 1e-3])) for a in q[::25]]
        long[kind, number] += line.length / 1000
        for k, raised in split(pieces(q, DASH if kind > 1 else 3), number):
            fixed = np.round(np.c_[k[:, 0] - ox, oy - k[:, 1]] * UNIT).astype(int); steps = np.diff(fixed, axis=0)
            assert np.abs(steps).max() < 32768 and len(k) < 65536
            data += struct.pack('<BBHii', kind, raised, len(k), *fixed[0]) + steps.astype('<i2').tobytes(); count += len(k) - 1
            if raised: print('raised:', number, np.round(fixed[[0, -1]] / UNIT, 1).tolist(), f'{np.hypot(*(steps / UNIT).T).sum():.0f} m')
(out / 'roads.bin').write_bytes(data)
print(f'{count} pieces, {len(data) // 1024} KB; smoothing moved the line by {np.percentile(moved, 99):.2f} m or less for 99% of it, {max(moved):.2f} m at most')
print({f'{n or ["lanes", "streets"][k]}': round(v, 1) for (k, n), v in long.items()}, 'km')
