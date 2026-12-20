import test from 'node:test';
import assert from 'node:assert/strict';
import { NullEngine, Scene, UniversalCamera, Vector3 } from '@babylonjs/core';
import { bedsideShade, morningActions } from './morning-actions.ts';

test('герой смотрит в окно, включает лампу лёжа и только потом встаёт', () => {
  const engine = new NullEngine();
  try {
    const scene = new Scene(engine);
    const camera = new UniversalCamera('Взгляд', new Vector3(-1.86, 1.02, -1.25), scene);
    camera.setTarget(new Vector3(-2.9, 1.22, 0.75));
    const start = camera.position.clone();
    const glance = camera.rotation.clone();
    const morning = morningActions(camera);
    morning.begin('wake');
    assert.equal(morning.update('wake', 2.2), false);
    assert.ok(camera.rotation.equals(glance));
    assert.equal(morning.update('wake', 1.5), false);
    const halfway = camera.rotation.y;
    assert.equal(morning.update('wake', 1.5), false);
    const facingLamp = camera.rotation.clone();
    assert.ok(glance.y < halfway && halfway < facingLamp.y);
    assert.equal(morning.update('wake', 0.49), false);
    assert.ok(camera.rotation.equals(facingLamp));
    assert.equal(morning.update('wake', 0.011), true);
    assert.ok(camera.rotation.equals(facingLamp));
    assert.ok(camera.position.equals(start));
    const lamp = bedsideShade.subtract(camera.position).normalize();
    assert.ok(Vector3.Dot(camera.getForwardRay().direction, lamp) > 0.99);
    assert.equal(morning.update('wake', 60), true);
    assert.ok(camera.position.equals(start));
    morning.begin('rise');
    assert.equal(morning.update('rise', 1), false);
    assert.ok(camera.position.y > start.y && camera.position.y < 1.64);
    assert.equal(morning.update('rise', 2), true);
    assert.ok(Math.abs(camera.position.y - 1.64) < 0.001);
  } finally {
    engine.dispose();
  }
});
