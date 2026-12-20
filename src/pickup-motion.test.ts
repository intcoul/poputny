import test from 'node:test';
import assert from 'node:assert/strict';
import { NullEngine, Scene, TransformNode, Vector3 } from '@babylonjs/core';
import { liftFrom } from './pickup-motion.ts';

test('паспорт и сумка завершают подъём даже при округлении интерполяции на предпоследнем кадре', () => {
  const engine = new NullEngine();
  try {
    const scene = new Scene(engine);
    const source = new TransformNode('На столе', scene);
    const held = new TransformNode('Перед глазами', scene);
    held.parent = new TransformNode('Камера', scene);
    for (const fps of [30, 60, 80, 120, 144]) {
      held.position.set(0, -0.08, 0.42);
      held.rotation.set(-0.12, -0.10, -0.06);
      const lift = liftFrom(held, source, Vector3.One());
      let elapsed = 0;
      while (elapsed < 0.95) {
        elapsed += 1 / fps;
        const t = Math.min(1, elapsed / 0.95);
        lift(t);
        if (t < 1) assert.ok(held.rotationQuaternion);
      }
      assert.equal(held.rotationQuaternion, null);
      assert.ok(held.rotation.equalsWithEpsilon(new Vector3(-0.12, -0.10, -0.06)));
      assert.ok(held.position.equalsWithEpsilon(new Vector3(0, -0.08, 0.42)));
    }
  } finally {
    engine.dispose();
  }
});
