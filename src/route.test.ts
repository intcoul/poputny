import test from 'node:test';
import assert from 'node:assert/strict';
import { cityDensity, nearestRouteStation, trainRouteSpeed, trainRouteDistance, trainRouteMinute, trainRouteBiome } from './route.ts';
import { STOPS, TIMES } from './content.ts';

test('расстояние начинается в момент отправления и растёт вместе с игровым временем', () => {
  assert.equal(trainRouteDistance(TIMES.homeStart), 0);
  assert.equal(trainRouteDistance(TIMES.departure), 0);
  assert.deepEqual(STOPS.map(stop => stop.name), ['Лесногорск', 'Речная', 'Тихий Бор', 'Степная', 'Белогорье']);
  for (let index = 1; index < STOPS.length; index++) {
    const from = STOPS[index - 1];
    const to = STOPS[index];
    assert.equal(trainRouteSpeed(from.departure), 0);
    assert.equal(trainRouteSpeed(to.arrival), 0);
    for (const seconds of [1, 10, 60, 120, 180]) {
      const leaving = from.departure + seconds / 60;
      const approaching = to.arrival - seconds / 60;
      assert.ok(trainRouteSpeed(leaving) > trainRouteSpeed(leaving - 1 / 60));
      assert.ok(trainRouteSpeed(approaching) > trainRouteSpeed(approaching + 1 / 60));
      assert.equal(nearestRouteStation(trainRouteDistance(leaving)).name, from.name);
      assert.equal(nearestRouteStation(trainRouteDistance(approaching)).name, to.name);
      for (const minute of [leaving, approaching]) {
        assert.ok(Math.abs(trainRouteMinute(trainRouteDistance(minute)) - minute) < 1e-8);
      }
    }
  }
});

test('каждая стоянка сохраняет расстояние и следующий участок продолжает его без скачка', () => {
  const distances = [3159, 4212, 6561, 11988];
  for (let index = 1; index < STOPS.length; index++) {
    const stop = STOPS[index];
    const distance = distances[index - 1];
    assert.ok(Math.abs(trainRouteDistance(stop.arrival) - distance) < 1e-8, stop.name);
    assert.ok(Math.abs(trainRouteDistance((stop.arrival + stop.departure) / 2) - distance) < 1e-8, stop.name);
    assert.ok(Math.abs(trainRouteDistance(stop.departure) - distance) < 1e-8, stop.name);
    if (index < STOPS.length - 1) assert.ok(Math.abs(trainRouteDistance(stop.departure + 0.5) - distance - 3.375) < 1e-8, stop.name);
  }
  assert.equal(trainRouteDistance(TIMES.arrival + 60), 11988);
});

test('пропуск и повторная загрузка дают тот же участок непрерывного маршрута', () => {
  const minute = 308.5;
  const savedDistance = trainRouteDistance(minute);
  trainRouteDistance(TIMES.arrival);
  assert.equal(trainRouteDistance(minute), savedDistance);
  assert.ok(Math.abs(trainRouteMinute(savedDistance) - minute) < 1e-8);
  assert.equal(Math.floor(trainRouteDistance(TIMES.arrival) / 65), 184);
});

test('обратное преобразование определяет время и биом каждого участка без стояночных минут', () => {
  for (const minute of [120, 124, 132, 145, 157, 205, 210, 216, 240, 255, 266, 298, 308.5, 340, 356]) {
    assert.ok(Math.abs(trainRouteMinute(trainRouteDistance(minute)) - minute) < 1e-8);
  }
  assert.equal(trainRouteMinute(3159), 162);
  assert.ok(Math.abs(trainRouteMinute(3172.5) - 203) < 1e-8);
  assert.equal(trainRouteMinute(150000), TIMES.arrival);
  const seen = new Set<string>();
  for (let distance = 0; distance < trainRouteDistance(TIMES.arrival); distance += 65) {
    const minute = trainRouteMinute(distance);
    assert.equal(STOPS.some(stop => minute > stop.arrival && minute < stop.departure), false);
    seen.add(trainRouteBiome(minute));
  }
  assert.deepEqual([...seen].sort(), ['city', 'fields', 'forest', 'hills', 'mountains', 'river', 'steppe']);
});

test('город редеет за первые полминуты поездки и возвращается только у конечной', () => {
  const densityAt = (seconds: number) => cityDensity(trainRouteDistance(TIMES.departure + seconds * 17 / 60));
  assert.equal(densityAt(10), 1);
  assert.ok(densityAt(15) > densityAt(20) && densityAt(20) > densityAt(25));
  assert.equal(densityAt(30), 0);
  for (const stop of STOPS.slice(1, -1)) assert.equal(cityDensity(trainRouteDistance(stop.arrival)), 0);
  assert.equal(cityDensity(trainRouteDistance(TIMES.arrival)), 1);
});

test('за пять секунд до остановки поезд уже медленно катится вдоль платформы', () => {
  const rate = 17;
  for (const stop of STOPS.slice(1)) {
    const minute = stop.arrival - 5 * rate / 60;
    const metres = trainRouteDistance(stop.arrival) - trainRouteDistance(minute);
    assert.ok(metres > 6 && metres < 10);
    assert.ok(trainRouteSpeed(minute) * rate < 4);
    for (let seconds = 1; seconds <= 16; seconds++) {
      const t = stop.arrival - seconds * rate / 60;
      const h = 0.00001;
      const speed = (trainRouteDistance(t + h) - trainRouteDistance(t - h)) / (120 * h);
      assert.ok(Math.abs(speed - trainRouteSpeed(t)) < 1e-6);
      assert.ok(Math.abs(trainRouteMinute(trainRouteDistance(t)) - t) < 1e-8);
    }
  }
});
