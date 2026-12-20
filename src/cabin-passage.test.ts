import test from 'node:test';
import assert from 'node:assert/strict';
import { cabinCenter, cabinFurnitureBlocks, cabinStepZ, tableDepth } from './cabin-passage.ts';

test('центральная часть столика перекрывает путь к окну', () => {
  assert.equal(tableDepth, 0.68);
  for (const offset of [-0.20, 0, 0.20]) {
    const z = cabinCenter + offset;
    assert.equal(cabinStepZ(-0.63, z, -0.10), z);
    assert.ok(cabinFurnitureBlocks(-0.73, z));
    assert.ok(cabinFurnitureBlocks(-1.2, z));
  }
});

test('с обоих краёв можно протиснуться до окна и вернуться, не проходя сквозь полки', () => {
  for (const side of [-1, 1]) for (const step of [0.016, 0.095, 0.165]) {
    let x = -0.35, z = cabinCenter + side * 0.28;
    for (let frame = 0; frame < 120 && x > -1.4; frame++) {
      z = cabinStepZ(x, z, -step);
      assert.ok(!cabinFurnitureBlocks(x, z));
      if (!cabinFurnitureBlocks(x - step, z)) x -= step;
    }
    assert.ok(x <= -1.4);
    assert.ok(!cabinFurnitureBlocks(-1.48, z));
    assert.ok(cabinFurnitureBlocks(-1.2, cabinCenter + side * 0.55));
    for (; x < 0; x += step) assert.ok(!cabinFurnitureBlocks(x, z));
  }
});
