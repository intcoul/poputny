import test from 'node:test';
import assert from 'node:assert/strict';
import { Journey, newGame, currentStop, nextStop, phase, snapshot, migrateSavedMinute } from './game.ts';
import { STOPS, TIMES } from './content.ts';
import { journeyHint, phoneApps, taxiPhoneStatus } from './journey-ui.ts';

function aboard(minute = TIMES.departure) {
  const journey = new Journey();
  journey.start();
  journey.state.location = 'train';
  journey.state.minute = minute;
  journey.state.flags = { documents: true, packed: true, taxi: true, security: true, board: true, passport: true, boarded: true, luggageStowed: true };
  return journey;
}

function prepareForTrip(journey: Journey) {
  journey.openBathroomDoor();
  journey.washAtHome();
  journey.openWardrobeDoor();
  journey.getDressed();
  journey.takePhone();
}

function waitBesideTaxi(journey: Journey) {
  journey.wakeUp();
  journey.switchBedsideLamp();
  journey.getOutOfBed();
  prepareForTrip(journey);
  journey.state.flags.documents = true;
  journey.state.flags.packed = true;
  journey.callTaxi();
  journey.openApartmentDoor();
  journey.reachHomeArea('stairwell');
  journey.openBuildingDoor();
  journey.reachHomeArea('courtyard');
  journey.advance(15);
  journey.openTaxiDoor();
}

test('ночь дома, поездка в такси, досмотр и очередь приводят к посадке', () => {
  const journey = new Journey();
  assert.equal(journey.state.minute, 60);
  assert.equal(phase(journey.state), 'home');
  journey.start();
  assert.equal(journey.startTaxi(), false);
  assert.equal(journey.state.money, 4200);
  assert.equal(journey.wakeUp(), true);
  assert.equal(journey.switchBedsideLamp(), true);
  assert.equal(journey.getOutOfBed(), true);
  prepareForTrip(journey);
  journey.state.flags.documents = true;
  journey.state.flags.packed = true;
  assert.equal(journey.callTaxi(), true);
  assert.equal(journey.reachHomeArea('stairwell'), false);
  assert.equal(journey.openApartmentDoor(), true);
  assert.equal(journey.reachHomeArea('stairwell'), true);
  assert.equal(journey.reachHomeArea('courtyard'), false);
  assert.equal(journey.openBuildingDoor(), true);
  assert.equal(journey.reachHomeArea('courtyard'), true);
  assert.equal(journey.openTaxiDoor(), false);
  journey.advance(14);
  assert.equal(journey.startTaxi(), false);
  assert.equal(snapshot(journey.state).taxiStatus, 'approaching');
  journey.advance(1);
  assert.equal(snapshot(journey.state).taxiStatus, 'waiting');
  assert.equal(journey.openTaxiDoor(), true);
  assert.equal(journey.startTaxi(), true);
  assert.equal(phase(journey.state), 'taxi');
  assert.equal(journey.state.money, 3750);
  assert.equal(journey.state.flags.taxiDoorOpen, false);
  assert.equal(journey.state.minute, 60.25);
  journey.advance(119);
  assert.equal(journey.state.location, 'taxi');
  journey.advance(1);
  assert.equal(journey.state.location, 'taxi');
  assert.equal(snapshot(journey.state).taxiStatus, 'stopped');
  assert.equal(snapshot(journey.state).moving, false);
  assert.equal(journey.exitTaxi(), false);
  assert.equal(journey.openTaxiDoor(), true);
  assert.equal(journey.exitTaxi(), true);
  assert.equal(journey.state.location, 'station');
  assert.equal(journey.state.minute, 62.25);
  assert.equal(journey.checkDocuments(), false);
  assert.equal(journey.scanBaggage(), true);
  assert.equal(journey.passSecurityGate(), true);
  journey.advance(8);
  assert.equal(journey.takeBaggage(), true);
  assert.equal(journey.checkDocuments(), false);
  journey.readBoard();
  assert.equal(journey.checkDocuments(), false);
  journey.wait(110 - journey.state.minute);
  assert.equal(phase(journey.state), 'boarding');
  assert.equal(journey.board(), false);
  assert.equal(journey.checkDocuments(), true);
  journey.advance(5);
  assert.equal(journey.board(), true);
  assert.equal(journey.state.location, 'train');
  assert.equal(journey.state.flags.boarded, true);
  assert.equal(journey.state.flags.documents, true);
  assert.equal(journey.state.flags.packed, true);
  assert.equal(journey.state.flags.bedding, true);
  assert.equal(journey.state.flags.bedding, true);
  journey.wait(10);
  assert.equal(snapshot(journey.state).moving, true);
});

test('в темноте открываем глаза, включаем ночник, встаём и можем снова погасить свет', () => {
  const journey = new Journey();
  journey.start();
  assert.equal(snapshot(journey.state).awake, false);
  assert.equal(snapshot(journey.state).outOfBed, false);
  assert.equal(snapshot(journey.state).bedsideLampOn, false);
  assert.equal(snapshot(journey.state).dressed, false);
  assert.equal(journey.getOutOfBed(), false);
  assert.equal(journey.switchBedsideLamp(), false);
  assert.equal(journey.wakeUp(), true);
  assert.equal(snapshot(journey.state).bedsideLampOn, false);
  assert.equal(journey.getOutOfBed(), false);
  assert.equal(journey.switchBedsideLamp(), true);
  assert.equal(journey.getOutOfBed(), true);
  assert.equal(snapshot(journey.state).bedsideLampOn, true);
  assert.equal(journey.switchBedsideLamp(), true);
  assert.equal(snapshot(journey.state).bedsideLampOn, false);
  assert.equal(journey.state.minute, TIMES.homeStart);
});

test('телефон, умывание и одежда нужны до выхода и сохраняются по отдельности', () => {
  const journey = new Journey();
  journey.start();
  journey.wakeUp();
  journey.switchBedsideLamp();
  journey.getOutOfBed();
  journey.state.flags.documents = true;
  journey.state.flags.packed = true;
  assert.equal(journey.callTaxi(), false);
  assert.equal(journey.openApartmentDoor(), false);
  assert.equal(journey.takePhone(), true);
  assert.equal(journey.openBathroomDoor(), true);
  assert.equal(journey.washAtHome(), true);
  const resumed = new Journey(structuredClone(journey.state));
  assert.equal(resumed.state.flags.phoneTaken, true);
  assert.equal(resumed.state.flags.homeWashed, true);
  assert.equal(resumed.openApartmentDoor(), false);
  assert.equal(resumed.openWardrobeDoor(), true);
  assert.equal(resumed.getDressed(), true);
  assert.equal(resumed.takePhone(), false);
  assert.equal(resumed.openApartmentDoor(), true);
});

test('старое сохранение не начинает сборы заново, новое сохраняет пройденные шаги', () => {
  const oldState = newGame();
  oldState.version = 1;
  oldState.started = true;
  oldState.minute = 320;
  oldState.flags = { documents: true, packed: true, taxi: true };
  const restored = new Journey(oldState);
  assert.equal(restored.state.minute, 80);
  assert.equal(snapshot(restored.state).awake, true);
  assert.equal(snapshot(restored.state).outOfBed, true);
  assert.equal(snapshot(restored.state).dressed, true);
  assert.equal(snapshot(restored.state).homeWashed, true);
  assert.equal(restored.wakeUp(), false);
  const current = new Journey();
  current.start();
  current.wakeUp();
  const resumed = new Journey(structuredClone(current.state));
  assert.equal(snapshot(resumed.state).awake, true);
  assert.equal(snapshot(resumed.state).outOfBed, false);
  assert.equal(snapshot(resumed.state).bedsideLampOn, false);
  assert.equal(snapshot(resumed.state).homeWashed, false);
  assert.equal(snapshot(resumed.state).dressed, false);
  assert.equal(resumed.getOutOfBed(), false);
  assert.equal(resumed.switchBedsideLamp(), true);
  const lit = new Journey(structuredClone(resumed.state));
  assert.equal(snapshot(lit.state).bedsideLampOn, true);
  assert.equal(snapshot(lit.state).outOfBed, false);
  assert.equal(lit.getOutOfBed(), true);
});

