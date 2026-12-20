import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from '@babylonjs/core';
import { berthMotion, restaurantSeatMotion } from './berth-motion.ts';

test('посадка и вставание с обеих полок остаются внутри выбранного купе', () => {
  const pose = (position: Vector3) => ({ position, rotation: Vector3.Zero(), fov: 1.08 });
  for (const center of [-6.5, 0.7, 24.9, 28.5]) {
    for (const side of [-1, 1]) {
      const walk = pose(new Vector3(1, 1.64, center));
      const sit = pose(new Vector3(-1.1, 1.27, center + side * 1.12));
      for (const motion of [berthMotion(walk, sit, 'walk', 'sit', center), berthMotion(sit, walk, 'sit', 'walk', center)]) {
        const camera = pose(Vector3.Zero());
        for (let frame = 0; frame < 240; frame++) {
          const done = motion.update(camera, 1 / 60);
          assert.ok(Math.abs(camera.position.z - center) < 1.3);
          if (done) break;
        }
        assert.ok(camera.position.equalsWithEpsilon(motion.to.position));
      }
    }
  }
});

test('в вагоне-ресторане посадка и вставание проходят со стороны прохода', () => {
  const center = 49.9;
  const pose = (position: Vector3) => ({ position, rotation: Vector3.Zero(), fov: 1.08 });
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) {
      const walk = pose(new Vector3(0, 1.64, center + end * 0.1));
      const sit = pose(new Vector3(side * 1.08, 1.24, center + end * 0.9));
      for (const motion of [restaurantSeatMotion(walk, sit, true), restaurantSeatMotion(sit, walk, false)]) {
        const camera = pose(Vector3.Zero());
        for (let frame = 0; frame < 180; frame++) {
          const done = motion.update(camera, 1 / 60);
          const { x, y, z } = camera.position;
          if (Math.abs(z - center) < 0.515) assert.ok(Math.abs(x) < 0.635);
          assert.ok(y > 1.23 && y < 1.68);
          if (done) break;
        }
        assert.ok(camera.position.equalsWithEpsilon(motion.to.position));
      }
    }
  }
});
