import { MeshBuilder, Vector3, type Material, type Scene, type TransformNode } from '@babylonjs/core';

// The grip in driver.glb is posed around this rim in the driver's local space.
// Both taxi models use the same pose at different scales.
export function addSteeringWheel(scene: Scene, car: TransformNode, origin: Vector3, scale: number, leather: Material, trim: Material) {
  const tilt = 0.22;
  const center = origin.add(new Vector3(0, 0.855, 0.590).scale(scale));
  const wheel = MeshBuilder.CreateTorus('Steering wheel', { diameter: 0.36 * scale, thickness: 0.034 * scale, tessellation: 40 }, scene);
  wheel.position.copyFrom(center);
  wheel.rotation.x = Math.PI / 2 + tilt;
  wheel.material = leather;
  wheel.parent = car;
  function point(x: number, up: number, forward = 0) {
    return center.add(new Vector3(x, up * Math.cos(tilt) - forward * Math.sin(tilt), up * Math.sin(tilt) + forward * Math.cos(tilt)).scale(scale));
  }
  for (const end of [point(-0.174, -0.046), point(0.174, -0.046), point(0, -0.18)]) {
    const spoke = MeshBuilder.CreateTube('Steering wheel spoke', { path: [center, end], radius: 0.015 * scale, tessellation: 10 }, scene);
    spoke.material = trim;
    spoke.parent = car;
  }
  const hub = MeshBuilder.CreateSphere('Steering wheel airbag', { diameterX: 0.15 * scale, diameterY: 0.12 * scale, diameterZ: 0.074 * scale, segments: 12 }, scene);
  hub.position.copyFrom(center);
  hub.rotation.x = tilt;
  hub.material = leather;
  hub.parent = car;
  const column = MeshBuilder.CreateTube('Рулевая колонка', { path: [center, point(0, 0, 0.26)], radius: 0.038 * scale, tessellation: 12 }, scene);
  column.material = leather;
  column.parent = car;
}