test('досмотр требует сумку на ленте, восемь секунд сканирования и проход рамки', () => {
  const journey = new Journey();
  journey.start();
  assert.equal(journey.scanBaggage(), false);
  assert.equal(journey.passSecurityGate(), false);
  assert.equal(journey.takeBaggage(), false);
  journey.state.location = 'station';
  journey.state.minute = 110;
  journey.state.flags.board = true;
  assert.equal(journey.scanBaggage(), false);
  journey.state.flags.packed = true;
  const inventory = { ...journey.state.inventory };
  const money = journey.state.money;
  assert.equal(snapshot(journey.state).securityStage, 'unscanned');
  assert.equal(journey.passSecurityGate(), false);
  assert.equal(journey.scanBaggage(), true);
  assert.equal(snapshot(journey.state).securityStage, 'scanning');
  journey.advance(4);
  assert.equal(snapshot(journey.state).securityProgress, 0.5);
  assert.equal(journey.scanBaggage(), false);
  assert.equal(journey.state.securitySeconds, 4);
  assert.equal(journey.takeBaggage(), false);
  assert.equal(journey.checkDocuments(), false);
  journey.advance(4);
  assert.equal(snapshot(journey.state).securityStage, 'ready');
  assert.equal(snapshot(journey.state).securityProgress, 1);
  assert.equal(journey.takeBaggage(), false);
  assert.equal(journey.passSecurityGate(), true);
  assert.equal(snapshot(journey.state).securityGatePassed, true);
  assert.equal(journey.takeBaggage(), true);
  assert.equal(snapshot(journey.state).securityStage, 'collected');
  assert.equal(journey.state.flags.securityBagOnBelt, false);
  assert.equal(journey.state.flags.packed, true);
  assert.equal(journey.scanBaggage(), false);
  assert.equal(journey.passSecurityGate(), false);
  assert.equal(journey.takeBaggage(), false);
  assert.deepEqual(journey.state.inventory, inventory);
  assert.equal(journey.state.money, money);
  assert.equal(journey.checkDocuments(), true);
  assert.equal(journey.state.flags.passport, true);
});

test('проход рамки во время сканирования не позволяет забрать сумку раньше времени', () => {
  const journey = new Journey();
  journey.start();
  journey.state.location = 'station';
  journey.state.flags.packed = true;
  journey.scanBaggage();
  assert.equal(journey.passSecurityGate(), true);
  journey.state.speed = 3;
  journey.advance(7.5);
  assert.equal(journey.state.securitySeconds, 7.5);
  assert.equal(journey.takeBaggage(), false);
  journey.advance(0.5);
  assert.equal(journey.takeBaggage(), true);
  journey.advance(10);
  assert.equal(journey.state.securitySeconds, 8);
});

test('сканер завершает досмотр даже после пропущенного поезда', () => {
  const journey = new Journey();
  journey.start();
  journey.state.location = 'station';
  journey.state.minute = 120;
  journey.state.missedTrain = true;
  journey.state.flags.packed = true;
  assert.equal(journey.scanBaggage(), true);
  journey.advance(10);
  assert.equal(journey.state.minute, 120);
  assert.equal(journey.state.securitySeconds, 8);
  assert.equal(snapshot(journey.state).securityStage, 'ready');
  assert.equal(journey.passSecurityGate(), true);
  assert.equal(journey.takeBaggage(), true);
  assert.equal(journey.checkDocuments(), false);
  assert.notEqual(journey.state.flags.passport, true);
});

test('сохранения сохраняют завершённый и незаконченный досмотр', () => {
  const oldState = newGame();
  oldState.started = true;
  oldState.location = 'station';
  oldState.flags = { packed: true, security: true };
  delete (oldState as Partial<typeof oldState>).securitySeconds;
  delete (oldState as Partial<typeof oldState>).securityGatePassed;
  const restored = new Journey(oldState);
  assert.equal(snapshot(restored.state).securityStage, 'collected');
  assert.equal(snapshot(restored.state).securityProgress, 1);
  assert.equal(restored.state.securityGatePassed, true);
  assert.equal(restored.scanBaggage(), false);
  const unfinished = newGame();
  unfinished.started = true;
  unfinished.location = 'station';
  unfinished.flags = { packed: true, securityBagOnBelt: true };
  unfinished.securitySeconds = 5;
  unfinished.securityGatePassed = true;
  const resumed = new Journey(unfinished);
  assert.equal(snapshot(resumed.state).securityStage, 'scanning');
  assert.equal(resumed.takeBaggage(), false);
  resumed.advance(3);
  assert.equal(resumed.takeBaggage(), true);
});

test('такси нельзя оплатить деньгами, которых нет', () => {
  const journey = new Journey();
  journey.start();
  journey.wakeUp();
  journey.switchBedsideLamp();
  journey.getOutOfBed();
  prepareForTrip(journey);
  journey.state.money = 449;
  assert.equal(journey.callTaxi(), false);
  assert.equal(journey.state.flags.taxi, undefined);
  journey.state.money = 450;
  waitBesideTaxi(journey);
  journey.state.money = 449;
  assert.equal(journey.startTaxi(), false);
  assert.equal(journey.state.money, 449);
  assert.equal(journey.state.location, 'home');
});

test('даже после долгой подготовки такси привозит к открытой посадке', () => {
  const journey = new Journey();
  journey.start();
  waitBesideTaxi(journey);
  journey.wait(120);
  assert.equal(journey.state.minute, TIMES.boarding);
  assert.equal(journey.startTaxi(), true);
  journey.advance(120);
  assert.equal(journey.state.minute, TIMES.boarding);
  assert.equal(journey.openTaxiDoor(), true);
  assert.equal(journey.exitTaxi(), true);
  journey.state.flags.security = true;
  assert.equal(journey.checkDocuments(), true);
  journey.advance(5);
  assert.equal(journey.board(), true);
  assert.equal(journey.state.missedTrain, false);
});

test('пороги подъезда и прибытие машины нельзя перескочить из квартиры', () => {
  const journey = new Journey();
  journey.start();
  journey.wakeUp();
  journey.switchBedsideLamp();
  journey.getOutOfBed();
  prepareForTrip(journey);
  journey.state.flags.documents = true;
  journey.state.flags.packed = true;
  assert.equal(journey.callTaxi(), true);
  journey.advance(10);
  assert.equal(journey.callTaxi(), false);
  assert.equal(journey.state.taxiArrivalSeconds, 10);
  assert.equal(journey.reachHomeArea('courtyard'), false);
  assert.equal(journey.openBuildingDoor(), false);
  journey.advance(5);
  assert.equal(snapshot(journey.state).taxiArrivalProgress, 1);
  assert.equal(journey.startTaxi(), false);
  assert.equal(journey.openTaxiDoor(), false);
  journey.openApartmentDoor();
  assert.equal(journey.reachHomeArea('stairwell'), true);
  assert.equal(journey.startTaxi(), false);
  journey.openBuildingDoor();
  assert.equal(journey.reachHomeArea('courtyard'), true);
  assert.equal(journey.startTaxi(), false);
  assert.equal(journey.openTaxiDoor(), true);
  journey.state.flags.documents = false;
  assert.equal(journey.startTaxi(), false);
  assert.equal(journey.reachHomeArea('stairwell'), true);
  assert.equal(journey.reachHomeArea('apartment'), true);
  journey.state.flags.documents = true;
  journey.reachHomeArea('stairwell');
  journey.reachHomeArea('courtyard');
  journey.state.flags.packed = false;
  assert.equal(journey.startTaxi(), false);
  journey.state.flags.packed = true;
  assert.equal(journey.startTaxi(), true);
  const moneyAfterBoarding = journey.state.money;
  assert.equal(journey.startTaxi(), false);
  assert.equal(journey.state.money, moneyAfterBoarding);
});

test('остановка такси не заменяет открытие двери и физический выход', () => {
  const journey = new Journey();
  journey.start();
  waitBesideTaxi(journey);
  journey.startTaxi();
  const departure = journey.state.minute;
  journey.advance(60);
  assert.equal(snapshot(journey.state).taxiRideProgress, 0.5);
  assert.equal(snapshot(journey.state).moving, true);
  assert.equal(journey.openTaxiDoor(), false);
  assert.equal(journey.exitTaxi(), false);
  assert.equal(journey.canBoard(), false);
  journey.advance(60);
  assert.equal(journey.state.minute, departure + 2);
  assert.equal(snapshot(journey.state).taxiRideProgress, 1);
  assert.equal(journey.state.location, 'taxi');
  assert.equal(journey.exitTaxi(), false);
  journey.advance(30);
  assert.equal(journey.state.minute, departure + 2);
  assert.equal(journey.state.location, 'taxi');
  assert.equal(journey.messages.filter(message => message.startsWith('Такси остановилось')).length, 1);
  assert.equal(journey.openTaxiDoor(), true);
  assert.equal(journey.exitTaxi(), true);
  assert.equal(snapshot(journey.state).taxiStatus, 'finished');
  assert.equal(journey.exitTaxi(), false);
});

