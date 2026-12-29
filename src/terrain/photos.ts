import * as THREE from 'three';
import brackenUrl from './photos/bracken.webp?url';
import cragUrl from './photos/crag.webp?url';
import grassUrl from './photos/grass.webp?url';

/** Detail from photographs of grass, bracken and rock: mid-grey where it changes nothing. See tools/prepare_photos.py. */
export interface Photos {
  grass: THREE.Texture;
  bracken: THREE.Texture;
  crag: THREE.Texture;
}
export async function loadPhotos(): Promise<Photos> {
  const [grass, bracken, crag] = await Promise.all(
    [grassUrl, brackenUrl, cragUrl].map(async (url) => {
      const image = new Image();
      image.src = url;
      await image.decode();
      const t = new THREE.Texture(image);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 4;
      t.needsUpdate = true;
      return t;
    }),
  );
  return { grass, bracken, crag };
}
