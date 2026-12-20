import test from 'node:test';
import assert from 'node:assert/strict';
import { NullEngine, Ray, Scene, TransformNode, Vector3 } from '@babylonjs/core';
import { addCityDistance } from './city-distance.ts';
import { yardLength } from './station-walk.ts';
import { trackPose } from './station-turnout.ts';
import { cityJoin, stationOrigin } from './taxi-parking.ts';
import { STOPS } from './content.ts';
import { trainRouteDistance } from './route.ts';
import { createRouteTerrain, riverCrossSection, routeRiverBanks, routeTerrainColumns, routeTerrainHeight, stationYard } from './route-terrain.ts';

test('грунт не перекрывает лестницы на всех станциях и восстанавливается между ними', () => {
  const engine = new NullEngine();
  try {
    const scene = new Scene(engine);
    const terrain = createRouteTerrain(scene, [new TransformNode('chunk', scene)]);
    const ground = terrain.meshes[0];
    function hasGround(x: number, distance: number) {
      const segment = Math.round(distance / 65);
      terrain.update(0, segment);
      const ray = new Ray(new Vector3(x, 3, distance - segment * 65), Vector3.Down());
      return ray.intersectsMesh(ground).hit;
    }
    for (const stop of STOPS) {
      const distance = trainRouteDistance(stop.arrival);
      for (const z of [13.1, 16, 20, 23.9]) {
        for (const center of [5.6, -10.5, -22.5]) {
          for (const dx of [-1.59, 0, 1.59]) assert.equal(hasGround(center + dx, distance - z), false);
        }
        for (const track of [-28.5, -16.5, -4.5, 0]) {
          assert.equal(hasGround(track, distance - z), true);
          assert.equal(routeTerrainHeight(track, distance - z), -1.12);
        }
      }
      for (const x of [5.6, -10.5, -22.5]) assert.equal(hasGround(x, distance + 650), true);
    }
  } finally {
    engine.dispose();
  }
});


test('на обоих подходах к каждой станции пути остаются выше грунта и свободны от городской застройки', () => {
  for (const stop of STOPS) {
    for (let z = -yardLength; z <= yardLength; z += 5) {
      const distance = trainRouteDistance(stop.arrival) - z;
      assert.equal(stationYard(distance), 1);
      for (const track of [1, 2, 3] as const) {
        const { x } = trackPose(track, z);
        for (const edge of [-1.45, 1.45]) {
          const height = routeTerrainHeight(x + edge, distance);
          assert.ok(height < -0.93 && height >= -1.3, [stop.name, track, z, height].join(' '));
        }
      }
    }
  }
  const engine = new NullEngine();
  try {
    const scene = new Scene(engine);
    addCityDistance(scene, new TransformNode('city', scene));
    // The same city faces the other way at the terminus. Check entire triangles,
    // including wide road slabs whose vertices all lie outside the yard.
    for (const mesh of scene.meshes) {
      const positions = mesh.getVerticesData('position')!;
      const indices = mesh.getIndices()!;
      const offset = mesh.computeWorldMatrix(true).getTranslation();
      for (let i = 0; i < indices.length; i += 3) {
        const a = indices[i] * 3, b = indices[i + 1] * 3, c = indices[i + 2] * 3;
        const left = offset.x + Math.min(positions[a], positions[b], positions[c]);
        const right = offset.x + Math.max(positions[a], positions[b], positions[c]);
        const near = offset.z + Math.min(positions[a + 2], positions[b + 2], positions[c + 2]);
        const far = offset.z + Math.max(positions[a + 2], positions[b + 2], positions[c + 2]);
        const origin = right > stationOrigin.x - 32 && left < stationOrigin.x + 2 &&
          far > stationOrigin.z - yardLength && near < stationOrigin.z + yardLength;
        const terminus = right > cityJoin.x - 2 && left < cityJoin.x + 32 &&
          far > cityJoin.z - yardLength && near < cityJoin.z + yardLength;
        for (const center of [5.6, -10.5, -22.5]) {
          const stairAtOrigin = right > stationOrigin.x + center - 1.6 && left < stationOrigin.x + center + 1.6 &&
            far > stationOrigin.z + 13 && near < stationOrigin.z + 24;
          const stairAtTerminus = right > cityJoin.x - center - 1.6 && left < cityJoin.x - center + 1.6 &&
            far > cityJoin.z - 24 && near < cityJoin.z - 13;
          if (stairAtOrigin || stairAtTerminus) assert.fail(`${mesh.name} перекрывает лестницу при x=${center}`);
        }
        if (origin || terminus) assert.fail(`${mesh.name} пересекает пути при x=${left}…${right}, z=${near}…${far}`);
      }
    }
  } finally {
    engine.dispose();
  }
});


