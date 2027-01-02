"""Pack the F-15E for the game. Run by hand; the result is committed.

    pip install numpy
    python tools/prepare_strike_eagle.py path/to/f-15_eagle_no_textures.glb

The model is "F-15 Eagle No Textures" by RaduCarstean, CC BY 4.0, which must be credited wherever the game is shown:
https://sketchfab.com/3d-models/f-15-eagle-no-textures-2ccc179201f844fb97ebeefd15183b64
Download it there as a GLB, which needs a free account. It isn't in the repository. The one this was made for has the fingerprint below.

What's changed: wheels, wheel bays, bomb racks and the slats of the cooling grille behind the cockpit, which surface.js draws, are left out, and the plates and struts of the nozzles are rebuilt as simple
boxes, without the bolts and brackets on them. A few edges too thin to see are shaded like the skin around them.
Everything is moved and scaled to sit where the game's first F-15 did, in metres, with the nose along +z and the port wing along +x.

It writes src/aircraft/f15/strike-eagle.mesh.bin, gzipped:
    how many corners, then how many indices each of PARTS has     uint32 each
    where each corner is                                          3 x int16, 3200 to the metre
    the parts' triangles, one part after another                  uint16
    which way each corner faces                                   3 x int8
    what it's made of, from KINDS                                 uint8
    which part of the detail sheet is laid on it, from SHEETS     uint8
surface.js has the same KINDS and SHEETS, in the same order.
"""
import gzip, hashlib, json, pathlib, struct, sys
import numpy as np

FINGERPRINT = '602a238a186e2cabb229957413fc419faca50b7454a7b3c6d0f2fd0ddcae7845'
SCALE, SHIFT, NOZZLE_X = 1 / 100.67, (2.552, -1.43, -1.17), .73              # the nozzles are this far either side of the middle
PLATES = {386, 354, 132, 124, 93, 108}                                       # how many triangles each of a nozzle's plates and struts has, which tells them from everything else on it. Two are cut off by the edge of a mesh
PARTS = ('body', 'lid', 'glass', 'ailP', 'ailS', 'stabP', 'stabS')
HULL, FRAME, METAL, STORE, DARK, GLASS = range(6); EDGE = 10                 # KINDS: paint, canopy frame, nozzles, pylons and pods, cockpit and gun, glass, and thin edges of painted parts. crew.js uses the rest
SHEETS = TOP, UNDER, PORT, STARBOARD, FIN_PORT, FIN_STARBOARD = range(6)     # the last two are for whichever faces of the fins look that way
root = pathlib.Path(__file__).resolve().parents[1]; out = root / 'src/aircraft/f15/strike-eagle.mesh.bin'

# The model's meshes, by number. Mesh 0 is the whole airframe, in separate shells
WHEELS, SLATS, RACKS = {33, 34, *range(56, 78)}, {*range(45, 56)}, {*range(5, 9), *range(10, 16), *range(19, 23), 24, 25, 31, 32}
NOZZLES, CANOPY_FRAME, CANOPY, SPEED_BRAKE = {27, 28}, {29}, {30, 82, 83}, 2
PYLONS, GUN, COCKPIT = {3, 4, 9, 16, 17, 18, 23, 26, *range(35, 39)}, {*range(86, 93)}, {*range(78, 82), 84, 85, 93, 94, 95}
# A moving part is the shell that reaches furthest out at this point on its trailing edge (x, z). Flaps and rudders don't move
MOVING = {'ail': (4.72, -5.1), 'stab': (3.2, -8.6)}
FLAP = 3, -4.6
# Hairline gaps in the skin, where pieces of it meet: from and to, across, then along. Behind the intake ramps, the air vents behind those, and round the flaps
GAPS, LOW = (((.7, 1.6), (2.3, 2.7)), ((.8, 1.5), (1.45, 2)), ((1.99, 5.9), (-5.5, -4))), .05


def load(path):
    """Every mesh: where its corners are, which way they face, and its triangles."""
    b = path.read_bytes(); assert hashlib.sha256(b).hexdigest() == FINGERPRINT, 'this is not the file the script was made for'
    n, = struct.unpack('<I', b[12:16]); j = json.loads(b[20:20 + n]); start = 20 + n + 8; meshes = {}
    assert j['asset']['extras']['license'].startswith('CC-BY-4.0') and j['asset']['extras']['author'].startswith('RaduCarstean')

    def read(i):
        a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; t = np.dtype({5126: np.float32, 5125: np.uint32, 5123: np.uint16}[a['componentType']]); c = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[a['type']]
        return np.array(np.ndarray((a['count'], c), t, b, start + v.get('byteOffset', 0) + a.get('byteOffset', 0), (v.get('byteStride') or t.itemsize * c, t.itemsize)))

    def walk(i, above):
        node = j['nodes'][i]; m = above @ np.array(node.get('matrix', np.eye(4).ravel())).reshape(4, 4).T
        if 'mesh' in node:
            p, = j['meshes'][node['mesh']]['primitives']; at = read(p['attributes']['POSITION']) @ m[:3, :3].T + m[:3, 3]; way = read(p['attributes']['NORMAL']) @ m[:3, :3].T
            meshes[node['mesh']] = at * SCALE + SHIFT, way / (np.linalg.norm(way, axis=1, keepdims=True) + 1e-9), read(p['indices']).reshape(-1, 3).astype(int)
        for c in node.get('children', []): walk(c, m)
    for r in j['scenes'][0]['nodes']: walk(r, np.eye(4))
    return meshes