test('старые сохранения получают состояние подъезда без перезапуска поездки', () => {
  const oldState = newGame();
  oldState.version = 1;
  oldState.started = true;
  oldState.flags = { documents: true, packed: true, taxi: true, bedding: true };
  oldState.location = 'taxi';
  oldState.taxiSeconds = 70;
  oldState.minute = 332;
  delete (oldState as Partial<typeof oldState>).homeArea;
  delete (oldState as Partial<typeof oldState>).taxiArrivalSeconds;
  const journey = new Journey(oldState);
  assert.equal(journey.state.homeArea, 'apartment');
  assert.equal(journey.state.taxiArrivalSeconds, 15);
  assert.equal(journey.state.taxiSeconds, 70);
  assert.equal(journey.state.minute, 92);
  assert.equal(journey.state.flags.bedding, true);
  journey.advance(50);
  assert.equal(journey.state.location, 'taxi');
  assert.equal(snapshot(journey.state).taxiStatus, 'stopped');
  assert.equal(journey.exitTaxi(), false);
});

test('разрешение пройти дверь поезда не перемещает пассажира само по себе', () => {
  const journey = aboard(172);
  const before = structuredClone(journey.state);
  assert.equal(journey.canLeave(), true);
  assert.equal(journey.canBoard(), false);
  assert.deepEqual(journey.state, before);
  assert.equal(journey.leave(), true);
  const onPlatform = structuredClone(journey.state);
  assert.equal(journey.canBoard(), true);
  assert.equal(journey.canLeave(), false);
  assert.deepEqual(journey.state, onPlatform);
  assert.equal(journey.board(), true);
  assert.equal(journey.board(), false);
  journey.state.minute = 202;
  assert.equal(journey.canLeave(), false);
  assert.equal(journey.leave(), false);
});

test('пропуск такси оставляет последние пять секунд и сохраняет выход через дверь', () => {
  const journey = new Journey();
  journey.start();
  assert.equal(journey.skipTaxiRide(), false);
  waitBesideTaxi(journey);
  assert.equal(journey.skipTaxiRide(), false);
  journey.startTaxi();
  assert.equal(snapshot(journey.state).taxiRemainingSeconds, 120);
  journey.advance(30.25);
  assert.equal(snapshot(journey.state).taxiRemainingSeconds, 90);
  const before = structuredClone(journey.state);
  assert.equal(journey.skipTaxiRide(), true);
  assert.ok(Math.abs(journey.state.minute - before.minute - 84.75 / 60) < 1e-9);
  assert.equal(journey.state.taxiSeconds, 115);
  assert.equal(journey.skipTaxiRide(), false);
  assert.equal(journey.openTaxiDoor(), false);
  journey.advance(5);
  assert.equal(journey.state.taxiSeconds, 120);
  assert.equal(journey.state.location, 'taxi');
  assert.equal(journey.state.flags.taxiDoorOpen, false);
  assert.equal(snapshot(journey.state).taxiStatus, 'stopped');
  assert.equal(snapshot(journey.state).taxiRideProgress, 1);
  assert.equal(snapshot(journey.state).taxiRemainingSeconds, 0);
  assert.equal(journey.state.money, before.money);
  assert.deepEqual(journey.state.inventory, before.inventory);
  const stopped = structuredClone(journey.state);
  assert.equal(journey.skipTaxiRide(), false);
  assert.deepEqual(journey.state, stopped);
  assert.equal(journey.exitTaxi(), false);
  journey.openTaxiDoor();
  assert.equal(journey.exitTaxi(), true);
  assert.equal(journey.skipTaxiRide(), false);
});

for (const goingToBeach of [false, true]) {
  test(`после пропуска такси ${goingToBeach ? 'к морю' : 'к вокзалу'} задержка кадра не съедает подъезд`, () => {
    const journey = new Journey();
    journey.start();
    journey.state.location = 'taxi';
    journey.state.flags.goingToBeach = goingToBeach;
    if (goingToBeach) journey.state.minute = TIMES.arrival;
    assert.equal(journey.skipTaxiRide(), true);
    journey.advanceFrame(4);
    assert.ok(journey.state.taxiSeconds <= 115.06);
    for (let left = 5; left > 0; left--) {
      assert.equal(snapshot(journey.state).taxiRemainingSeconds, left);
      assert.equal(snapshot(journey.state).taxiStatus, 'driving');
      for (let frame = 0; frame < 60; frame++) journey.advanceFrame(1 / 60);
    }
    assert.equal(snapshot(journey.state).taxiStatus, 'stopped');
    assert.equal(snapshot(journey.state).taxiRemainingSeconds, 0);
  });
}

test('после пропуска поезда задержка кадра не съедает последние секунды торможения', () => {
  const journey = aboard(150);
  assert.equal(journey.skipToNextStop(), true);
  journey.advanceFrame(4);
  for (let frame = 0; frame < 294; frame++) journey.advanceFrame(1 / 60);
  assert.equal(phase(journey.state), 'travel');
  for (let frame = 0; frame < 7; frame++) journey.advanceFrame(1 / 60);
  assert.equal(phase(journey.state), 'stop');
  assert.equal(currentStop(journey.state)?.id, 'rechnaya');
});

test('оставшееся время подачи такси округляется вверх и заканчивается нулём', () => {
  const journey = new Journey();
  journey.start();
  journey.wakeUp();
  journey.switchBedsideLamp();
  journey.getOutOfBed();
  prepareForTrip(journey);
  journey.callTaxi();
  assert.equal(snapshot(journey.state).taxiArrivalRemainingSeconds, 15);
  journey.advance(1.2);
  assert.equal(snapshot(journey.state).taxiArrivalRemainingSeconds, 14);
  journey.advance(13.8);
  assert.equal(snapshot(journey.state).taxiArrivalRemainingSeconds, 0);
  assert.equal(snapshot(journey.state).taxiStatus, 'waiting');
  assert.equal(journey.skipTaxiRide(), false);
});

test('пропуск участка заканчивается на ближайшей станции и сохраняет состояние пассажира', () => {
  const journey = aboard(150);
  const before = structuredClone(journey.state);
  assert.equal(journey.skipToNextStop(), true);
  assert.equal(journey.skipToNextStop(), false);
  assert.equal(phase(journey.state), 'travel');
  journey.advance(5, 17);
  assert.equal(journey.state.minute, 162);
  assert.equal(currentStop(journey.state)?.id, 'rechnaya');
  assert.equal(phase(journey.state), 'stop');
  assert.equal(journey.state.location, 'train');
  assert.equal(snapshot(journey.state).moving, false);
  assert.equal(journey.state.hunger, before.hunger);
  assert.equal(journey.state.money, before.money);
  assert.deepEqual(journey.state.inventory, before.inventory);
  const stopped = structuredClone(journey.state);
  assert.equal(journey.skipToNextStop(), false);
  assert.deepEqual(journey.state, stopped);
  assert.equal(journey.leave(), true);
  assert.equal(journey.skipToNextStop(), false);
});

test('повторные пропуски довозят до каждой станции и заканчиваются на конечной', () => {
  const journey = aboard();
  const money = journey.state.money;
  const inventory = structuredClone(journey.state.inventory);
  for (const stop of STOPS.slice(1)) {
    assert.equal(journey.skipToNextStop(), true);
    assert.equal(journey.skipToNextStop(), false);
    assert.equal(phase(journey.state), 'travel');
    journey.advance(5, 17);
    assert.equal(journey.state.minute, stop.arrival);
    assert.equal(snapshot(journey.state).stationName, stop.name);
    assert.equal(journey.skipToNextStop(), false);
    if (stop.departure > stop.arrival) journey.wait(stop.departure - stop.arrival);
  }
  assert.equal(journey.state.minute, 360);
  assert.equal(phase(journey.state), 'arrived');
  assert.equal(journey.state.location, 'train');
  assert.equal(journey.canLeave(), true);
  assert.equal(journey.state.money, money);
  assert.deepEqual(journey.state.inventory, inventory);
  assert.equal(journey.messages.filter(message => message.startsWith('Прибываем:')).length, STOPS.length - 1);
  assert.equal(journey.skipToNextStop(), false);
});

test('пропуск поездки учитывает пробуждение до следующей станции', () => {
  const journey = aboard(239);
  journey.prepareBed();
  journey.state.energy = 20;
  journey.sleep(0.25);
  assert.equal(journey.skipToNextStop(), true);
  assert.equal(journey.skipToNextStop(), false);
  assert.equal(phase(journey.state), 'travel');
  journey.advance(5, 17);
  assert.equal(journey.state.minute, 270);
  assert.equal(journey.state.sleepUntil, null);
  assert.equal(journey.state.flags.sleep, true);
  assert.equal(journey.state.energy, 20);
  assert.equal(journey.messages.filter(message => message.startsWith('Вы проснулись')).length, 1);
});