test('берега следуют изгибам русла без разрывов между участками рельефа', () => {
  const width = routeTerrainColumns(0).length;
  let nearColumn: number | undefined;
  let farColumn: number | undefined;
  for (let z = 0; z < trainRouteDistance(STOPS.at(-1)!.arrival); z += 5) {
    const banks = routeRiverBanks(z);
    const columns = routeTerrainColumns(z);
    assert.equal(columns.length, width);
    assert.ok(columns.every((x, i) => !i || x >= columns[i - 1]));
    if (banks.near <= -470) continue;
    const row = riverCrossSection(banks);
    assert.ok(Math.abs(row.at(-1)! - banks.near) < 1e-6);
    assert.ok(Math.abs(row[0] - Math.max(-470, banks.far)) < 1e-6);
    nearColumn ??= columns.indexOf(banks.near);
    assert.equal(columns[nearColumn], banks.near);
    if (banks.far > -470) {
      farColumn ??= columns.indexOf(banks.far);
      assert.equal(columns[farColumn], banks.far);
    }
  }
});

test('пристань выходит на воду, оба конца косого моста остаются на суше', () => {
  assert.ok(routeTerrainHeight(-54, 41 * 65 + 6) < -2.2);
  assert.ok(routeTerrainHeight(-35, 45 * 65 + 28) > -2.2);
  assert.ok(routeTerrainHeight(-210, 45 * 65 + 28 - 175 * 0.74) > -2.2);
});

test('на всех участках вода использует один материал без цветных пятен от вершин', () => {
  const engine = new NullEngine();
  try {
    const scene = new Scene(engine);
    const terrain = createRouteTerrain(scene, [new TransformNode('a', scene), new TransformNode('b', scene)]);
    const first = terrain.meshes[1], second = terrain.meshes[3];
    for (const segment of [41, 45, 69, 147]) {
      terrain.update(0, segment);
      terrain.update(1, segment + 1);
      assert.equal(first.material, second.material);
      for (const water of [first, second]) {
        assert.ok(water.isEnabled());
        assert.equal(water.isVerticesDataPresent('color'), false);
      }
    }
  } finally {
    engine.dispose();
  }
});

test('из правого окна по дороге к морю не видны дома на песке, на пути к вокзалу квартал остаётся', () => {
  const engine = new NullEngine();
  try {
    const scene = new Scene(engine);
    const city = addCityDistance(scene, new TransformNode('city', scene));
    for (const mesh of scene.meshes) mesh.computeWorldMatrix(true);
    // Passenger eye just before the city is unloaded, looking at the two
    // apartment blocks that used to disappear together through the right window.
    const eye = new Vector3(-258, 1.42, 521);
    const seesBuilding = (x: number, z: number) => {
      const direction = new Vector3(x, 7, z).subtract(eye);
      const ray = new Ray(eye, direction.normalize(), 230);
      return scene.meshes.some(mesh => mesh.isEnabled() && ray.intersectsMesh(mesh).hit);
    };
    for (const coastal of [false, true, false]) {
      city.setCoastal(coastal);
      assert.equal(seesBuilding(-159, 574), !coastal);
      assert.equal(seesBuilding(-65, 566), !coastal);
    }
  } finally {
    engine.dispose();
  }
});