def join(at):
    """Corners in the same place count as one: the first of each, and which one every corner is."""
    _, first, same = np.unique(np.round(at, 4), axis=0, return_index=True, return_inverse=True); return first, same.reshape(-1)


def shells(at, tris):
    """Which connected piece each triangle belongs to."""
    _, same = join(at); up = np.arange(same.max() + 1)
    def top(x):
        while up[x] != x: up[x] = up[up[x]]; x = up[x]
        return x
    for a, b, c in same[tris]: up[top(b)] = top(a); up[top(c)] = top(a)
    return np.array([top(x) for x in same[tris[:, 0]]])


def boxes(at, tris):
    """The nozzles. Each is a ring of thin plates with struts along them, drawn in such detail that it takes 20,000 triangles. Here every plate
    and strut becomes one tapered box, fitted to the original at each end, and the bolts and brackets on them are left out. The boxes face
    mostly straight out from the middle of the nozzle, or straight in, as if they made a plain tube. Otherwise they sparkle as they move."""
    shell = shells(at, tris); spots, ways, n = [], [], 0
    for s in np.unique(shell):
        if (shell == s).sum() not in PLATES: continue
        p = at[np.unique(tris[shell == s])]; x = np.sign(p[0, 0]) * NOZZLE_X; q = p - (x, 0, 0); turn = np.arctan2(*q[:, :2].mean(0)[::-1]); out_, side = np.array((np.cos(turn), np.sin(turn), 0)), np.array((-np.sin(turn), np.cos(turn), 0))
        u, v, z = q @ side, q @ out_, q[:, 2]; ends = []
        for end, near in ((z.min(), z < z.min() + .15 * np.ptp(z)), (z.max(), z > z.max() - .15 * np.ptp(z))):
            ends.append([(x, 0, end) + side * a + out_ * b for a, b in ((u[near].min(), v[near].min()), (u[near].max(), v[near].min()), (u[near].max(), v[near].max()), (u[near].min(), v[near].max()))])
        back, front = ends
        for face, normal in (((back[3], back[2], front[2], front[3]), out_), ((back[1], back[0], front[0], front[1]), -out_), ((back[2], back[1], front[1], front[2]), side * .5 + out_), ((back[0], back[3], front[3], front[0]), -side * .5 + out_), ((back[0], back[1], back[2], back[3]), out_ - (0, 0, 1)), ((front[1], front[0], front[3], front[2]), out_ + (0, 0, 1))):
            for c in (0, 1, 2, 0, 2, 3):
                tube = face[c] - (x, 0, 0); tube[2] = 0; tube /= np.linalg.norm(tube); spots.append(face[c]); ways.append(normal + 1.5 * tube * (-1 if normal @ out_ < 0 else 1))
        n += 1
    if n > 60:
        # A plain sleeve just inside the front of each, so that you can't see through the gaps between its plates
        for x in (NOZZLE_X, -NOZZLE_X):
            ring = [np.array((np.cos(a), np.sin(a), 0)) for a in np.arange(25) * np.pi / 12]
            for a, b in zip(ring, ring[1:]):
                for facing in (1, -1):
                    for o, z in ((a, -7.45), (b, -7.45), (b, -7.19), (a, -7.45), (b, -7.19), (a, -7.19)): spots.append((x, 0, z) + o * ((.415 if z < -7.3 else .47) + .004 * facing)); ways.append(o * facing)
    ways = np.array(ways); print(f'a nozzle mesh: {n} plates and struts, {len(tris)} triangles down to {len(spots) // 3}')
    return np.array(spots), ways / np.linalg.norm(ways, axis=1, keepdims=True), np.arange(len(spots)).reshape(-1, 3)


def smooth_over(at, way, tris, shell, thin):
    """The walls of those gaps, the thin edges of the tailplanes, flaps and ailerons, and any other flat step in the skin under LOW high are
    narrower than a pixel from where the camera is. Lit from the side they'd come and go as dots. So on top of the aircraft the ones that face
    forward or back are shaded as if they faced up, like the skin around them, and the ones that face sideways get less sun, as EDGE. The gaps
    round the rudders are shaded like the outside of the fins."""
    at, way = at[tris], way[tris]; middle, n = at.mean(1), way.mean(1); x, y, z = np.abs(middle[:, 0]), middle[:, 1], middle[:, 2]
    sides = np.linalg.norm(at - np.roll(at, 1, 1), axis=2).max(1); low = np.linalg.norm(np.cross(at[:, 1] - at[:, 0], at[:, 2] - at[:, 0]), axis=1) / (sides + 1e-9)
    flat, fin = np.linalg.norm(n, axis=1) > .998, (np.abs(x - 1.72) < .2) & (y > .5)
    edge = np.isin(shell, thin) | (flat & (low < LOW) & (y > .1) & (z < 3.2) & ~fin)
    for (x0, x1), (z0, z1) in GAPS: edge |= (x > x0) & (x < x1) & (z > z0) & (z < z1) & (y > .1)
    edge &= np.abs(n[:, 1]) < .6; side = edge & (np.abs(n[:, 0]) > np.abs(n[:, 2])); way[edge & ~side] = 0, 1, 0
    rudder = (np.abs(x - 1.72) < .12) & (y > .5) & (y < 2.15) & (z > -7.7) & (z < -7) & (np.abs(n[:, 0]) < .5); way[rudder] = (np.sign(middle[rudder, :1]) * (1, 0, 0))[:, None]
    return at.reshape(-1, 3), way.reshape(-1, 3), np.arange(len(tris) * 3).reshape(-1, 3), side


