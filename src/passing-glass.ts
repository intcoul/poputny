import {
  Color4, MaterialPluginBase, type Mesh, type PBRMaterial, RenderTargetTexture,
  ShaderMaterial, type SmartArray, Texture, type UniformBuffer
} from '@babylonjs/core';

// Only the single batched interior mesh goes into this small image. Sampling it
// on the furniture itself leaves the frames, platform and player's window sharp.
export class PassingGlass extends MaterialPluginBase {
  private readonly image: RenderTargetTexture;
  private readonly paint: ShaderMaterial;

  constructor(material: PBRMaterial, interior: Mesh) {
    super(material, 'Свет сквозь стекло соседнего поезда', 182, {});
    const scene = interior.getScene();
    this.paint = new ShaderMaterial('Цвет обстановки за стеклом', scene, {
      vertexSource: `
        precision highp float;
        attribute vec3 position;
        attribute vec4 color;
        uniform mat4 worldViewProjection;
        varying vec3 tint;
        void main() {
          gl_Position = worldViewProjection * vec4(position, 1.0);
          tint = color.rgb;
        }`,
      fragmentSource: `
        precision highp float;
        varying vec3 tint;
        void main() {
          // Preserve shadow detail in an eight-bit texture.
          gl_FragColor = vec4(sqrt(tint), 1.0);
        }`
    }, { attributes: ['position', 'color'], uniforms: ['worldViewProjection'] });
    this.image = new RenderTargetTexture('За окнами соседнего поезда', { width: 640, height: 360 }, scene, {
      generateMipMaps: false, doNotChangeAspectRatio: true, samplingMode: Texture.BILINEAR_SAMPLINGMODE
    });
    this.image.noPrePassRenderer = true;
    this.image.renderParticles = false;
    this.image.clearColor = new Color4(0, 0, 0, 0);
    this.image.renderList = [interior];
    this.image.setMaterialForRendering(interior, this.paint);
    // Let Babylon schedule this pass only when the interior is in view.
    this.registerForExtraEvents = true;
    this._enable(true);
  }

  hasRenderTargetTextures() { return true; }
  fillRenderTargetTextures(targets: SmartArray<RenderTargetTexture>) { targets.push(this.image); }
  getSamplers(samplers: string[]) { samplers.push('coachImage'); }
  bindForSubMesh(buffer: UniformBuffer) { buffer.setTexture('coachImage', this.image); }
  dispose() { this.image.dispose(); this.paint.dispose(); }

  getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType === 'vertex') return {
      CUSTOM_VERTEX_DEFINITIONS: 'varying vec4 coachClip;',
      CUSTOM_VERTEX_MAIN_END: 'coachClip = gl_Position;'
    };
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
        varying vec4 coachClip;
        uniform sampler2D coachImage;
      `,
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: `
        vec2 uvCoach = 0.5 + 0.5 * coachClip.xy / coachClip.w;
        float throughGlass = smoothstep(0.6, 6.0, distance(vEyePosition.xyz, vPositionW));
        vec2 spread = mix(0.86, 1.55, throughGlass) / vec2(640.0, 360.0);
        vec4 haze = 4.0 * texture2D(coachImage, uvCoach)
          + 2.0 * texture2D(coachImage, uvCoach + vec2(spread.x, 0.0))
          + 2.0 * texture2D(coachImage, uvCoach - vec2(spread.x, 0.0))
          + 2.0 * texture2D(coachImage, uvCoach + vec2(0.0, spread.y))
          + 2.0 * texture2D(coachImage, uvCoach - vec2(0.0, spread.y))
          + texture2D(coachImage, uvCoach + spread)
          + texture2D(coachImage, uvCoach - spread)
          + texture2D(coachImage, uvCoach + vec2(spread.x, -spread.y))
          + texture2D(coachImage, uvCoach + vec2(-spread.x, spread.y));
        vec3 soft = haze.rgb / max(haze.a, 0.001);
        float amount = mix(0.66, 0.98, throughGlass) * smoothstep(0.0, 10.0, haze.a);
        surfaceAlbedo = mix(surfaceAlbedo, soft * soft, amount);
        surfaceAlbedo = mix(surfaceAlbedo, vec3(0.024, 0.033, 0.043), 0.05 + 0.15 * throughGlass);
      `
    };
  }
}
