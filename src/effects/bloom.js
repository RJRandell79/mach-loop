import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
/* The usual glow, except that it stops once the glow itself is ready. Adding it to the picture is left to the last pass,
   which has to visit every pixel anyway. */
export class Bloom extends UnrealBloomPass {
  /** The finished glow, at half size. */
  get glow() {
    return this.renderTargetsHorizontal[0].texture;
  }
  render(renderer, write, read) {
    const step = (material, target) => {
      this.fsQuad.material = material;
      renderer.setRenderTarget(target);
      this.fsQuad.render(renderer);
    };
    this.highPassUniforms.tDiffuse.value = read.texture;
    this.highPassUniforms.luminosityThreshold.value = this.threshold;
    step(this.materialHighPassFilter, this.renderTargetBright);
    let from = this.renderTargetBright;
    for (let i = 0; i < this.nMips; i++) {
      const material = this.separableBlurMaterials[i],
        across = this.renderTargetsHorizontal[i],
        down = this.renderTargetsVertical[i];
      material.uniforms.colorTexture.value = from.texture;
      material.uniforms.direction.value = UnrealBloomPass.BlurDirectionX;
      step(material, across);
      material.uniforms.colorTexture.value = across.texture;
      material.uniforms.direction.value = UnrealBloomPass.BlurDirectionY;
      step(material, down);
      from = down;
    }
    this.compositeMaterial.uniforms.bloomStrength.value = this.strength;
    this.compositeMaterial.uniforms.bloomRadius.value = this.radius;
    step(this.compositeMaterial, this.renderTargetsHorizontal[0]);
  }
}
