import assert from 'node:assert/strict';
import test from 'node:test';
import { beltEnd, beltStart, curtainPositions, stripAngle, stripLength } from './conveyor.ts';

test('обе шторки пропускают корпус и ручки сумки и успевают закрыться до выдачи', () => {
  for (const z of curtainPositions) {
    for (let strip = 0; strip < 7; strip++) {
      assert.ok(!stripAngle(beltStart - z, strip));
      assert.ok(!stripAngle(beltEnd - z, strip));
      for (let mm = 0; mm <= (beltEnd - beltStart) * 1000; mm++) {
        const distance = beltStart + mm / 1000 - z;
        const angle = -stripAngle(distance, strip);
        if (strip === 0 || strip === 6) {
          assert.ok(!angle);
          continue;
        }
        // Intersect the portion below the top of the luggage with its depth,
        // allowing another 9 mm on each side for the rubber's half-thickness.
        const drop = 1.64 - 0.86 - (strip >= 2 && strip <= 4 ? 0.418 : 0.285) - 0.009;
        if (stripLength * Math.cos(angle) < drop) continue;
        const near = drop * Math.tan(angle) - 0.009;
        const far = stripLength * Math.sin(angle) + 0.009;
        assert.ok(far < distance - 0.145 || near > distance + 0.145,
          'Шторка ' + z + ', полоса ' + strip + ', путь сумки ' + mm + ' мм');
      }
    }
  }
});
