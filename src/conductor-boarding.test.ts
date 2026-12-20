import test from 'node:test';
import assert from 'node:assert/strict';
import { Journey, snapshot } from './game.ts';
import { STOPS, TIMES } from './content.ts';

function atDoor() {
  const game = new Journey();
  game.start();
  game.state.location = 'station';
  game.state.minute = TIMES.boarding;
  game.state.flags.security = true;
  return game;
}

test('билет открывает посадку сразу, проводница остаётся на перроне до входа игрока', () => {
  const game = atDoor();
  assert.equal(snapshot(game.state).conductorOnPlatform, true);
  assert.equal(game.canBoard(), false);
  assert.equal(game.checkDocuments(), true);
  assert.equal(game.canBoard(), true);
  assert.equal(snapshot(game.state).conductorOnPlatform, true);
  game.advanceFrame(50);
  assert.equal(snapshot(game.state).conductorOnPlatform, true);
  assert.equal(game.board(), true);
  assert.equal(snapshot(game.state).conductorOnPlatform, false);
});

test('выход на перрон и повторная посадка оставляют проводницу в купе', () => {
  const game = atDoor();
  assert.ok(game.checkDocuments() && game.board() && game.leave());
  assert.equal(snapshot(game.state).conductorOnPlatform, false);
  assert.ok(game.board());
  game.state.minute = STOPS[1].arrival;
  assert.ok(game.leave() && game.board());
  assert.equal(snapshot(game.state).conductorOnPlatform, false);
});

test('старое сохранение восстанавливает позу проводницы по факту посадки', () => {
  const game = atDoor();
  assert.ok(game.checkDocuments());
  const waiting = new Journey({ ...game.state, ...{ conductorSecondsLeft: 0 } });
  assert.equal(snapshot(waiting.state).conductorOnPlatform, true);
  assert.ok(waiting.canBoard());
  assert.ok(game.board());
  const aboard = new Journey({ ...game.state, ...{ conductorSecondsLeft: 8 } });
  assert.equal(snapshot(aboard.state).conductorOnPlatform, false);
});

test('проводница уезжает с поездом и ждёт на перроне при повторе первой посадки', () => {
  const game = atDoor();
  assert.ok(game.checkDocuments());
  game.state.minute = TIMES.departure;
  assert.equal(snapshot(game.state).conductorOnPlatform, false);
  assert.equal(game.canBoard(), false);
  game.state.missedTrain = true;
  game.catchTrain();
  assert.equal(snapshot(game.state).conductorOnPlatform, true);
  assert.equal(game.canBoard(), true);
});
