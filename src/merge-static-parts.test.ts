import test from 'node:test';
import assert from 'node:assert/strict';
import { MeshBuilder, NullEngine, Scene, StandardMaterial, TransformNode, Vector3 } from '@babylonjs/core';
import { mergeStaticParts } from './merge-static-parts.ts';

test('кузов остаётся на уровне двери при появлении и повороте такси во дворе', () => {
  const engine = new NullEngine();
  try {
    const scene = new Scene(engine);
    const pose = new TransformNode('двор', scene);
    pose.position.set(-27, -6.1, -94);
    pose.rotation.y = Math.PI / 2;
    const car = new TransformNode('такси', scene);
    car.parent = pose;
    car.setEnabled(false);
    const paint = new StandardMaterial('эмаль', scene);
    for (const z of [-1, 1, 0]) {
      const panel = MeshBuilder.CreateBox('панель', {}, scene);
      panel.parent = car;
      panel.material = paint;
      panel.position.set(0, 0.8, z);
      if (!z) panel.metadata = { interaction: 'home-taxi-door' };
    }
    mergeStaticParts(car);
    car.setEnabled(true);
    const meshes = car.getChildMeshes();
    assert.equal(meshes.length, 2);
    assert.ok(meshes.some(m => m.metadata?.interaction === 'home-taxi-door'));
    for (const yaw of [Math.PI / 2, 0.45, 0]) {
      pose.rotation.y = yaw;
      pose.position.z += 32;
      for (const mesh of meshes) {
        mesh.computeWorldMatrix(true);
        const centre = mesh.getBoundingInfo().boundingBox.centerWorld;
        assert.ok(Vector3.Distance(centre, pose.position.add(new Vector3(0, 0.8, 0))) < 0.0001);
      }
    }
  } finally {
    engine.dispose();
  }
});