def sheet(at, way, tris):
    """Which part of the detail sheet suits each triangle: the one that looks at it most squarely."""
    n = way[tris].mean(1); x, y, z = at[tris].mean(1).T; s = np.where(np.abs(n[:, 0]) > np.abs(n[:, 1]), np.where(n[:, 0] > 0, PORT, STARBOARD), np.where(n[:, 1] > 0, TOP, UNDER))
    fin = (np.abs(np.abs(x) - 1.72) < .2) & (y > .3) & (z < -5) & (np.abs(n[:, 0]) > np.abs(n[:, 1]))
    return np.where(fin, np.where(n[:, 0] > 0, FIN_PORT, FIN_STARBOARD), s)


meshes = load(pathlib.Path(sys.argv[1])); groups = {p: [] for p in PARTS}
for k, (at, way, tris) in meshes.items():
    if k in WHEELS | RACKS | SLATS: continue
    kind = next((v for s, v in ((NOZZLES, METAL), (CANOPY_FRAME, FRAME), (CANOPY, GLASS), (PYLONS, STORE), (GUN | COCKPIT, DARK)) if k in s), HULL)
    if k in NOZZLES: at, way, tris = boxes(at, tris)
    part = np.full(len(tris), 'glass' if k in CANOPY else 'lid' if k in CANOPY_FRAME | COCKPIT else 'body', object)
    if k == 0:
        shell = shells(at, tris); box = {s: (at[tris[shell == s]].reshape(-1, 3).min(0), at[tris[shell == s]].reshape(-1, 3).max(0)) for s in np.unique(shell)}
        piece = lambda x, z: next(s for s, (lo, hi) in box.items() if lo[0] < x < hi[0] and lo[2] < z < hi[2] and hi[0] - lo[0] < 4)
        for name, (x, z) in MOVING.items(): part[shell == piece(x, z)], part[shell == piece(-x, z)] = name + 'P', name + 'S'
        at, way, tris, side = smooth_over(at, way, tris, shell, [piece(side * x, z) for x, z in (*MOVING.values(), FLAP) for side in (1, -1)])
    for p in set(part):
        t = tris[part == p]; s = sheet(at, way, t)
        if k == SPEED_BRAKE: edge = np.abs(way[t].mean(1)[:, 1]) < .5; groups[p].append((at, way, DARK, t[edge], s[edge])); t, s = t[~edge], s[~edge]      # only a dark gap, or they glint
        if k == 0: edge = side[part == p]; groups[p].append((at, way, EDGE, t[edge], s[edge])); t, s = t[~edge], s[~edge]
        groups[p].append((at, way, kind, t, s))

known, corners, ways, kinds, sheets, lists = {}, [], [], [], [], []
for p in PARTS:
    list_ = []
    for at, way, kind, tris, where in groups[p]:
        q, n = np.round(at * 3200).astype(np.int16), np.round(way * 127).astype(np.int8)
        for t, s in zip(tris, where):
            r = []
            for v in t:
                key = (*q[v], *(n[v] // 3), kind, s)
                if key not in known: known[key] = len(corners); corners.append(q[v]); ways.append(n[v]); kinds.append(kind); sheets.append(s)
                r.append(known[key])
            if len(set(r)) == 3: list_ += r
    lists.append(np.array(list_, np.uint16))
assert len(corners) < 65536
packed = gzip.compress(np.array([len(corners), *map(len, lists)], np.uint32).tobytes() + np.array(corners, np.int16).tobytes() + b''.join(l.tobytes() for l in lists) + np.array(ways, np.int8).tobytes() + np.array(kinds, np.uint8).tobytes() + np.array(sheets, np.uint8).tobytes(), 9, mtime=0)
out.write_bytes(packed); print(f'{len(corners)} corners, {sum(map(len, lists)) // 3} triangles, {len(packed)} bytes', {p: len(l) // 3 for p, l in zip(PARTS, lists)})
at, s, k = np.array(corners) / 3200, np.array(sheets), np.array(kinds)
for i, name in enumerate(('top', 'under', 'port', 'starboard', 'fin, port faces', 'fin, starboard faces')):
    a = at[(s == i) & (k == HULL)]; print(f'{name:22}', *(f'{c} {lo:.2f} to {hi:.2f}' for c, lo, hi in zip('xyz', a.min(0), a.max(0))), sep='  ')
