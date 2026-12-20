import test from 'node:test';
import assert from 'node:assert/strict';
import { NullEngine, Ray, Scene, TransformNode, Vector3 } from '@babylonjs/core';
import { createAmbientTrain, stationTrainOffset } from './ambient-train.ts';

test('соседний поезд тормозит до полной остановки, стоит и плавно трогается в ту же сторону', () => {
  const z = stationTrainOffset;
  const step = 1 / 60;
  for (let frame = 1; frame < 112 * 60; frame++) {
    const t = frame * step;
    const delta = z(t) - z(t - step);
    assert.ok(delta >= 0 && delta <= 10 * step + 1e-8);
  }
  assert.equal(z(36), z(55));
  assert.equal(z(55), z(73));
  assert.ok(z(36) - z(36 - step) < 0.001);
  assert.ok(z(73 + step) - z(73) < 0.001);
  assert.ok(Math.abs(z(112 - step)) > 255 && Math.abs(z(112)) > 255);
});


test('через стекло с обеих сторон виден объёмный салон, в том числе при встрече в пути', () => {
  const engine = new NullEngine();
  try {
    const scene = new Scene(engine);
    const parent = new TransformNode('Мир', scene);
    const train = createAmbientTrain(scene, parent, new TransformNode('Локомотив', scene));
    const root = scene.getTransformNodeByName('Соседний ночной поезд')!;
    const meshes = root.getChildMeshes();
    assert.ok(meshes.every(mesh => !mesh.isPickable));
    for (const station of [true, false]) {
      train.update(station, !station, 40, 0, 1, 920);
      assert.ok(root.isEnabled());
      for (const mesh of meshes) mesh.computeWorldMatrix(true);
      for (const side of [-1, 1]) {
        const ray = new Ray(new Vector3(-4.5 + side * 4, 1.45, root.position.z + 7.35 - 0.37), new Vector3(-side, 0, 0));
        const hits = scene.multiPickWithRay(ray, mesh => mesh.isDescendantOf(root))!.sort((a, b) => a.distance - b.distance);
        assert.equal(hits[0].pickedMesh!.material!.name, 'Стекло ночного поезда');
        assert.ok(hits[0].pickedMesh!.material!.alpha < 0.1);
        assert.equal(hits[1].pickedMesh!.name, 'Купе и коридоры соседнего поезда');
        assert.ok(hits[1].distance > hits[0].distance + 1);
      }
    }
  } finally {
    engine.dispose();
  }
});

test('встречный кузов остаётся непрозрачным даже у границы видимости', () => {
  const engine = new NullEngine();
  try {
    const scene = new Scene(engine);
    const train = createAmbientTrain(scene, new TransformNode('Мир', scene), new TransformNode('Локомотив', scene));
    const root = scene.getTransformNodeByName('Соседний ночной поезд')!;
    train.update(false, true, 0.05, 0, 0, 920 + 145);
    assert.ok(root.isEnabled());
    assert.ok(root.getChildMeshes().every(mesh => mesh.visibility === 1));
    train.update(true, false, 40, 0, 1, 0);
    train.update(true, false, 0.05, 95, 0.5, 0);
    assert.ok(root.isEnabled());
    assert.ok(root.getChildMeshes().every(mesh => mesh.visibility === 1));
  } finally {
    engine.dispose();
  }
});

test('часть соседних купе закрыта тканью по всей ширине, окно напротив игрока открыто', () => {
  const engine = new NullEngine();
  try {
    const scene = new Scene(engine);
    const train = createAmbientTrain(scene, new TransformNode('Мир', scene), new TransformNode('Локомотив', scene));
    train.update(false, true, 0.05, 0, 0, 920);
    const interior = scene.getMeshByName('Купе и коридоры соседнего поезда')!;
    interior.computeWorldMatrix(true);
    const covered = (z: number, y: number) => scene.pickWithRay(
      new Ray(new Vector3(-2.6, y, z), new Vector3(-1, 0, 0), 0.41), mesh => mesh === interior
    )?.hit;
    for (const dz of [-0.75, -0.28, 0, 0.28, 0.75]) {
      for (const y of [0.95, 1.45, 1.92]) assert.ok(covered(7.35 - 2.4 * 3 + dz, y));
    }
    assert.equal(covered(-20 + 7.35 - 2.4 * 3, 1.45), false);
  } finally {
    engine.dispose();
  }
});

test('звук следует фактической позиции и скорости состава, включая остановку и пропуск пути', () => {
  const engine = new NullEngine();
  try {
    const scene = new Scene(engine);
    const train = createAmbientTrain(scene, new TransformNode('Мир', scene), new TransformNode('Локомотив', scene));
    const root = scene.getTransformNodeByName('Соседний ночной поезд')!;
    for (const [step, speed] of [[20, 10], [8, 5], [8, 0], [37, 0], [8, 5]]) {
      const sound = train.update(true, false, step, 12, 1, 0);
      assert.deepEqual(sound, {x: root.position.x, z: root.position.z, speed});
    }
    const passing = train.update(false, true, 0.05, 0, 0, 920, 20)!;
    assert.equal(passing.z, root.position.z);
    assert.ok(Math.abs(passing.speed - 16.4) < 1e-6);
    assert.equal(train.update(false, true, 0.05, 0, 0, 1500, 20), null);
    assert.equal(root.isEnabled(), false);
  } finally {
    engine.dispose();
  }
});