test('документы проверяются без очереди, а постель приготовлена сразу после посадки', () => {
  const journey = aboard(TIMES.boarding);
  journey.state.location = 'station';
  journey.state.flags.passport = false;
  journey.state.flags.bedding = false;
  const before = journey.state.minute;
  assert.equal(journey.checkDocuments(), true);
  assert.equal(journey.state.minute, before);
  assert.equal(journey.board(), true);
  assert.equal(snapshot(journey.state).bedding, true);
  assert.equal(snapshot(journey.state).foodAvailable, false);
  assert.equal(snapshot(journey.state).drinkAvailable, false);
});

test('на промежуточной платформе поезд ждёт возвращения пассажира', () => {
  const journey = aboard(289);
  const inventory = structuredClone(journey.state.inventory);
  assert.equal(journey.leave(), true);
  journey.wait(20);
  assert.ok(journey.state.minute < 290);
  assert.equal(journey.state.missedTrain, false);
  assert.equal(journey.board(), true);
  journey.advance(2);
  assert.equal(phase(journey.state), 'travel');
  assert.deepEqual(journey.state.inventory, inventory);
});

test('выход из вагона прекращает сон и не ускоряет прогулку по станции', () => {
  const journey = aboard(172);
  journey.prepareBed();
  journey.sleep(1);
  assert.equal(journey.leave(), true);
  assert.equal(journey.state.sleepUntil, null);
  assert.equal(journey.state.seated, false);
  assert.equal(journey.sleep(1), false);
  journey.advance(60);
  assert.equal(journey.state.minute, 233);
  journey.board();
  journey.state.minute = 360;
  assert.equal(journey.sleep(1), false);
  assert.equal(journey.state.sleepUntil, null);
});

test('ожидание никогда не переводит время назад и удерживает посадку', () => {
  const journey = new Journey();
  journey.start();
  journey.state.location = 'station';
  journey.state.minute = TIMES.boarding;
  const before = structuredClone(journey.state);
  journey.wait(-1);
  journey.wait(0);
  assert.deepEqual(journey.state, before);
  journey.wait(30);
  assert.equal(journey.state.minute, TIMES.boarding);
  assert.equal(phase(journey.state), 'boarding');
});

test('старые потребности, задания и таймеры побочек не участвуют в поездке', () => {
  const journey = aboard(130);
  journey.state.teaDeliveryAt = 131;
  journey.state.noodlesReadyAt = 132;
  journey.state.activeQuests = ['settle-in'];
  journey.state.flags.bedding = true;
  const before = structuredClone(journey.state);
  journey.wait(20);
  for (const need of ['hunger', 'energy', 'comfort', 'bladder', 'mood'] as const) assert.equal(journey.state[need], before[need]);
  assert.equal(journey.state.money, before.money);
  assert.deepEqual(journey.state.inventory, before.inventory);
  assert.deepEqual(journey.state.completedQuests, []);
  assert.equal(journey.state.eventId, null);
  assert.equal(journey.state.flags.teaReady, undefined);
  assert.equal(journey.messages.some(message => /чай|лапша|история|задание/i.test(message)), false);
});

test('двери позволяют выйти на остановке, но не во время движения', () => {
  const journey = aboard(132);
  assert.equal(journey.leave(), false);
  assert.equal(journey.state.location, 'train');
  journey.state.minute = 162;
  assert.equal(snapshot(journey.state).moving, false);
  assert.equal(journey.leave(), true);
  assert.equal(journey.state.location, 'station');
  assert.equal(journey.board(), true);
  journey.state.minute = 202;
  assert.equal(snapshot(journey.state).moving, true);
  assert.equal(journey.leave(), false);
});

test('Тихий Бор: прибытие 03:38, предупреждение 03:53 и отправление 03:58', () => {
  const journey = aboard(217);
  assert.equal(journey.canLeave(), false);
  journey.advance(60);
  assert.equal(journey.state.minute, 218);
  assert.equal(currentStop(journey.state)?.id, 'tikhiy-bor');
  assert.equal(snapshot(journey.state).moving, false);
  assert.ok(journey.messages.includes('Прибываем: Тихий Бор. Стоянка 20 минут. Отправление в 03:58. Можно выйти на перрон.'));
  assert.equal(journey.messages.some(message => message.includes('путешествие завершено')), false);
  assert.equal(journey.leave(), true);
  journey.wait(14);
  assert.equal(journey.state.minute, 232);
  assert.equal(journey.messages.some(message => message.startsWith('До отправления')), false);
  journey.advance(60);
  const warning = journey.state.log.find(entry => entry.text.startsWith('До отправления'));
  assert.equal(warning?.minute, 233);
  assert.ok(warning?.text.includes('Тихий Бор пять минут'));
  journey.advance(60);
  assert.equal(journey.messages.filter(message => message.startsWith('До отправления')).length, 1);
  assert.equal(journey.board(), true);
  journey.wait(4);
  assert.equal(journey.state.minute, 238);
  assert.equal(phase(journey.state), 'travel');
  assert.equal(snapshot(journey.state).moving, true);
  assert.equal(journey.state.missedTrain, false);
  assert.equal(journey.canLeave(), false);
});

test('после ожидания на платформе доступна обратная посадка', () => {
  const journey = aboard(218);
  assert.equal(journey.leave(), true);
  journey.wait(40);
  assert.ok(journey.state.minute < 238);
  assert.equal(journey.state.missedTrain, false);
  assert.equal(journey.canBoard(), true);
  assert.equal(journey.board(), true);
  journey.advance(2);
  assert.equal(phase(journey.state), 'travel');
});

test('на первом вокзале посадка остаётся открытой до входа в вагон', () => {
  const journey = new Journey();
  journey.start();
  journey.state.location = 'station';
  journey.state.flags.security = true;
  journey.wait(300);
  assert.equal(journey.state.minute, TIMES.boarding);
  assert.equal(journey.checkDocuments(), true);
  journey.advance(5);
  assert.equal(journey.board(), true);
  journey.advance(600);
  assert.equal(phase(journey.state), 'travel');
});

test('длительная прогулка по станции не теряет вещи и достижения', () => {
  const journey = aboard(201);
  journey.state.stamps = ['lesnogorsk', 'rechnaya'];
  journey.state.inventory.cookies = 2;
  assert.equal(journey.leave(), true);
  journey.wait(50);
  assert.ok(journey.state.minute < 202);
  assert.equal(journey.board(), true);
  assert.deepEqual(journey.state.stamps, ['lesnogorsk', 'rechnaya']);
  assert.equal(journey.state.inventory.cookies, 2);
});

test('сон явно пропускает выбранное время без изменения старых шкал', () => {
  const journey = aboard(240);
  journey.state.energy = 20;
  assert.equal(journey.sleep(1), false);
  journey.prepareBed();
  assert.equal(journey.sleep(0), false);
  assert.equal(journey.sleep(1), true);
  assert.equal(journey.state.minute, 300);
  assert.equal(journey.state.sleepUntil, null);
  assert.equal(journey.state.flags.sleep, true);
  assert.equal(journey.state.seated, true);
  assert.equal(journey.state.energy, 20);
  assert.equal(journey.state.location, 'train');
  journey.advance(60);
  assert.equal(journey.state.minute, 301);
});

test('ночной сон не перескакивает конечную станцию', () => {
  const journey = aboard(340);
  journey.prepareBed();
  journey.sleep(8);
  journey.advance(30);
  assert.equal(journey.state.minute, 360);
  assert.equal(journey.state.sleepUntil, null);
  assert.equal(phase(journey.state), 'arrived');
  journey.advance(300);
  assert.equal(journey.state.minute, 360);
});

test('расписание образует согласованный ночной рейс', () => {
  assert.equal(newGame().minute, 60);
  assert.equal(STOPS[0].departure, 120);
  assert.equal(STOPS.at(-1)!.arrival, 360);
  assert.equal(STOPS.at(-1)!.arrival - STOPS[0].departure, 240);
  assert.deepEqual(STOPS.slice(1, -1).map(stop => stop.departure - stop.arrival), [40, 20, 20]);
  assert.ok(STOPS.every((stop, index) => index === 0 || stop.arrival > STOPS[index - 1].departure));
  const state = newGame();
  state.location = 'train';
  state.minute = 360;
  assert.equal(phase(state), 'arrived');
  assert.equal(nextStop(state).id, 'belogorye');
});


test('табло на остановке и повторная посадка учитывают текущую поездку', () => {
  const journey = aboard(162);
  journey.readBoard();
  assert.ok(journey.messages.at(-1).includes('03:22'));
  journey.leave();
  journey.board();
  assert.ok(journey.messages.at(-1).includes('вернулись'));
});

