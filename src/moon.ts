import { Color3, DirectionalLight, DynamicTexture, Mesh, MeshBuilder, Scene, StandardMaterial, Texture, Vector3 } from '@babylonjs/core';

export function addMoon(scene: Scene) {
  const moon = MeshBuilder.CreateSphere('Луна над ночной дорогой', { diameter: 8.8, segments: 40 }, scene);
  moon.position.set(-355, 156, -110);
  moon.rotation.set(0.08, -1.27, -0.18);
  moon.infiniteDistance = true;
  moon.isPickable = false;
  moon.applyFog = false;

  const surface = new StandardMaterial('Моря и кратеры Луны', scene);
  surface.diffuseTexture = new Texture('/textures/moon-lroc.jpg', scene);
  surface.diffuseColor.set(0.89, 0.85, 0.74);
  surface.emissiveColor.set(0.025, 0.028, 0.03);
  surface.specularColor = Color3.Black();
  surface.maxSimultaneousLights = 1;
  moon.material = surface;

  const sunlight = new DirectionalLight('Солнечный свет только на Луне', new Vector3(-0.92, 0.15, -0.25).normalize(), scene);
  sunlight.includedOnlyMeshes = [moon];
  sunlight.renderPriority = 10;
  sunlight.diffuse.set(1, 0.97, 0.88);
  sunlight.intensity = 2.4;

  const haloTexture = new DynamicTexture('Мягкое лунное гало', { width: 128, height: 128 }, scene, false);
  const context = haloTexture.getContext();
  const haloGradient = context.createRadialGradient(64, 64, 0, 64, 64, 64);
  haloGradient.addColorStop(0, 'rgba(230,224,199,0.12)');
  haloGradient.addColorStop(0.18, 'rgba(218,220,210,0.055)');
  haloGradient.addColorStop(0.5, 'rgba(203,214,214,0.012)');
  haloGradient.addColorStop(1, 'rgba(203,214,214,0)');
  context.fillStyle = haloGradient;
  context.fillRect(0, 0, 128, 128);
  haloTexture.hasAlpha = true;
  haloTexture.update();
  const haloSurface = new StandardMaterial('Рассеянный свет вокруг Луны', scene);
  haloSurface.disableLighting = true;
  haloSurface.emissiveTexture = haloTexture;
  haloSurface.opacityTexture = haloTexture;
  haloSurface.diffuseColor = Color3.Black();
  haloSurface.specularColor = Color3.Black();
  haloSurface.backFaceCulling = false;
  haloSurface.disableDepthWrite = true;
  const halo = MeshBuilder.CreatePlane('Лунный ореол', { size: 39 }, scene);
  halo.position.copyFrom(moon.position).scaleInPlace(1.015);
  halo.billboardMode = Mesh.BILLBOARDMODE_ALL;
  halo.infiniteDistance = true;
  halo.isPickable = false;
  halo.applyFog = false;
  halo.material = haloSurface;

}
