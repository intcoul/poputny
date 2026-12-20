import { Camera, Engine, PostProcess, ShaderStore, Texture } from '@babylonjs/core';

export function addGritFilter(camera: Camera, engine: Engine) {
  ShaderStore.ShadersStore['gritFilterFragmentShader'] = `
    precision highp float;
    varying vec2 vUV;
    uniform sampler2D textureSampler;
    uniform vec2 frameSize;
    void main(void) {
      vec2 horizontal = vec2(1.4 / frameSize.x, 0.0);
      vec2 vertical = vec2(0.0, 1.4 / frameSize.y);
      vec3 center = texture2D(textureSampler, vUV).rgb;
      vec3 left = texture2D(textureSampler, clamp(vUV - horizontal, 0.0, 1.0)).rgb;
      vec3 right = texture2D(textureSampler, clamp(vUV + horizontal, 0.0, 1.0)).rgb;
      vec3 up = texture2D(textureSampler, clamp(vUV + vertical, 0.0, 1.0)).rgb;
      vec3 down = texture2D(textureSampler, clamp(vUV - vertical, 0.0, 1.0)).rgb;
      vec3 softened = center * 0.58 + (left + right + up + down) * 0.105;
      vec3 color = vec3(left.r, softened.g, right.b);
      color = mix(softened, color, 0.18);
      color = mix(color, floor(color * 48.0 + 0.5) / 48.0, 0.22);
      gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
    }
  `;
  const grit = new PostProcess('Мягкая плёночная фактура', 'gritFilter', ['frameSize'], null, 1, camera, Texture.BILINEAR_SAMPLINGMODE, engine);
  grit.onApply = effect => effect.setFloat2('frameSize', grit.width, grit.height);
}