test('полная поездка проходится без дополнительных историй и обязательного чтения табло', () => {
  const journey = new Journey();
  journey.start();
  waitBesideTaxi(journey);
  assert.equal(journey.startTaxi(), true);
  assert.equal(journey.skipTaxiRide(), true);
  journey.advance(5);
  assert.equal(journey.openTaxiDoor(), true);
  assert.equal(journey.exitTaxi(), true);
  assert.equal(journey.scanBaggage(), true);
  assert.equal(journey.passSecurityGate(), true);
  journey.advance(8);
  assert.equal(journey.takeBaggage(), true);
  journey.wait(110 - journey.state.minute);
  assert.equal(journey.state.flags.board, undefined);
  assert.equal(journey.checkDocuments(), true);
  journey.advance(5);
  assert.equal(journey.board(), true);
  assert.equal(journey.stowLuggage(), true);
  journey.wait(120 - journey.state.minute);
  for (const stop of STOPS.slice(1)) {
    assert.equal(journey.skipToNextStop(), true);
    assert.equal(journey.skipToNextStop(), false);
    assert.equal(phase(journey.state), 'travel');
    journey.advance(5, 17);
    assert.equal(journey.state.minute, stop.arrival);
    assert.equal(journey.leave(), true);
    assert.equal(snapshot(journey.state).stationName, stop.name);
    assert.equal(journey.board(), true);
    if (stop.departure > stop.arrival) journey.wait(stop.departure - journey.state.minute);
  }
  assert.equal(phase(journey.state), 'arrived');
  assert.equal(journey.collectLuggage(), true);
  assert.equal(journey.leave(), true);
  assert.equal(journey.leaveFinalStation(), true);
  assert.equal(journey.callReturnTaxi(), true);
  journey.advance(15);
  assert.equal(journey.openReturnTaxiDoor(), true);
  assert.equal(journey.boardReturnTaxi(), true);
  journey.advance(120);
  assert.equal(journey.openTaxiDoor(), true);
  assert.equal(journey.arriveBeach(), true);
  assert.equal(journey.finishJourney(), true);
  assert.equal(journey.state.flags.journeyComplete, true);
  assert.equal(journey.messages.at(-1)?.includes('Следите за временем отправления'), false);
  assert.equal(journey.state.missedTrain, false);
  assert.deepEqual(journey.state.activeQuests, []);
  assert.deepEqual(journey.state.completedQuests, []);
});

test('на конечной можно вернуться за вещами без нового билета и проверки паспорта', () => {
  const journey = aboard(359);
  journey.state.inventory.cookies = 2;
  journey.prepareBed();
  journey.wait(1);
  assert.equal(journey.leave(), true);
  assert.equal(journey.canBoard(), true);
  assert.equal(journey.board(), true);
  assert.equal(journey.state.inventory.cookies, 2);
  assert.equal(journey.state.flags.bedding, true);
  assert.equal(journey.leave(), true);
  journey.advance(300);
  assert.equal(journey.state.minute, 360);
  assert.equal(journey.state.missedTrain, false);
  assert.equal(snapshot(journey.state).moving, false);
  assert.equal(snapshot(journey.state).stationName, 'Белогорье');
  assert.equal(journey.canBoard(), true);
});

test('без пропуска поезд останавливается и после посадки вновь отправляется', () => {
  const stop = STOPS[1];
  const passenger = aboard(stop.arrival - 0.02);
  passenger.advance(0.1, 17);
  assert.equal(phase(passenger.state), 'stop');
  passenger.advance((stop.departure - passenger.state.minute) * 60 / 17 + 0.1, 17);
  assert.equal(phase(passenger.state), 'travel');
  assert.equal(snapshot(passenger.state).moving, true);
  const walker = aboard(stop.arrival);
  assert.equal(walker.leave(), true);
  walker.advance((stop.departure - walker.state.minute) * 60 / 17 + 0.1, 17);
  assert.equal(walker.state.missedTrain, false);
  assert.equal(phase(walker.state), 'stop');
  assert.equal(walker.board(), true);
  walker.advance(1, 17);
  assert.equal(phase(walker.state), 'travel');
});

test('квартира не транслирует объявления удалённых станций', () => {
  const journey = new Journey();
  journey.start();
  journey.wait(270);
  assert.equal(journey.state.location, 'home');
  assert.equal(journey.state.missedTrain, false);
  assert.equal(journey.messages.some(message => message.startsWith('Прибываем:') || message.startsWith('До отправления')), false);
});

test('старое сохранение на платформе возвращает доступ к вагону', () => {
  const previous = aboard(238);
  previous.state.location = 'station';
  previous.state.missedTrain = true;
  previous.state.inventory.cookies = 2;
  const resumed = new Journey(structuredClone(previous.state));
  assert.ok(resumed.state.minute < 238);
  assert.equal(resumed.state.missedTrain, false);
  assert.equal(resumed.canBoard(), true);
  assert.equal(resumed.state.inventory.cookies, 2);
  assert.equal(resumed.board(), true);
});

test('такси привозит к поезду даже после ожидания дома', () => {
  const journey = new Journey();
  journey.start();
  waitBesideTaxi(journey);
  journey.wait(300);
  assert.equal(journey.startTaxi(), true);
  journey.skipTaxiRide();
  journey.advance(5);
  journey.openTaxiDoor();
  journey.exitTaxi();
  assert.equal(journey.state.missedTrain, false);
  assert.equal(snapshot(journey.state).stationName, 'Лесногорск');
});

test('пассажир может вернуться в поезд после долгой прогулки', () => {
  const journey = aboard(201);
  journey.leave();
  journey.wait(20);
  assert.equal(journey.state.missedTrain, false);
  assert.equal(snapshot(journey.state).stationName, 'Речная');
  assert.equal(journey.canBoard(), true);
  assert.equal(journey.board(), true);
});

test('телефон открывает функции по мере появления их содержимого', () => {
  const journey = new Journey();
  journey.start();
  assert.deepEqual(phoneApps(journey.state), ['taxi']);
  journey.state.flags.documents = true;
  assert.deepEqual(phoneApps(journey.state), ['taxi', 'ticket']);
  journey.state.location = 'station';
  assert.deepEqual(phoneApps(journey.state), ['ticket']);
  journey.readBoard();
  assert.deepEqual(phoneApps(journey.state), ['ticket', 'schedule']);
  journey.state.photos.push({ id: 'old-photo', minute: 100, image: 'old-frame' });
  assert.deepEqual(phoneApps(journey.state), ['ticket', 'schedule']);
  journey.state.activeQuests.push('river-memory');
  assert.deepEqual(phoneApps(journey.state), ['ticket', 'schedule']);
});

test('посадка без табло открывает расписание в телефоне', () => {
  const journey = aboard(115);
  delete journey.state.flags.board;
  assert.ok(phoneApps(journey.state).includes('schedule'));
  assert.equal(phoneApps(journey.state).includes('album'), false);
  assert.equal(phoneApps(journey.state).includes('notes'), false);
});

test('подсказка ведёт к поезду и объясняет ожидание только после посадки на скамью', () => {
  const journey = aboard(TIMES.boarding - 5);
  journey.state.location = 'station';
  journey.state.flags.boarded = false;
  assert.doesNotMatch(journeyHint(journey.state), /скамьи|F — сесть/);
  assert.match(journeyHint(journey.state), /вагон 07/);
  journey.state.seated = true;
  assert.match(journeyHint(journey.state), /Tab.*подождать до посадки/);
  assert.match(journeyHint(journey.state), /Пробел — встать/);
  journey.state.minute = TIMES.boarding;
  assert.equal(journeyHint(journey.state).includes('подождать'), false);
});

test('в Лесногорске посадка у вокзала на первом пути, переход нужен только для прогулки', () => {
  const journey = aboard(TIMES.boarding - 1);
  journey.state.location = 'station';
  journey.state.flags.boarded = false;
  journey.state.flags.passport = false;
  assert.match(journeyHint(journey.state, 'Перрон'), /Путь 1/);
  assert.doesNotMatch(journeyHint(journey.state, 'Перрон'), /переход/);
  journey.state.minute = TIMES.boarding;
  assert.match(journeyHint(journey.state, 'Подземный переход'), /пути 1/);
  assert.match(journeyHint(journey.state, 'Платформа 3'), /через переход к вокзалу/);
  assert.match(journeyHint(journey.state, 'Перрон'), /проводнице/);
  journey.checkDocuments();
  assert.match(journeyHint(journey.state, 'Перрон'), /Заходите в вагон 07/);
  assert.doesNotMatch(journeyHint(journey.state, 'Перрон'), /Откройте дверь/);
  journey.state.missedTrain = true;
  journey.catchTrain();
  assert.match(journeyHint(journey.state, 'Перрон'), /на первом пути/);
  assert.doesNotMatch(journeyHint(journey.state, 'Перрон'), /переход/);
  journey.state.flags.boarded = true;
  journey.state.minute = STOPS[1].arrival;
  assert.doesNotMatch(journeyHint(journey.state, 'Перрон'), /пути 3|платформу 3/);
});

