import test from 'node:test';
import assert from 'node:assert/strict';
import { GameTimers } from './game-timers.ts';

test('подсказки и титры отсчитывают только активное время, отмена сохраняется', () => {
  const clock = new GameTimers();
  const shown: string[] = [];
  const old = clock.schedule(() => shown.push('старая подсказка'), 500);
  clock.schedule(() => shown.push('титр'), 1100);
  clock.advance(400);
  clock.cancel(old);
  clock.advance(0);
  clock.advance(699);
  assert.deepEqual(shown, []);
  clock.advance(1);
  clock.advance(1000);
  assert.deepEqual(shown, ['титр']);
});
