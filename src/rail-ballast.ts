import { Color3, PBRMaterial, Texture, type Scene } from '@babylonjs/core';

// The moving main line and the stationary siding meet in full view. Keep the
// same dry stone finish on both, even at grazing angles through the window.
export function railBallast(scene: Scene, name: string, repeatU = 1, repeatV = 1) {
  const surface = new PBRMaterial(name, scene);
  surface.albedoColor = Color3.FromHexString('#c2c3bd').toLinearSpace();
  surface.metallic = 0;
  surface.roughness = 1;
  surface.specularIntensity = 0.12;
  surface.albedoTexture = new Texture('/textures/ballast-albedo.jpg', scene);
  surface.bumpTexture = new Texture('/textures/ballast-normal.jpg', scene);
  surface.bumpTexture.gammaSpace = false;
  surface.bumpTexture.level = 0.35;
  for (const texture of [surface.albedoTexture, surface.bumpTexture] as Texture[]) {
    texture.uScale = repeatU;
    texture.vScale = repeatV;
    texture.anisotropicFilteringLevel = 8;
  }
  return surface;
}
