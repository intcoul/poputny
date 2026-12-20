import test from 'node:test';
import assert from 'node:assert/strict';
import { NullEngine, Scene, StandardMaterial, TransformNode } from '@babylonjs/core';
import { buildTurnout, switches, trackPose } from './station-turnout.ts';
import { stationTrack, stationFloor, trackX, yardLength } from './station-walk.ts';
import { STOPS } from './content.ts';

test('поезд останавливается у нужного края платформы на каждой станции', () => {
  assert.deepEqual(STOPS.map(stop => stationTrack(stop.name)), [1, 2, 3, 1, 2]);
  for (const stop of STOPS) {
    const track = stationTrack(stop.name);
    for (let z = -30; z <= 60; z++) {
      assert.deepEqual(trackPose(track, z), { x: trackX[track], yaw: 0 });
    }
    assert.equal(stationFloor(trackX[track] + 3.2, -10.7, 0, track), 0);
  }
});

test('с обеих сторон станции ветки плавно вливаются в соседние пути', () => {
  for (const direction of [-1, 1]) {
    for (let d = 0; d <= yardLength + 1; d++) {
      const z = direction * d;
      const outer = trackPose(3, z), middle = trackPose(2, z);
      assert.ok(outer.x <= middle.x && middle.x <= 0);
      if (d >= 241) assert.ok(outer.x === middle.x && outer.yaw === middle.yaw);
      if (d === 302) assert.deepEqual(middle, { x: -4.5, yaw: 0 });
      if (d > yardLength) assert.equal(Math.abs(middle.x) + Math.abs(middle.yaw), 0);
      for (const track of [2, 3] as const) {
        const a = trackPose(track, z), b = trackPose(track, z + direction);
        assert.ok(b.x >= a.x && b.x - a.x < 0.25);
        assert.ok(Math.abs(a.yaw - b.yaw) < 0.008);
        assert.ok(Math.abs(Math.tan(a.yaw) - (b.x - a.x) * direction) < 0.004);
      }
    }
  }
});

test('у занятого второго пути закрыты оба спуска на рельсы, переход открыт', () => {
  for (const x of [-13.5, -19.5]) {
    assert.equal(stationFloor(x, 60, 0, 2), null);
    assert.ok(stationFloor(x, 60, 0, 3) === 0);
  }
  assert.equal(stationFloor(-16.5, 25.7, -4.5, 2), -4.5);
});

test('сначала сходятся боковые пути, затем идёт отдельный съезд между сквозными путями', () => {
  const [outer, middle, entry, exit] = switches;
  assert.ok(outer.span[1] <= middle.span[0]);
  assert.ok(middle.span[1] < entry.span[0]);
  assert.ok(entry.frog < exit.frog);
  for (const j of switches) {
    for (const sign of [-1, 1]) {
      const gap = (d: number) => j.side * (trackPose(j.track, sign * d).x - j.through);
      assert.ok(Math.abs(gap(j.frog) - 1.56) < 0.001);
      assert.ok(gap(j.tip) < 0.07);
      assert.ok(gap(j.heel) > 0.4);
      assert.ok(Math.abs(j.frog - j.tip) > 15);
    }
  }
});

test('на каждом конце станции четыре стрелки переводятся по маршруту без дублирования остряков', () => {
  const engine = new NullEngine();
  try {
    const scene = new Scene(engine);
    const station = new TransformNode('station', scene);
    const material = new StandardMaterial('test', scene);
    const turnout = buildTurnout(scene, station, material, material, material, material);
    const points = station.getChildMeshes().filter(mesh => mesh.name === 'Остряки стрелочного перевода');
    assert.equal(points.length, 16);
    for (const mesh of station.getChildMeshes()) {
      assert.ok(mesh.getVerticesData('position')!.every(Number.isFinite));
    }
    for (const track of [1, 2, 3, 1] as const) {
      turnout.select(track, 3159);
      for (let i = 0; i < points.length; i += 2) {
        const diverted = track >= switches[(i / 2) % switches.length].track;
        assert.equal(points[i].isEnabled(), !diverted);
        assert.equal(points[i + 1].isEnabled(), diverted);
      }
    }
  } finally {
    engine.dispose();
  }
});
