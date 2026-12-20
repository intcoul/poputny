import { UniversalCamera, Vector3 } from '@babylonjs/core';

type View = 'walk' | 'sit' | 'lie' | 'upper' | 'board';
type Pose = { position: Vector3; rotation: Vector3; fov: number };

export function cameraPose(camera: UniversalCamera): Pose {
  return { position: camera.position.clone(), rotation: camera.rotation.clone(), fov: camera.fov };
}

// In both directions the head must clear the guard before crossing the bunk
// edge. Walking, sitting and lying all meet in the gap between the bunks.
function waypoints(view: View, point: Vector3, center: number) {
  const side = point.z < center ? -1 : 1;
  if (view === 'upper') return [
    new Vector3(0.06, 1.58, center),
    new Vector3(0.02, 1.97, center + side * 0.07),
    new Vector3(-0.14, 2.34, center + side * 0.27),
    new Vector3(-0.49, 2.32, center + side * 0.45)
  ];
  if (view === 'lie') return [new Vector3(-0.22, 1.34, center + side * 0.42), new Vector3(-0.34, 1.16, center + side * 0.74)];
  if (view === 'sit') return [new Vector3(-0.42, 1.47, center + side * 0.27)];
  return point.x > 0.65 ? [new Vector3(0.55, 1.64, center)] : [];
}

export function berthMotion(from: Pose, to: Pose, previous: View, next: View, center: number) {
  const upper = previous === 'upper' || next === 'upper';
  const sameLower = !upper && previous !== 'walk' && next !== 'walk' &&
    (from.position.z < center) === (to.position.z < center);
  const points = [from.position, ...(sameLower ? [] : [
    ...waypoints(previous, from.position, center).reverse(),
    new Vector3(-0.14, 1.59, center),
    ...waypoints(next, to.position, center)
  ]), to.position];
  return posePath(from, to, points, { min: upper ? 2.05 : 1.08, max: 3.3, speed: 1.45, bend: upper ? 0.20 : 0.12, bank: 0.026 });
}

export function restaurantSeatMotion(from: Pose, to: Pose, sitting: boolean) {
  const seat = sitting ? to.position : from.position;
  const walk = sitting ? from.position : to.position;
  const side = Math.sign(seat.x);
  // Stay in the aisle until level with the selected chair. Moving diagonally
  // from the table's centre would pass through the edge of the tabletop.
  const approach = [
    walk,
    new Vector3(Math.max(-0.38, Math.min(0.38, walk.x)), walk.y, walk.z),
    new Vector3(side * 0.38, walk.y, seat.z),
    new Vector3(side * 0.69, walk.y - 0.045, seat.z),
    seat
  ];
  return posePath(from, to, sitting ? approach : approach.reverse(), { min: 1.15, max: 2.8, speed: 1.28, bend: 0.095, bank: 0.012 });
}

function posePath(from: Pose, to: Pose, points: Vector3[], pacing: { min: number; max: number; speed: number; bend: number; bank: number }) {
  const times = [0];
  for (let i = 1; i < points.length; i++) {
    times.push(times[i - 1] + Math.max(0.05, Vector3.Distance(points[i - 1], points[i])));
  }
  const length = times.at(-1)!;
  const duration = Math.min(pacing.max, Math.max(pacing.min, length / pacing.speed));
  const yaw = to.rotation.y - from.rotation.y;
  const turn = Math.atan2(Math.sin(yaw), Math.cos(yaw));
  let elapsed = 0;
  return {
    to,
    update(camera: UniversalCamera, dt: number) {
      elapsed += dt;
      const t = Math.min(1, elapsed / duration);
      const u = t * t * (3 - 2 * t);
      const distance = u * length;
      let i = 0;
      while (i < points.length - 2 && times[i + 1] < distance) i++;
      const span = times[i + 1] - times[i];
      const v = (distance - times[i]) / span;
      const tangent = (j: number) => {
        if (!j || j === points.length - 1) return Vector3.Zero();
        return points[j + 1].subtract(points[j - 1]).scale(span / (times[j + 1] - times[j - 1]));
      };
      camera.position.copyFrom(Vector3.Hermite(points[i], tangent(i), points[i + 1], tangent(i + 1), v));
      const bend = Math.sin(Math.PI * t);
      camera.rotation.set(from.rotation.x + (to.rotation.x - from.rotation.x) * u + bend * pacing.bend,
        from.rotation.y + turn * u, from.rotation.z + (to.rotation.z - from.rotation.z) * u + pacing.bank * bend * Math.sin(2 * Math.PI * t));
      camera.fov = from.fov + (to.fov - from.fov) * u;
      return t >= 1;
    }
  };
}
