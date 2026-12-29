"""Turn photographs of the ground into detail for the ground shader. Run by hand; the results are committed.

    pip install numpy opencv-python
    python tools/prepare_photos.py

The photographs are from polyhaven.com, which gives everything away under CC0. Each is stored as how much lighter or darker, and
redder or greener, every spot is than what's around it, with mid-grey for no change. So the game keeps its own colours, a photograph
seen from far away fades to nothing, and no patch stands out when it repeats.
"""
import pathlib, urllib.request
import cv2, numpy as np

out = pathlib.Path(__file__).resolve().parents[1] / 'src/terrain/photos'; out.mkdir(parents=True, exist_ok=True)
# our name: the photograph's name (its page is polyhaven.com/a/<name>), size in the game, how far detail reaches, strength, colour kept
PHOTOS = {'grass': ('leafy_grass', 512, 40, 1.0, .5), 'bracken': ('brown_mud_leaves_01', 512, 45, .8, .5), 'crag': ('aerial_rocks_02', 512, 90, 1.0, .45)}
for ours, (name, size, reach, strength, colour) in PHOTOS.items():
    ask = urllib.request.Request(f'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/{name}/{name}_diff_1k.jpg', headers={'User-Agent': 'Mozilla/5.0'})
    photo = cv2.imdecode(np.frombuffer(urllib.request.urlopen(ask).read(), np.uint8), cv2.IMREAD_COLOR)
    light = cv2.resize((photo / 255.).astype(np.float32) ** 2.2, (size, size), interpolation=cv2.INTER_AREA); wide = np.tile(light, (3, 3, 1))
    around = cv2.GaussianBlur(wide, (0, 0), reach)[size:2 * size, size:2 * size]; ratio = light / np.maximum(around, 1e-3); grey = ratio.mean(2, keepdims=True)
    ratio = 1 + (grey + (ratio - grey) * colour - 1) * strength; ratio /= np.clip(ratio, 0, 2).mean((0, 1))
    cv2.imwrite(str(out / f'{ours}.webp'), np.clip(ratio * 127.5, 0, 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 72]); print(ours, name, (out / f'{ours}.webp').stat().st_size, ratio.std())
