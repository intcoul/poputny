import assert from 'node:assert/strict';
import test from 'node:test';
import { NullEngine, Scene, VertexBuffer } from '@babylonjs/core';
import { mugHandle } from './mug-handle.ts';

test('оба конца ручки входят в стенку кружки, не выступая внутрь', () => {
  const engine = new NullEngine();
  try {
    const scene = new Scene(engine);
    for (const [base, innerBase, floor, rim] of [[0.035, 0.031, 0.008, 0.093], [0.033, 0.030, 0.009, 0.094]]) {
      const points = mugHandle(scene, base).getVerticesData(VertexBuffer.PositionKind)!;
      let upper = false, lower = false;
      for (let i = 0; i < points.length; i += 3) {
        const y = points[i + 1], radius = Math.hypot(points[i], points[i + 2]);
        const inside = innerBase + (base + 0.004 - innerBase) * (y - floor) / (rim - floor);
        assert.ok(radius > inside, 'ручка пересекает внутреннюю поверхность');
        if (radius < base + 0.008 * y / 0.09) {
          if (y > 0.05) upper = true;
          else lower = true;
        }
      }
      assert.ok(upper && lower, 'оба крепления должны касаться стенки');
    }
  } finally {
    engine.dispose();
  }
});
