import { BaseTexture, MaterialPluginBase, PBRMaterial, Scene, Texture, UniformBuffer } from '@babylonjs/core';

class LandscapeCover extends MaterialPluginBase {
  private soil: Texture;
  private rock: Texture;

  constructor(material: PBRMaterial, scene: Scene) {
    super(material, 'Почва, трава и скальные выходы', 180, {}, true, true);
    this.soil = new Texture('/textures/terrain-soil.jpg', scene);
    this.rock = new Texture('/textures/terrain-rock.jpg', scene);
    this.soil.anisotropicFilteringLevel = 8;
    this.rock.anisotropicFilteringLevel = 8;
  }

  getSamplers(samplers: string[]) { samplers.push('landscapeSoil', 'landscapeRock'); }
  getActiveTextures(textures: BaseTexture[]) { textures.push(this.soil, this.rock); }
  hasTexture(texture: BaseTexture) { return texture === this.soil || texture === this.rock; }
  isReadyForSubMesh() { return this.soil.isReady() && this.rock.isReady(); }
  bindForSubMesh(buffer: UniformBuffer) {
    buffer.setTexture('landscapeSoil', this.soil);
    buffer.setTexture('landscapeRock', this.rock);
  }
  dispose() { this.soil.dispose(); this.rock.dispose(); }

  getCustomCode(shaderType: string) {
    if (shaderType !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
        uniform sampler2D landscapeSoil;
        uniform sampler2D landscapeRock;
        float landscapeHash(vec2 point) {
          vec3 value = fract(vec3(point.xyx) * 0.1031);
          value += dot(value, value.yzx + 33.33);
          return fract((value.x + value.y) * value.z);
        }
        float landscapePatch(vec2 point) {
          vec2 cell = floor(point);
          vec2 blend = fract(point);
          blend = blend * blend * (3.0 - 2.0 * blend);
          return mix(mix(landscapeHash(cell), landscapeHash(cell + vec2(1.0, 0.0)), blend.x),
            mix(landscapeHash(cell + vec2(0.0, 1.0)), landscapeHash(cell + vec2(1.0, 1.0)), blend.x), blend.y);
        }
      `,
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: `
        vec2 landscapePosition = vAlbedoUV * 4.0;
        float broadPatch = landscapePatch(landscapePosition / 47.0);
        float smallPatch = landscapePatch(landscapePosition / 8.5);
        float soilAmount = smoothstep(0.48, 0.77, broadPatch * 0.72 + smallPatch * 0.28);
        float bankAmount = 1.0 - smoothstep(-1.9, -1.15, vPositionW.y);
        float rockAmount = smoothstep(0.14, 0.53, 1.0 - abs(normalW.y));
        vec3 soilColor = toLinearSpace(texture2D(landscapeSoil, vAlbedoUV * 1.3).rgb) * vec3(0.78, 0.79, 0.72);
        vec3 rockColor = toLinearSpace(texture2D(landscapeRock, vAlbedoUV * 0.67).rgb) * vec3(0.79, 0.82, 0.75);
        surfaceAlbedo = mix(surfaceAlbedo, soilColor, max(soilAmount * 0.82, bankAmount * 0.88));
        surfaceAlbedo = mix(surfaceAlbedo, rockColor, rockAmount);
        surfaceAlbedo *= mix(vec3(0.72, 0.78, 0.62), vec3(1.07, 1.04, 0.93), broadPatch);
      `
    };
  }
}

export function createTerrainMaterial(scene: Scene) {
  const existing = scene.getMaterialByName('Непрерывное покрытие ландшафта');
  if (existing) return existing as PBRMaterial;
  const material = new PBRMaterial('Непрерывное покрытие ландшафта', scene);
  material.albedoTexture = new Texture('/textures/ground-albedo.jpg', scene);
  material.bumpTexture = new Texture('/textures/ground-normal.jpg', scene);
  material.bumpTexture.gammaSpace = false;
  material.bumpTexture.level = 0.19;
  for (const texture of [material.albedoTexture, material.bumpTexture] as Texture[]) {
    texture.uScale = 3;
    texture.vScale = 3;
    texture.anisotropicFilteringLevel = 8;
  }
  material.albedoColor.set(0.83, 0.90, 0.74);
  material.emissiveColor.set(0.012, 0.017, 0.011);
  material.roughness = 0.97;
  material.metallic = 0;
  material.maxSimultaneousLights = 3;
  new LandscapeCover(material, scene);
  return material;
}