test('телефон показывает заказ такси, бытовая подсказка существует отдельно', () => {
  const journey = new Journey();
  journey.start();
  journey.wakeUp();
  journey.switchBedsideLamp();
  journey.getOutOfBed();
  prepareForTrip(journey);
  assert.match(journeyHint(journey.state), /паспорт и билет/i);
  assert.equal(taxiPhoneStatus(journey.state).includes('Ванная'), false);
  journey.callTaxi();
  journey.advance(10);
  assert.match(taxiPhoneStatus(journey.state), /00:05/);
  journey.advance(5);
  assert.match(taxiPhoneStatus(journey.state), /ожидает/);
});

test('после открытия двери подсказка ведёт дальше от квартиры до обеих остановок такси', () => {
  const journey = new Journey();
  journey.start();
  const state = journey.state;
  journey.wakeUp();
  journey.switchBedsideLamp();
  journey.getOutOfBed();
  prepareForTrip(journey);
  state.flags.documents = state.flags.packed = true;
  assert.match(journeyHint(state), /Откройте дверь квартиры/);
  assert.ok(journey.openApartmentDoor());
  assert.match(journeyHint(state), /Спуститесь во двор/);
  assert.ok(journey.reachHomeArea('stairwell'));
  assert.match(journeyHint(state), /откройте дверь подъезда/);
  assert.ok(journey.openBuildingDoor());
  assert.equal(journeyHint(state), 'Выйдите во двор.');
  state.location = 'taxi';
  state.taxiSeconds = 120;
  for (const beach of [false, true]) {
    state.flags.goingToBeach = beach;
    state.flags.taxiDoorOpen = false;
    assert.match(journeyHint(state), /Откройте/);
    assert.ok(journey.openTaxiDoor());
    assert.match(journeyHint(state), beach ? /Выйдите из машины/ : /Выйдите на тротуар/);
    assert.doesNotMatch(journeyHint(state), /Откройте/);
  }
});

test('интерфейс явно показывает пропуск обоих видов поездки', () => {
  const journey = new Journey();
  journey.start();
  journey.state.location = 'taxi';
  journey.state.taxiSeconds = 114.999;
  assert.match(journeyHint(journey.state), /Пропустить.*Tab/);
  journey.state.taxiSeconds = 115;
  assert.equal(journeyHint(journey.state).includes('Пропустить'), false);
  const train = aboard(132);
  train.state.flags.foundBerth = true;
  assert.match(journeyHint(train.state), /Пропустить.*Tab/);
  train.state.minute = 162;
  assert.match(journeyHint(train.state), /Отправление/);
});

test('после отправления город сменяется полями, затем лесом', () => {
  const journey = aboard(120);
  assert.equal(snapshot(journey.state).biome, 'city');
  journey.state.minute = 132;
  assert.equal(snapshot(journey.state).biome, 'fields');
  journey.state.minute = 145;
  assert.equal(snapshot(journey.state).biome, 'forest');
});

test('старый суточный рейс переносится на те же станции ночного рейса', () => {
  const oldStops = [[340, 360], [560, 620], [935, 955], [1260, 1320], [1800, 1800]];
  for (let index = 0; index < STOPS.length; index++) {
    const [arrival, departure] = oldStops[index];
    assert.equal(migrateSavedMinute(arrival), STOPS[index].arrival);
    assert.equal(migrateSavedMinute(departure), STOPS[index].departure);
    const previous = aboard(arrival);
    previous.state.version = 1;
    previous.state.location = 'station';
    previous.state.stamps = ['lesnogorsk'];
    previous.state.photos = [{ id: 'forest', image: 'saved-photo', minute: 500 }];
    const resumed = new Journey(previous.state);
    assert.equal(resumed.state.version, 2);
    assert.equal(resumed.state.minute, STOPS[index].arrival);
    assert.equal(snapshot(resumed.state).stationName, STOPS[index].name);
    assert.deepEqual(resumed.state.stamps, ['lesnogorsk']);
    assert.equal(resumed.state.photos[0].image, 'saved-photo');
    assert.equal(resumed.state.photos[0].minute, migrateSavedMinute(500));
    assert.equal(resumed.canBoard(), index > 0);
    const nextResume = new Journey(structuredClone(resumed.state));
    assert.deepEqual(nextResume.state, resumed.state);
  }
});

test('сохранение на снятой с маршрута платформе позволяет вернуться в поезд', () => {
  const previous = aboard(320);
  previous.state.location = 'station';
  const resumed = new Journey(previous.state);
  assert.equal(snapshot(resumed.state).stationName, 'Степная');
  assert.equal(resumed.canBoard(), true);
  assert.equal(snapshot(aboard(320).state).moving, true);
});

test('миграция сохраняет таймеры и восстанавливает посадку', () => {
  const previous = aboard(500);
  previous.state.version = 1;
  previous.state.teaDeliveryAt = 503;
  previous.state.noodlesReadyAt = 502;
  previous.state.sleepUntil = 1760;
  const resumed = new Journey(previous.state);
  assert.equal(resumed.state.teaDeliveryAt, resumed.state.minute + 3);
  assert.equal(resumed.state.noodlesReadyAt, resumed.state.minute + 2);
  assert.equal(resumed.state.sleepUntil, TIMES.arrival);
  const missed = aboard(620);
  missed.state.version = 1;
  missed.state.location = 'station';
  missed.state.missedTrain = true;
  const waiting = new Journey(missed.state);
  assert.equal(waiting.state.missedTrain, false);
  assert.equal(waiting.canBoard(), true);
});

test('вся поездка проходит без снега', () => {
  const journey = aboard();
  for (let minute = TIMES.homeStart; minute <= TIMES.arrival; minute++) {
    journey.state.minute = minute;
    assert.equal(snapshot(journey.state).weather, 'clear');
  }
});

test('время ускоряется только во время поездки в поезде', () => {
  const home = new Journey();
  home.start();
  home.advance(30, 1);
  assert.equal(home.state.minute, TIMES.homeStart + 0.5);
  const train = aboard(130);
  train.advance(30, 17);
  assert.equal(train.state.minute, 138.5);
  const platform = aboard(172);
  platform.leave();
  platform.advance(30, 1);
  assert.equal(platform.state.minute, 172.5);
});

test('сон до конечной не воспроизводит объявления уже пройденных станций', () => {
  const journey = aboard();
  journey.prepareBed();
  journey.messages.length = 0;
  assert.equal(journey.sleep(8), true);
  assert.equal(journey.state.minute, TIMES.arrival);
  assert.deepEqual(journey.messages.filter(message => message.startsWith('Прибываем:')), ['Прибываем: Белогорье. Конечная станция. Не забывайте свои вещи.']);
  assert.equal(journey.messages.some(message => message.startsWith('До отправления')), false);
  assert.equal(journey.messages.some(message => message.includes('Ваш чай')), false);
  const stop = aboard(STOPS[1].arrival);
  stop.messages.length = 0;
  stop.wait(STOPS[1].departure - STOPS[1].arrival);
  assert.equal(stop.messages.some(message => message.startsWith('До отправления')), false);
});

test('старое сохранение получает поля открыток и не теряет прежние фотографии', () => {
  const previous = aboard(157);
  previous.state.photos = [{ id: 'river', minute: 157, image: 'old-frame' }];
  previous.state.postcards = 2;
  delete (previous.state as Partial<typeof previous.state>).postcardDraft;
  delete (previous.state as Partial<typeof previous.state>).postedCards;
  const resumed = new Journey(previous.state);
  assert.equal(resumed.state.postcardDraft, null);
  assert.deepEqual(resumed.state.postedCards, []);
  assert.equal(resumed.state.postcards, 2);
  assert.equal(resumed.state.photos.length, 1);
  assert.equal(resumed.state.photos[0].image, 'old-frame');
  assert.equal(resumed.state.photos[0].id, 'river');
  assert.equal(snapshot(resumed.state).photoCount, 0);
  assert.equal(phoneApps(resumed.state).includes('album'), false);
  assert.equal(phoneApps(resumed.state).includes('notes'), false);
});

