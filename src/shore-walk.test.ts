import assert from 'node:assert/strict';
import test from 'node:test';
import { shoreWalk } from './shore-walk.ts';
import { shoreBay, shoreDeparture, shoreExit, shoreSeat } from './taxi-parking.ts';

const start = { ...shoreExit };
const look = { x: 0, y: 0, z: 0 };

test('the finale starts on the seaward sand and looks right at the taxi before returning to the sea', () => {
  assert.ok(start.z >= 0 && shoreBay.z < -3 && shoreBay.x > start.x, 'the passenger must stand on sand with the parked taxi behind and to the right');
  assert.ok(Math.hypot(start.x - shoreSeat.x, shoreSeat.z - start.z) < 4, 'the seat must be only a few steps away');
  const first = shoreWalk(start, look, 0);
  assert.deepEqual([first.x, first.y, first.z, first.pitch, first.yaw], [start.x, start.y, start.z, look.x, look.y]);
  for (const seconds of [0.8, 2, 3.6, 4.89]) {
    const pose = shoreWalk(start, look, seconds);
    assert.deepEqual([pose.x, pose.z], [start.x, start.z], 'watching and turning must not move the passenger');
    assert.equal(pose.step, -1);
  }
  const watching = shoreWalk(start, look, 2.5);
  assert.ok(watching.yaw > 2.7 && watching.yaw < 2.76, 'match the reference look back over the right shoulder');
  const car = shoreDeparture(2.5);
  const towardTaxi = Math.atan2(car.x - watching.x, car.z - watching.z);
  assert.ok(Math.cos(watching.yaw - towardTaxi) > 0.8, 'the departing taxi must stay in the shot');
  const facingSea = shoreWalk(start, look, 4.9);
  assert.ok(Math.abs(facingSea.yaw) < 0.01, 'turn back to the sea instead of continuing through a full circle');
});

test('five evenly spaced slow steps cover a short stretch of sand before sitting', () => {
  const footsteps: { step: number; time: number }[] = [];
  let last = shoreWalk(start, look, 0);
  let travelled = 0;
  const fps = 120;
  for (let frame = 1; frame <= 13 * fps; frame++) {
    const time = frame / fps;
    const pose = shoreWalk(start, look, time);
    const distance = Math.hypot(pose.x - last.x, pose.z - last.z);
    travelled += distance;
    assert.ok(distance * fps < 1.6, 'the short walk must never become a hurried run');
    if (pose.step >= 0 && pose.step !== last.step) {
      assert.ok(time >= 4.9 && time < 9.4);
      assert.ok(pose.z >= 0, 'all footsteps belong on the beach');
      footsteps.push({ step: pose.step, time });
    }
    last = pose;
  }
  assert.equal(footsteps.length, 5);
  assert.equal(new Set(footsteps.map(footstep => footstep.step)).size, 5);
  for (let index = 1; index < footsteps.length; index++) {
    const interval = footsteps[index].time - footsteps[index - 1].time;
    assert.ok(interval > 0.85 && interval < 0.95, 'steps should keep an unhurried, even cadence');
  }
  assert.ok(travelled > 3 && travelled < 4);
  const arriving = shoreWalk(start, look, 9.4);
  assert.ok(Math.hypot(arriving.x - shoreSeat.x, arriving.z - shoreSeat.z) < 1e-8);
  assert.ok(arriving.y > 1.6 && !arriving.done, 'the passenger must stop walking before sitting down');
  const sitting = shoreWalk(start, look, 10.75);
  assert.ok(Math.hypot(sitting.x - shoreSeat.x, sitting.z - shoreSeat.z) < 1e-8);
  assert.ok(sitting.y > 0.88 && sitting.y < arriving.y && !sitting.done);
  assert.ok(last.done && Math.abs(last.y - 0.88) < 1e-8);
  assert.ok(Math.hypot(last.x - shoreSeat.x, last.z - shoreSeat.z) < 1e-8);
});

test('watching, turning and sitting remain continuous for different exit viewing angles', () => {
  for (const yaw of [look.y, -Math.PI / 2, Math.PI, 4 * Math.PI + 0.1]) {
    let last = shoreWalk(start, { ...look, y: yaw }, 0);
    assert.equal(last.yaw, yaw);
    for (let frame = 1; frame <= 13 * 120; frame++) {
      const current = shoreWalk(start, { ...look, y: yaw }, frame / 120);
      assert.ok([current.x, current.y, current.z, current.yaw, current.pitch].every(Number.isFinite));
      assert.ok(Math.abs(current.yaw - last.yaw) < 0.1, 'the camera must not jump across the angle wrap');
      assert.ok(Math.abs(current.pitch - last.pitch) < 0.02);
      assert.ok(Math.abs(current.y - last.y) < 0.02);
      last = current;
    }
    assert.ok(Math.abs(Math.sin(last.yaw + 0.025)) < 1e-8 && Math.cos(last.yaw) > 0);
  }
});
