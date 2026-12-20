import test from 'node:test';
import assert from 'node:assert/strict';
import { stationFloor, restoredPlatformX } from './station-walk.ts';

test('переход связывает три платформы, с обеих дальних есть спуск на запасной путь', () => {
  const path = [[5.6, 11], [5.6, 25.7], [-10.5, 25.7], [-10.5, 11],
    [-13.5, 11], [-13.5, 64], [-16.5, 64], [-16.5, -10], [-16.5, 64],
    [-19.5, 64], [-19.5, 11], [-22.5, 11], [-22.5, 25.7], [5.6, 25.7], [5.6, 11]];
  for (const step of [0.03, 0.198]) {
    let floor = 0;
    for (let i = 1; i < path.length; i++) {
      const [x, z] = path[i - 1], dx = path[i][0] - x, dz = path[i][1] - z;
      const n = Math.ceil(Math.hypot(dx, dz) / step);
      for (let j = 1; j <= n; j++) {
        const next = stationFloor(x + dx * j / n, z + dz * j / n, floor);
        assert.ok(next !== null, 'отрезок ' + i);
        floor = next;
      }
    }
    assert.equal(floor, 0);
  }
});

test('пол перехода отделён от перрона, через перила и на действующий путь пройти нельзя', () => {
  assert.equal(stationFloor(5.6, 25, 0), 0);
  assert.equal(stationFloor(5.6, 25, -4.5), -4.5);
  assert.equal(stationFloor(5.6, 18, 0), null);
  assert.equal(stationFloor(-16.5, 31, 0), null);
  assert.equal(stationFloor(-4.5, 11, 0), null);
  assert.equal(stationFloor(0, 25, 0), null);
});

test('третья платформа доступна для прогулок через переход, поверху прохода нет', () => {
  let x = 5.6, z = -10.8, height = 0;
  for (const [tx, tz] of [[5.6, 25.7], [-22.5, 25.7], [-22.5, 11], [-24.6, 11], [-24.6, -10.7], [-26, -10.7]]) {
    const steps = Math.ceil(Math.hypot(tx - x, tz - z) / 0.14);
    for (let i = steps; i > 0; i--) {
      x += (tx - x) / i;
      z += (tz - z) / i;
      const floor = stationFloor(x, z, height);
      assert.notEqual(floor, null);
      height = floor!;
    }
  }
  assert.equal(height, 0);
  for (let z = -59; z <= 70; z += 0.25) assert.equal(stationFloor(0, z, 0), null);
});

test('к вагону на первом пути есть прямой проход от вокзала без спуска под пути', () => {
  for (let z = -20; z <= -10.7; z += 0.1) assert.equal(stationFloor(7.5, z, 0), 0);
  for (let x = 7.5; x >= 2.75; x -= 0.1) assert.equal(stationFloor(x, -10.7, 0), 0);
});

test('старое сохранение в дверях на третьем пути переносится на перрон, прогулки остаются на месте', () => {
  assert.equal(restoredPlatformX(-26.8, -10.7, true), 3.1);
  assert.equal(restoredPlatformX(-25.5, -10.7, true), -25.5);
  assert.equal(restoredPlatformX(2.1, -10.7, true), 2.1);
  assert.equal(restoredPlatformX(2.1, -10.7, false), 3.1);
});
