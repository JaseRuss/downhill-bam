import * as THREE from 'three';

/**
 * Gets everything ready to be drawn before it's needed. Left to itself the graphics card is given each
 * shader and texture the first time something with it on comes into view, and the game stops dead while
 * it digests it: at the first smash, say, or at the corner of a new street.
 */
type Drawn = THREE.Object3D & { material: THREE.Material | THREE.Material[]; isBatchedMesh?: boolean; isInstancedMesh?: boolean; isSkinnedMesh?: boolean; isSprite?: boolean; isPoints?: boolean };

export class Warm {
  private pictures: THREE.Texture[] = [];
  /** Kept so their shaders are too: three.js throws a shader away with the last thing that used it. */
  private spares: THREE.Object3D[] = [];

  constructor(private renderer: THREE.WebGLRenderer) {}

  /**
   * Hand over every shader anything in the scene needs, all at once, to be worked on side by side.
   * `spares` are samples of what only turns up later (sparks, splashes): they're never drawn.
   */
  shaders(scene: THREE.Scene, camera: THREE.Camera, spares: THREE.Object3D[], pictures: boolean) {
    this.spares = spares;
    const seen = new Set<string>(), list: THREE.Object3D[] = [], pics = new Set<THREE.Texture>();
    const add = (o: THREE.Object3D) => {
      const d = o as Drawn;
      if (!d.material || !o.layers.mask) return;
      const mats = Array.isArray(d.material) ? d.material : [d.material];
      const key = mats.map((m) => m.uuid).join() + !!d.isBatchedMesh + !!d.isInstancedMesh + !!d.isSkinnedMesh + o.receiveShadow;
      if (seen.has(key)) return;
      seen.add(key);
      list.push(o);
      if (pictures) for (const m of mats) for (const v of [...Object.values(m), ...Object.values((m as THREE.ShaderMaterial).uniforms ?? {}).map((u) => u.value)]) if ((v as THREE.Texture | null)?.isTexture && !(v as THREE.Texture & { isRenderTargetTexture?: boolean }).isRenderTargetTexture) pics.add(v as THREE.Texture);
    };
    scene.traverse(add);
    for (const s of spares) s.traverse(add);
    const all = { traverse: (f: (o: THREE.Object3D) => void) => list.forEach(f), traverseVisible: () => {} } as unknown as THREE.Object3D;
    this.renderer.compile(all, camera, scene);
    this.pictures = [...pics];
  }

  /** Send over the next texture. One a frame: they're quick to hand over, but the graphics card has to get through them. */
  step() {
    const t = this.pictures.pop();
    if (t) this.renderer.initTexture(t);
  }
}