test('финал требует заказа такси, прибытия на пляж и сцены у моря', () => {
  const journey = aboard(359);
  assert.equal(journey.collectLuggage(), false);
  assert.equal(journey.finishJourney(), false);
  journey.wait(1);
  assert.equal(journey.state.flags.journeyComplete, undefined);
  assert.equal(journey.leave(), true);
  assert.match(journeyHint(journey.state), /Заберите сумку/);
  assert.doesNotMatch(journeyHint(journey.state), /такси/i);
  assert.deepEqual(phoneApps(journey.state), []);
  assert.equal(journey.leaveFinalStation(), false);
  assert.equal(journey.callReturnTaxi(), false);
  assert.equal(journey.collectLuggage(), false);
  assert.equal(journey.finishJourney(), false);
  assert.equal(journey.board(), true);
  assert.equal(journey.collectLuggage(), true);
  assert.equal(journey.collectLuggage(), false);
  assert.equal(snapshot(journey.state).luggageCollected, true);
  assert.equal(journey.finishJourney(), false);
  assert.ok(phoneApps(journey.state).includes('schedule'));
  assert.equal(journey.leave(), true);
  assert.deepEqual(phoneApps(journey.state), []);
  assert.equal(journeyHint(journey.state), 'Выйдите в город через вокзал.');
  assert.doesNotMatch(journeyHint(journey.state), /такси/i);
  const money = journey.state.money;
  assert.equal(journey.callReturnTaxi(), false);
  assert.equal(journey.state.money, money);
  assert.equal(journey.leaveFinalStation(), true);
  assert.deepEqual(phoneApps(journey.state), ['taxi']);
  assert.match(journeyHint(journey.state), /Tab.*закажите такси/);
  assert.equal(journey.callReturnTaxi(), true);
  assert.equal(journey.openReturnTaxiDoor(), false);
  journey.advance(15);
  assert.equal(journey.callReturnTaxi(), false);
  assert.equal(journey.openReturnTaxiDoor(), true);
  assert.equal(journey.boardReturnTaxi(), true);
  assert.equal(journey.finishJourney(), false);
  assert.equal(snapshot(journey.state).taxiRemainingSeconds, 120);
  assert.deepEqual(phoneApps(journey.state), ['taxi']);
  const skipped = new Journey(structuredClone(journey.state));
  assert.equal(skipped.skipTaxiRide(), true);
  assert.equal(snapshot(skipped.state).taxiRemainingSeconds, 5);
  assert.equal(skipped.skipTaxiRide(), false);
  skipped.advance(5);
  assert.equal(snapshot(skipped.state).taxiStatus, 'stopped');
  journey.advance(119);
  assert.equal(journey.openTaxiDoor(), false);
  assert.equal(snapshot(journey.state).taxiRemainingSeconds, 1);
  journey.advance(1);
  assert.equal(snapshot(journey.state).taxiStatus, 'stopped');
  assert.equal(snapshot(journey.state).taxiRideProgress, 1);
  assert.equal(journey.openTaxiDoor(), true);
  assert.equal(journey.arriveBeach(), true);
  assert.equal(journey.state.location, 'beach');
  assert.equal(journey.finishJourney(), true);
  assert.equal(snapshot(journey.state).journeyComplete, true);
  const resumed = new Journey(structuredClone(journey.state));
  assert.equal(resumed.state.flags.journeyComplete, true);
  assert.equal(resumed.state.flags.luggageCollected, true);
  assert.equal(resumed.finishJourney(), false);
});

test('состояние своего места сохраняет свет и штору, старые книги не отображаются', () => {
  const journey = new Journey(aboard().state);
  assert.equal(snapshot(journey.state).readingLightOn, true);
  assert.equal(snapshot(journey.state).curtainClosed, false);
  journey.state.flags.readingLightOn = false;
  journey.state.flags.curtainClosed = true;
  journey.state.bookPage = 3;
  const resumed = new Journey(structuredClone(journey.state));
  assert.equal(snapshot(resumed.state).readingLightOn, false);
  assert.equal(snapshot(resumed.state).oppositeLightOn, true);
  delete resumed.state.flags.oppositeLightOn;
  const legacy = new Journey(resumed.state);
  assert.equal(snapshot(legacy.state).oppositeLightOn, false);
  legacy.state.flags.oppositeLightOn = true;
  assert.equal(snapshot(legacy.state).readingLightOn, false);
  assert.equal(snapshot(resumed.state).curtainClosed, true);
  assert.equal(snapshot(resumed.state).bookPage, 0);
});

test('утренние подсказки оставляют телефон напоследок', () => {
  const j = new Journey();
  j.start();
  j.wakeUp();
  j.switchBedsideLamp();
  j.getOutOfBed();
  assert.equal(journeyHint(j.state), 'Умойтесь у раковины в ванной.');
  j.washAtHome();
  assert.equal(journeyHint(j.state), 'Оденьтесь в гардеробной.');
  j.getDressed();
  assert.equal(journeyHint(j.state), 'Возьмите паспорт и билет со стола.');
  j.state.flags.documents = true;
  assert.equal(journeyHint(j.state), 'Заберите дорожную сумку.');
  j.state.flags.packed = true;
  assert.equal(journeyHint(j.state), 'Возьмите телефон с тумбочки у кровати.');
  assert.equal(j.openApartmentDoor(), false);
  j.takePhone();
  assert.equal(j.openApartmentDoor(), true);
});

test('сборы в любом порядке, подсказки пропускают готовые дела', () => {
  const j = new Journey();
  j.start();
  j.wakeUp();
  j.switchBedsideLamp();
  j.getOutOfBed();
  assert.equal(journeyHint(j.state), 'Умойтесь у раковины в ванной.');
  j.state.flags.packed = true;
  j.state.flags.documents = true;
  assert.equal(j.openWardrobeDoor(), true);
  assert.equal(j.getDressed(), true);
  assert.match(journeyHint(j.state), /Умойтесь/);
  assert.equal(j.openApartmentDoor(), false);
  assert.equal(j.takePhone(), true);
  assert.equal(journeyHint(j.state), 'Умойтесь у раковины в ванной.');
  assert.equal(j.washAtHome(), true);
  assert.match(journeyHint(j.state), /Вещи готовы/);
  assert.equal(j.openApartmentDoor(), true);
});

test('гардеробная закрывается, если открыть её и отойти, не заходя внутрь', () => {
  const j = new Journey();
  j.start();
  j.wakeUp();
  j.switchBedsideLamp();
  j.getOutOfBed();
  j.openWardrobeDoor();
  assert.equal(j.followHomeDoors(1, 1.55, 0), false);
  assert.equal(j.followHomeDoors(2.9, 1.55, 0), false);
  assert.equal(j.followHomeDoors(2.9, 2.1, 0), false);
  assert.equal(j.followHomeDoors(2.9, 3, 0), true);
  assert.equal(j.state.flags.wardrobeDoorOpen, false);
  assert.equal(j.followHomeDoors(2.9, 3, 0), false);

  j.openWardrobeDoor();
  assert.equal(j.followHomeDoors(1, 1.55, 0), false);
  assert.equal(j.followHomeDoors(0.4, 1.55, 0), true);
  j.openWardrobeDoor();
  j.followHomeDoors(3.5, 1.55, 0);
  assert.equal(j.followHomeDoors(6, 2.5, 0), false);
  assert.equal(j.state.flags.wardrobeDoorOpen, true);
});

test('двери закрываются за спиной после прохода, их можно открыть для возвращения', () => {
  const j = new Journey();
  j.start();
  j.wakeUp();
  j.switchBedsideLamp();
  j.getOutOfBed();
  prepareForTrip(j);
  for (const [z, key] of [[-1.85, 'bathroomDoorOpen'], [1.55, 'wardrobeDoorOpen']] as const) {
    j.followHomeDoors(3, z, 0);
    assert.equal(j.state.flags[key], true);
    j.followHomeDoors(4, z, 0);
    j.followHomeDoors(3.5, z, 0);
    assert.equal(j.state.flags[key], true);
    assert.equal(j.followHomeDoors(3.1, z, 0), true);
    assert.equal(j.state.flags[key], false);
  }
  j.state.flags.documents = j.state.flags.packed = true;
  j.openApartmentDoor();
  j.reachHomeArea('stairwell');
  assert.equal(j.followHomeDoors(1.45, 3.6, 0), false);
  assert.equal(j.followHomeDoors(1.45, 5.1, 0), true);
  assert.equal(j.openApartmentDoor(), true);
  assert.equal(j.followHomeDoors(1.45, 5.1, 0), false);
  j.openBuildingDoor();
  j.reachHomeArea('courtyard');
  assert.equal(j.followHomeDoors(-5.5, 4, -6.1), true);
  assert.equal(j.state.flags.buildingDoorOpen, false);
  assert.equal(j.openBuildingDoor(), true);
});

