import test from 'node:test';
import assert from 'node:assert/strict';
import { NullEngine, Scene, TransformNode, Vector3, Ray } from '@babylonjs/core';
import { createStationTowns, inStationTown } from './station-towns.ts';

test('промежуточные площади открыты со стороны зала, не перекрывают пути и скрыты на конечных', () => {
  const engine = new NullEngine();
  try {
    const scene = new Scene(engine);
    const town = createStationTowns(scene, new TransformNode('станция', scene));
    for (const name of ['Речная', 'Тихий Бор', 'Степная']) {
      town.show(name);
      assert.ok(town.active());
      assert.ok(town.blocks(4, -38));
      assert.ok(town.blocks(13.9, -34));
      const meshes = scene.meshes.filter(mesh => mesh.isEnabled());
      for (const mesh of meshes) {
        mesh.computeWorldMatrix(true);
        assert.ok(mesh.getBoundingInfo().boundingBox.minimumWorld.x > 2);
      }
      for (let z = -30; z >= -58; z--) {
        assert.equal(town.blocks(7.5, z), false);
        const ray = new Ray(new Vector3(7.5, 2, z), Vector3.Down(), 2);
        assert.ok(meshes.some(mesh => ray.intersectsMesh(mesh).hit));
      }
      assert.equal(inStationTown(name, 34, -45), true);
      assert.equal(inStationTown(name, -10, -45), false);
    }
    for (const name of ['Лесногорск', 'Белогорье']) {
      town.show(name);
      assert.equal(town.active(), false);
      assert.equal(town.blocks(4, -38), false);
      assert.equal(inStationTown(name, 34, -45), false);
      assert.ok(scene.meshes.every(mesh => !mesh.isEnabled()));
    }
  } finally {
    engine.dispose();
  }
});
