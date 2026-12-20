import { MeshBuilder, type Scene, Vector3 } from '@babylonjs/core';

// Sink each end halfway into the 4 mm ceramic wall, following its taper.
export function mugHandle(scene: Scene, baseRadius: number) {
  const path = Array.from({ length: 25 }, (_, i) => {
    const angle = Math.PI * i / 24;
    const y = 0.05 + 0.027 * Math.cos(angle);
    const wall = baseRadius + 0.008 * y / 0.09;
    return new Vector3(wall - 0.002 + 0.036 * Math.sin(angle), y, 0);
  });
  return MeshBuilder.CreateTube('Ручка кружки', { path, radius: 0.005, tessellation: 12 }, scene);
}