test('последние пять секунд поезд подъезжает без повторной перемотки', () => {
  const journey = aboard(150);
  journey.state.flags.foundBerth = true;
  journey.skipToNextStop();
  assert.doesNotMatch(journeyHint(journey.state), /Пропустить/);
  journey.advance(4.9, 17);
  assert.equal(phase(journey.state), 'travel');
  assert.equal(journey.skipToNextStop(), false);
  journey.advance(0.11, 17);
  assert.equal(phase(journey.state), 'stop');
});

test('во время чаепития поезд идёт по расписанию, включая прибытие и отправление', () => {
  const stop = STOPS[1];
  for (const minute of [145, stop.arrival - 0.4, stop.departure - 0.4, TIMES.arrival - 0.4]) {
    const drinking = aboard(minute), watching = aboard(minute);
    for (let frame = 0; frame < 160; frame++) {
      drinking.advanceFrame(0.05, 'physical');
      watching.advanceFrame(0.05);
      assert.equal(drinking.state.minute, watching.state.minute);
    }
    assert.ok(drinking.state.minute > minute);
    assert.deepEqual(drinking.messages, watching.messages);
    assert.equal(drinking.drinkCabinTea(), true);
  }
});

test('заваривание не останавливает поезд, а перемотка ждёт раскрытия экрана', () => {
  const journey = aboard(145);
  journey.drinkCabinTea();
  journey.advanceFrame(4, 'transition');
  assert.equal(journey.state.minute, 145);
  assert.equal(journey.state.cabinTeaSecondsLeft, 6);
  journey.advanceFrame(0.05, 'revealing');
  assert.ok(journey.state.minute > 145);
  for (let i = 0; i < 120; i++) journey.advanceFrame(0.05);
  const start = journey.state.minute;
  for (let i = 0; i < 644; i++) journey.advanceFrame(0.05, 'physical');
  assert.ok(journey.state.minute > start + 9);
  assert.equal(journey.brewCabinTea(), true);
  assert.equal(journey.state.cabinTeaSecondsLeft, 10);
});

test('чай в купе можно заваривать повторно после двух отдельных пауз по десять секунд', () => {
  const journey = aboard();
  const phaseOfCup = () => snapshot(journey.state).cabinTeaPhase;
  assert.equal(new Journey().drinkCabinTea(), false);
  assert.equal(phaseOfCup(), 'ready');
  assert.equal(journey.brewCabinTea(), false);
  for (let cycle = 0; cycle < 2; cycle++) {
    assert.equal(journey.drinkCabinTea(), true);
    journey.advance(9.99, 17);
    assert.equal(phaseOfCup(), 'empty');
    assert.equal(journey.brewCabinTea(), false);
    journey.advance(0.01, 17);
    assert.equal(phaseOfCup(), 'refill');
    assert.equal(journey.drinkCabinTea(), false);
    assert.equal(journey.brewCabinTea(), true);
    assert.equal(snapshot(journey.state).cabinTeaDrunk, false);
    journey.advance(9.99, 17);
    assert.equal(phaseOfCup(), 'steeping');
    assert.equal(journey.drinkCabinTea(), false);
    assert.equal(journey.brewCabinTea(), false);
    journey.advance(0.01, 17);
    assert.equal(phaseOfCup(), 'ready');
  }
});

test('заварить новую кружку можно, когда сумка с чаем лежит на полке', () => {
  const journey = aboard();
  journey.state.flags.luggageStowed = false;
  assert.equal(journey.drinkCabinTea(), true);
  journey.advance(10);
  assert.equal(journey.brewCabinTea(), false);
  assert.equal(snapshot(journey.state).cabinTeaPhase, 'refill');
  assert.equal(journey.stowLuggage(), true);
  assert.equal(journey.brewCabinTea(), true);
  assert.equal(snapshot(journey.state).cabinTeaPhase, 'steeping');
});

test('пропуск дороги не ускоряет чай, обе паузы сохраняются и работают даже на конечной', () => {
  const journey = aboard(TIMES.departure + 1);
  journey.drinkCabinTea();
  journey.advance(4);
  assert.equal(journey.skipToNextStop(), true);
  const empty = new Journey(JSON.parse(JSON.stringify(journey.state)));
  assert.equal(empty.state.cabinTeaSecondsLeft, 6);
  assert.equal(snapshot(empty.state).cabinTeaDrunk, true);
  empty.advance(6);
  assert.equal(empty.brewCabinTea(), true);
  empty.advance(3);
  const steeping = new Journey(JSON.parse(JSON.stringify(empty.state)));
  assert.equal(snapshot(steeping.state).cabinTeaPhase, 'steeping');
  assert.ok(Math.abs(snapshot(steeping.state).cabinTeaSteepProgress - 0.3) < 1e-9);
  steeping.state.minute = TIMES.arrival;
  steeping.advance(7);
  assert.equal(steeping.drinkCabinTea(), true);
});

test('потолочный свет сохраняется отдельно в каждом купе и не переключает бра', () => {
  const state = newGame();
  const own = 'ceiling-light-07-9';
  const other = 'ceiling-light-08-1';
  state.cabinLights[own] = false;
  state.flags.oppositeLightOn = false;
  const saved = JSON.parse(JSON.stringify(state));
  const restored = snapshot(new Journey(saved).state);
  assert.equal(restored.cabinLights[own], false);
  assert.equal(restored.cabinLights[other] ?? true, true);
  assert.equal(restored.readingLightOn, true);
  assert.equal(restored.oppositeLightOn, false);
  delete saved.cabinLights;
  assert.deepEqual(snapshot(new Journey(saved).state).cabinLights, {});
});

test('сумка появляется на полке только после действия и остаётся там между остановками', () => {
  const journey = aboard(TIMES.boarding);
  journey.state.location = 'station';
  journey.state.flags.boarded = false;
  journey.state.flags.luggageStowed = false;
  assert.equal(journey.stowLuggage(), false);
  assert.equal(journey.board(), true);
  assert.equal(snapshot(journey.state).luggageStowed, false);
  assert.match(journeyHint(journey.state), /купе 9–12.*верхнюю полку/);
  const resumed = new Journey(structuredClone(journey.state));
  assert.equal(resumed.state.flags.luggageStowed, false);
  assert.equal(resumed.stowLuggage(), true);
  assert.equal(resumed.stowLuggage(), false);
  assert.equal(snapshot(resumed.state).luggageStowed, true);
  assert.doesNotMatch(journeyHint(resumed.state), /Положите сумку/);
  resumed.state.minute = STOPS[1].arrival;
  assert.equal(resumed.leave(), true);
  assert.equal(resumed.board(), true);
  assert.equal(new Journey(resumed.state).state.flags.luggageStowed, true);
  resumed.state.minute = TIMES.arrival;
  assert.equal(resumed.collectLuggage(), true);
  assert.equal(snapshot(resumed.state).luggageStowed, false);
  assert.equal(resumed.stowLuggage(), false);
});

test('старые сохранения помнят автоматическую укладку, а сумку при себе не нужно искать на конечной', () => {
  const journey = aboard(TIMES.arrival);
  delete journey.state.flags.luggageStowed;
  assert.equal(new Journey(journey.state).state.flags.luggageStowed, true);
  journey.state.flags.luggageStowed = false;
  assert.equal(journey.collectLuggage(), false);
  assert.match(journeyHint(journey.state), /Вещи с вами/);
  assert.equal(journey.leave(), true);
  assert.equal(journey.leaveFinalStation(), true);
});

test('на промежуточных остановках подсказка ведёт к своему пути', () => {
  for (const [stop, track] of [[STOPS[1], 2], [STOPS[2], 3], [STOPS[3], 1]] as const) {
    const journey = aboard(stop.arrival);
    journey.state.location = 'station';
    const platform = track === 1 ? 'Перрон' : 'Платформа ' + track;
    assert.match(journeyHint(journey.state, platform), new RegExp('Путь ' + track));
    assert.doesNotMatch(journeyHint(journey.state, platform), /через переход/);
    assert.match(journeyHint(journey.state, 'Подземный переход'), new RegExp('платформу ' + track));
  }
});

test('на конечной цель не раскрывает маршрут к выходу', () => {
  const final = aboard(TIMES.arrival);
  final.state.location = 'station';
  final.state.flags.luggageStowed = false;
  for (const place of ['Платформа 2', 'Платформа 3', 'Запасной путь', 'Подземный переход', 'Перрон', 'Зал']) {
    assert.equal(journeyHint(final.state, place), 'Выйдите в город через вокзал.');
  }
});
