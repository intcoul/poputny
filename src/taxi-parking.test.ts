import test from 'node:test';
import assert from 'node:assert/strict';
import { shoreApproach, shoreBay, shoreDeparture, shoreExit, shoreSeat } from './taxi-parking.ts';

test('the beach approach reaches the same drop-off used by the departure scene', () => {
  const approach = shoreApproach(-34), parked = shoreApproach(shoreBay.z);
  assert.ok(Math.abs(approach.x) < 1e-8 && Math.abs(approach.yaw) < 1e-8);
  assert.ok(Math.abs(parked.x - shoreBay.x) < 1e-8 && Math.abs(parked.yaw) < 1e-8);
  assert.ok(shoreBay.z + 2.5 < -3, 'the taxi must stop on the apron, before its seaward edge');
  assert.ok(shoreExit.z >= 0 && shoreBay.x > shoreExit.x, 'the cinematic exit belongs on the sand with the taxi to the right');
  assert.ok(shoreSeat.z - shoreExit.z < 4, 'sitting by the sea must still take only five slow steps');
  for (const seconds of [0, 0.6, 1.2]) {
    const car = shoreDeparture(seconds);
    assert.deepEqual([car.x, car.z], [shoreBay.x, shoreBay.z]);
    assert.equal(car.distance, 0);
    assert.equal(car.speed, 0);
    assert.equal(car.done, false);
  }
});

test('the stylized taxi merges onto the road without a U-turn and is gone by eight seconds', () => {
  let last = shoreDeparture(1.2);
  for (let frame = 1; frame <= 6 * 120; frame++) {
    const seconds = 1.2 + frame / 120;
    const car = shoreDeparture(seconds);
    assert.ok(car.x <= last.x && car.x >= 0.75, 'merge toward the lane without swerving back');
    assert.ok(car.z < last.z);
    assert.ok(Math.abs((last.z - car.z) * 120 - 12) < 1e-8);
    assert.ok(car.speed >= 12 && car.speed < 12.6);
    assert.ok(Math.cos(car.yaw) < -0.95, 'the departing double keeps facing away from the beach');
    const direction = Math.atan2(car.x - last.x, car.z - last.z);
    assert.ok(Math.cos(direction - car.yaw) > 0.9999, 'the car must face along its path');
    assert.equal(car.done, false);
    last = car;
  }
  assert.ok(shoreBay.z - shoreDeparture(3).z > 20, 'the taxi should already be distant when the passenger watches it');
  assert.equal(shoreDeparture(7.99).done, false);
  const departed = shoreDeparture(8);
  assert.equal(departed.done, true);
  assert.ok(shoreBay.z - departed.z >= 75);
  assert.equal(departed.speed, 0);
  assert.deepEqual(shoreDeparture(60), departed, 'the hidden taxi must not continue drifting indefinitely');
});

test('the whole taxi stays on the apron and the narrower asphalt road throughout departure', () => {
  for (let frame = 0; frame <= 8 * 120; frame++) {
    const car = shoreDeparture(frame / 120);
    // Conservative footprint including the bumpers and mirrors.
    for (const localX of [-1.25, 1.25]) {
      for (const localZ of [-2.5, 3.2]) {
        const x = car.x + localX * Math.cos(car.yaw) + localZ * Math.sin(car.yaw);
        const z = car.z - localX * Math.sin(car.yaw) + localZ * Math.cos(car.yaw);
        const onApron = x >= -7 && x <= 11 && z >= -27 && z <= -3;
        const onRoad = x >= -5 && x <= 3.5 && z >= -175 && z <= -27;
        assert.ok(onApron || onRoad, `body corner left the asphalt at ${frame / 120}s: ${x}, ${z}`);
      }
    }
  }
});
