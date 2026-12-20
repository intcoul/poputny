import test from 'node:test';
import assert from 'node:assert/strict';
import { createTrainSway } from './train-sway.ts';

const jointHalf = 0.64;
const isStill = (sway: ReturnType<typeof createTrainSway>) =>
  Object.values(sway.offset).every(value => value === 0);

test('камера качается только внутри межвагонного перехода', () => {
  const cabin = createTrainSway(jointHalf);
  const joint = createTrainSway(jointHalf);
  const threshold = createTrainSway(jointHalf);
  let jointRoll = 0;
  let thresholdRoll = 0;
  for (let frame = 0; frame < 720; frame++) {
    cabin.update(1 / 60, 1, 4);
    joint.update(1 / 60, 1, 0);
    threshold.update(1 / 60, 1, jointHalf - 0.04);
    assert.ok(isStill(cabin));
    jointRoll = Math.max(jointRoll, Math.abs(joint.offset.roll));
    thresholdRoll = Math.max(thresholdRoll, Math.abs(threshold.offset.roll));
  }
  assert.ok(jointRoll > 0.008 && jointRoll < 0.01);
  assert.ok(thresholdRoll > 0 && thresholdRoll < jointRoll / 5);
  joint.update(1 / 60, 1, jointHalf);
  assert.ok(isStill(joint));
});

test('качка в межвагонном переходе ослабевает при торможении и затихает на остановке', () => {
  const joint = createTrainSway(jointHalf);
  const slowing = createTrainSway(jointHalf);
  let jointRoll = 0;
  let slowRoll = 0;
  for (let frame = 0; frame < 720; frame++) {
    joint.update(1 / 60, 1, 0);
    slowing.update(1 / 60, 0.3, 0);
    jointRoll = Math.max(jointRoll, Math.abs(joint.offset.roll));
    slowRoll = Math.max(slowRoll, Math.abs(slowing.offset.roll));
  }
  assert.ok(slowRoll > 0 && slowRoll < jointRoll / 3);
  joint.update(1 / 60, 0, 0);
  assert.ok(!isStill(joint));
  for (let frame = 0; frame < 270; frame++) joint.update(1 / 60, 0, 0);
  assert.ok(isStill(joint));
});
