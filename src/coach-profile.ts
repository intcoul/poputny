import { Vector3 } from '@babylonjs/core';

export function roofSection(z: number, lift = 0) {
  const points: Vector3[] = [];
  for (let segment = 0; segment <= 32; segment++) {
    const angle = -Math.PI / 2 + segment * Math.PI / 32;
    points.push(new Vector3(Math.sin(angle) * 1.8, 2.63 + Math.sqrt(Math.max(0, Math.cos(angle))) * 0.39 + lift, z));
  }
  return points;
}

export function windowOutline(side: number, z: number, tall = false) {
  const path: Vector3[] = [];
  for (const corner of [{ z: 0.79, y: 0.48, angle: 0 }, { z: 0.79, y: -0.48, angle: 90 }, { z: -0.79, y: -0.48, angle: 180 }, { z: -0.79, y: 0.48, angle: 270 }]) {
    for (let step = 0; step <= 6; step++) {
      const angle = (corner.angle + step * 15) * Math.PI / 180;
      path.push(new Vector3(side * 1.85, 1.45 + corner.y + (tall && corner.y > 0 ? 0.39 : 0) + Math.cos(angle) * 0.1, z + corner.z + Math.sin(angle) * 0.1));
    }
  }
  path.push(path[0].clone());
  return path;
}

// Two overlapping panels hang from the rail. Offset the hems in depth so
// the centre seam stays closed without the folds intersecting each other.
export function drawnCurtain(side: number) {
  return Array.from({ length: 9 }, (_, row) => {
    const t = row / 8;
    return Array.from({ length: 49 }, (_, column) => {
      const u = column / 48;
      const phase = u * Math.PI * 12 + 0.34 * t * Math.sin(u * 9 + side);
      const fold = Math.sin(phase) * (0.017 + 0.009 * t);
      return new Vector3(fold + side * 0.032, 2.08 - 1.22 * t + 0.006 * t * Math.cos(phase), side * (0.94 * u - 0.018));
    });
  });
}
