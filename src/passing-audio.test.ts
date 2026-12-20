import test from 'node:test';
import assert from 'node:assert/strict';
import { passingMix } from './passing-audio.ts';

const right = { x: 1, z: 0 };

test('встречный состав слышен слева, при повороте направо относительно слушателя, и затихает вдали', () => {
  const near = passingMix(-4.5, -1.6, 0, right, 19, 23, 'carriage');
  const turned = passingMix(-4.5, -1.6, 0, { x: -1, z: 0 }, 19, 23, 'carriage');
  assert.ok(near.wheels.pan < -0.25);
  assert.equal(turned.wheels.pan, -near.wheels.pan);
  assert.equal(turned.wheels.level, near.wheels.level);
  for (const z of [-180, 180]) {
    const far = passingMix(-4.5, -1.6, z, right, 19, 23, 'carriage');
    assert.equal(far.wheels.level, 0);
    assert.equal(far.motor.level, 0);
  }
});

test('электровоз проходит первым, стук продолжается вдоль вагонов и понижается по тону', () => {
  const mix = (z: number) => passingMix(-5, -1.6, z, { x: 0, z: 1 }, 18, 22, 'outside');
  assert.ok(mix(-38.5).motor.level > mix(0).motor.level);
  assert.ok(mix(0).wheels.level > mix(-38.5).wheels.level);
  assert.ok(mix(-55).wheels.pan < 0 && mix(55).wheels.pan > 0);
  assert.ok(mix(-55).wheels.rate > mix(55).wheels.rate);
  assert.ok(mix(-55).motor.rate > mix(55).motor.rate);
});

test('на стоянке колёса молчат даже из движущегося вагона, остаётся тихий гул у локомотива', () => {
  const parked = passingMix(-5, -1.6, -38.5, right, 0, 16, 'carriage');
  assert.equal(parked.wheels.level, 0);
  assert.ok(parked.motor.level > 0);
});

test('стекло, стены вокзала и перекрытие перехода ослабляют шум и высокие частоты', () => {
  const [outside, carriage, hall, tunnel] = (['outside', 'carriage', 'hall', 'tunnel'] as const)
    .map(room => passingMix(-5, -1.6, 0, right, 10, 0, room).wheels);
  for (const indoor of [carriage, hall, tunnel]) {
    assert.ok(indoor.level < outside.level && indoor.cutoff < outside.cutoff);
  }
  assert.ok(tunnel.cutoff < carriage.cutoff);
});
