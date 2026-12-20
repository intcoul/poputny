import { Color3, Matrix, Mesh, PBRMaterial, Quaternion, Scene, StandardMaterial, Texture, TransformNode, Vector3, VertexData } from '@babylonjs/core';
import { cityDensity, trainRouteBiome, trainRouteMinute } from './route.ts';
import { riverColumns, riverCrossSection, createRiverMaterial, routeRiverBanks, routeTerrainColor, routeTerrainColumns } from './route-terrain.ts';
import { createTerrainMaterial } from './terrain-material.ts';

export function createDistantLandscape(scene: Scene, parent: TransformNode, heightAt: (x: number, z: number) => number) {
  const root = new TransformNode('Дальний мир за ближними пейзажами', scene);
  root.parent = parent;
  function surface(name: string, color: string) {
    const material = new PBRMaterial(name, scene);
    material.albedoColor = Color3.FromHexString(color).toLinearSpace();
    material.roughness = 0.94;
    material.metallic = 0;
    material.maxSimultaneousLights = 2;
    return material;
  }
  const ground = createTerrainMaterial(scene);
  const walls = surface('Дальние жилые кварталы', '#a8a69a');
  walls.emissiveColor.set(0.017, 0.022, 0.025);
  const roofs = surface('Дальние крыши и дороги', '#464c49');
  const windows = surface('Редкие окна дальнего города', '#d7ad72');
  windows.emissiveColor.set(0.60, 0.31, 0.10);
  const coolWindows = surface('Холодные окна служебных зданий', '#abc5b9');
  coolWindows.emissiveColor.set(0.21, 0.34, 0.30);
  const water = createRiverMaterial(scene);
  const trees = new StandardMaterial('Дальние рощи в лунном свете', scene);
  trees.diffuseTexture = new Texture('/textures/tree-billboard.png', scene);
  trees.diffuseTexture.hasAlpha = true;
  trees.useAlphaFromDiffuseTexture = true;
  trees.transparencyMode = 1;
  trees.alphaCutOff = 0.5;
  trees.backFaceCulling = false;
  trees.diffuseColor.set(0.40, 0.48, 0.36);
  trees.specularColor.set(0, 0, 0);
  trees.emissiveColor.set(0.012, 0.022, 0.015);
  trees.maxSimultaneousLights = 2;
  const parts = new Map<string, Mesh>();
  for (const [name, material] of [['walls', walls], ['roofs', roofs], ['gable', roofs], ['windows', windows], ['coolWindows', coolWindows], ['trees', trees]] as const) {
    const mesh = new Mesh(`Дальний слой · ${name}`, scene);
    let data = name === 'trees' ? VertexData.CreatePlane({ size: 1, sideOrientation: Mesh.DOUBLESIDE }) : VertexData.CreateBox({ size: 1 });
    if (name === 'gable') {
      data = new VertexData();
      data.positions = [-0.5, -0.5, -0.5, -0.5, -0.5, 0.5, -0.5, 0.5, 0, 0.5, -0.5, -0.5, 0.5, -0.5, 0.5, 0.5, 0.5, 0];
      data.indices = [0, 2, 1, 3, 4, 5, 0, 1, 4, 0, 4, 3, 0, 3, 5, 0, 5, 2, 2, 5, 4, 2, 4, 1];
      data.normals = [];
      VertexData.ComputeNormals(data.positions, data.indices, data.normals);
      data.uvs = [0, 0, 1, 0, 0.5, 1, 0, 0, 1, 0, 0.5, 1];
    }
    data.applyToMesh(mesh);
    mesh.material = material;
    mesh.parent = root;
    mesh.isPickable = false;
    mesh.receiveShadows = false;
    mesh.setEnabled(false);
    parts.set(name, mesh);
  }
  const chunks = Array.from({ length: 11 }, () => {
    const mesh = new Mesh('Дальний рельеф', scene);
    mesh.parent = root;
    mesh.material = ground;
    mesh.isPickable = false;
    return { mesh, id: NaN, pieces: new Map<string, number[]>() };
  });
  const ends = [-1, 1].map(direction => {
    const land = new Mesh('Продолжение местности вдоль состава', scene);
    land.parent = root; land.material = ground; land.isPickable = false;
    const river = new Mesh('Продолжение реки вдоль состава', scene);
    river.parent = root; river.material = water; river.isPickable = false;
    return { direction, land, river };
  });
  let lastNearCenter = NaN;
  let lastCenter = NaN;
  const continuedRows = new Map<number, ReturnType<typeof terrainRow>>();
  function terrainRow(z: number) {
    const positions: number[] = [], normals: number[] = [], uvs: number[] = [], colors: number[] = [];
    for (const x of routeTerrainColumns(z)) {
      positions.push(x, heightAt(x, z), z);
      const normal = new Vector3(heightAt(x - 0.5, z) - heightAt(x + 0.5, z), 1, heightAt(x, z - 0.5) - heightAt(x, z + 0.5)).normalize();
      normals.push(normal.x, normal.y, normal.z);
      uvs.push(x / 12, z / 12);
      colors.push(...routeTerrainColor(x, z));
    }
    const banks = routeRiverBanks(z);
    const riverPositions: number[] = [], riverUvs: number[] = [];
    for (const x of riverCrossSection(banks)) {
      riverPositions.push(x, banks.waterHeight, z);
      riverUvs.push(x / 18, z / 18);
    }
    return { positions, normals, uvs, colors, riverPositions, riverUvs };
  }
  function continueTerrain(center: number) {
    const width = routeTerrainColumns(0).length;
    const intervals = 312;
    const usedRows = new Set<number>();
    for (const end of ends) {
      const positions: number[] = [], normals: number[] = [], uvs: number[] = [], colors: number[] = [], indices: number[] = [];
      const riverPositions: number[] = [], riverNormals: number[] = [], riverUvs: number[] = [], riverIndices: number[] = [];
      for (let row = 0; row <= intervals; row++) {
        const z = center * 65 + end.direction * (292.5 + row * 5);
        usedRows.add(z);
        let data = continuedRows.get(z);
        if (!data) { data = terrainRow(z); continuedRows.set(z, data); }
        positions.push(...data.positions); normals.push(...data.normals); uvs.push(...data.uvs); colors.push(...data.colors);
        riverPositions.push(...data.riverPositions);
        for (const _ of riverColumns) riverNormals.push(0, 1, 0);
        riverUvs.push(...data.riverUvs);
      }
      if (!end.land.getTotalVertices()) {
        for (let row = 0; row < intervals; row++) {
          for (const [stride, faces] of [[width, indices], [riverColumns.length, riverIndices]] as const) {
            for (let column = 0; column < stride - 1; column++) {
              const vertex = row * stride + column;
              if (end.direction > 0) faces.push(vertex, vertex + 1, vertex + stride, vertex + 1, vertex + stride + 1, vertex + stride);
              else faces.push(vertex, vertex + stride, vertex + 1, vertex + 1, vertex + stride, vertex + stride + 1);
            }
          }
        }
      }
      for (const [mesh, vertices, shading, mapping, faces, tint] of [[end.land, positions, normals, uvs, indices, colors], [end.river, riverPositions, riverNormals, riverUvs, riverIndices, []]] as const) {
        if (mesh.getTotalVertices()) {
          mesh.updateVerticesData('position', vertices, true); mesh.updateVerticesData('normal', shading); mesh.updateVerticesData('uv', mapping);
          if (tint.length) mesh.updateVerticesData('color', [...tint]);
        } else {
          const data = new VertexData(); data.positions = vertices; data.normals = shading; data.uvs = mapping; data.indices = faces;
          if (tint.length) data.colors = [...tint];
          data.applyToMesh(mesh, true);
        }
      }
    }
    for (const z of continuedRows.keys()) if (!usedRows.has(z)) continuedRows.delete(z);
  }
  function fill(chunk: typeof chunks[number], id: number) {
    chunk.id = id;
    chunk.pieces.clear();
    let seed = Math.imul(id + 1901, 16807) >>> 0;
    function random() { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; }
    function place(name: string, x: number, y: number, z: number, width: number, height: number, depth: number, yaw = 0, pitch = 0) {
      const matrices = chunk.pieces.get(name) ?? [];
      Matrix.Compose(new Vector3(width, height, depth), Quaternion.RotationYawPitchRoll(yaw, pitch, 0), new Vector3(x, y, z)).copyToArray(matrices, matrices.length);
      chunk.pieces.set(name, matrices);
    }
    function lane(startX: number, startZ: number, endX: number, endZ: number, width: number) {
      const startY = heightAt(startX, startZ) + 0.06;
      const endY = heightAt(endX, endZ) + 0.06;
      const horizontal = Math.hypot(endX - startX, endZ - startZ);
      place('roofs', (startX + endX) / 2, (startY + endY) / 2, (startZ + endZ) / 2, width, 0.08, Math.hypot(horizontal, endY - startY) + 0.05, Math.atan2(endX - startX, endZ - startZ), -Math.atan2(endY - startY, horizontal));
    }
    const positions: number[] = [], normals: number[] = [], uvs: number[] = [], colors: number[] = [], indices: number[] = [];
    const distances = [470, 560, 670, 800, 970, 1170, 1410, 1660, 1930, 2200];
    for (const side of [-1, 1]) {
      const offset = positions.length / 3;
      for (let row = 0; row <= 64; row++) {
        const z = id * 320 - 162.5 + row * 5;
        for (const distance of distances) {
          const x = side * distance;
          const y = heightAt(x, z);
          const normal = new Vector3(heightAt(x - 0.5, z) - heightAt(x + 0.5, z), 1, heightAt(x, z - 0.5) - heightAt(x, z + 0.5)).normalize();
          positions.push(x, y, z); normals.push(normal.x, normal.y, normal.z); uvs.push(x / 12, z / 12);
          colors.push(...routeTerrainColor(x, z));
        }
      }
      for (let row = 0; row < 64; row++) for (let column = 0; column < distances.length - 1; column++) {
        const corner = offset + row * distances.length + column;
        if (side > 0) indices.push(corner, corner + 1, corner + distances.length, corner + 1, corner + distances.length + 1, corner + distances.length);
        else indices.push(corner, corner + distances.length, corner + 1, corner + 1, corner + distances.length, corner + distances.length + 1);
      }
    }
    const data = new VertexData();
    data.positions = positions; data.normals = normals; data.uvs = uvs; data.colors = colors; data.indices = indices;
    if (chunk.mesh.getTotalVertices()) {
      chunk.mesh.updateVerticesData('position', positions, true);
      chunk.mesh.updateVerticesData('normal', normals);
      chunk.mesh.updateVerticesData('uv', uvs);
      chunk.mesh.updateVerticesData('color', colors);
    } else data.applyToMesh(chunk.mesh, true);
    const biome = trainRouteBiome(trainRouteMinute(Math.max(0, id * 320)));
    const density = cityDensity(id * 320);
    const town = density > 0;
    const village = !town && (id === 24 || id === 48 || id === 73 || id === 126 || id === 157 || id === 191 || id === 229 || id === 268);
    for (const side of [-1, 1]) {
      const groves = town ? 5 : biome === 'steppe' ? 4 : 13;
      for (let grove = 0; grove < groves; grove++) {
        const groveX = side * (330 + random() * 760) + (side > 0 ? 23 : 0);
        const groveZ = id * 320 - 150 + random() * 300;
        const count = biome === 'forest' ? 24 : 11;
        for (let tree = 0; tree < count; tree++) {
          const x = groveX + (random() - 0.5) * 100;
          const z = groveZ + (random() - 0.5) * 70;
          const height = 7 + random() * 12;
          place('trees', x, heightAt(x, z) + height / 2, z, height * 0.78, height, 1, side * Math.PI / 2 + (random() - 0.5) * 0.5);
        }
      }
      if (!town && !village) continue;
      const rows = town ? Math.ceil(3 * density) : 1;
      for (let row = 0; row < rows; row++) {
        const streetDistance = 360 + row * 170;
        const streetX = side * (streetDistance - 18) + (side > 0 ? 23 : 0);
        for (let section = 0; section < 20; section++) {
          const startZ = id * 320 - 162.5 + section * 16;
          lane(streetX, startZ, streetX, startZ + 16, town ? 6.5 : 3.8);
        }
        if (village) {
          for (const z of [id * 320 - 156, id * 320 + 151]) place('roofs', streetX, heightAt(streetX, z) + 0.045, z, 10, 0.09, 12);
        }
        for (let building = 0; building < (town ? 7 : 5); building++) {
          const z = id * 320 - 135 + building * (town ? 44 : 62) + random() * 8;
          const x = side * (streetDistance + random() * 28) + (side > 0 ? 23 : 0);
          const width = town ? 18 + random() * 14 : 9 + random() * 5;
          const depth = town ? 22 + random() * 12 : 11;
          const localDensity = cityDensity(z);
          const floors = town ? 1 + Math.floor(localDensity * (3 + random() * 7)) : 1 + Math.floor(random() * 2);
          const height = floors * 2.9;
          const corners = [-1, 1].flatMap(dx => [-1, 1].map(dz => heightAt(x + dx * width / 2, z + dz * depth / 2)));
          const base = Math.max(...corners) + 0.2;
          const footing = Math.min(...corners) - 0.2;
          place('walls', x, (base + footing) / 2, z, width + 0.6, base - footing, depth + 0.6);
          place('walls', x, base + height / 2, z, width, height, depth);
          if (town) {
            place('roofs', x, base + height + 0.2, z, width + 0.7, 0.4, depth + 0.7);
            if (floors > 6) place('walls', x + side * width * 0.2, base + height + 1.2, z + depth * 0.2, 3.5, 2.0, 4.0);
          } else {
            place('gable', x, base + height + 1.2, z, width + 1.0, 2.4, depth + 1.0);
          }
          lane(streetX, z, x - side * width / 2, z, town ? 2.4 : 1.7);
          for (let floor = 0; floor < floors; floor++) for (let window = 0; window < 4; window++) {
            if (random() > 0.23) continue;
            place(random() < 0.18 ? 'coolWindows' : 'windows', x - side * (width / 2 + 0.025), base + 1.5 + floor * 2.9, z - depth * 0.36 + window * depth * 0.24, 0.035, 1.2, 1.1);
          }
        }
      }
    }
  }
  const landscape = {
    update(distance: number) {
      root.position.z = -distance;
      const nearCenter = Math.floor(distance / 65);
      if (nearCenter !== lastNearCenter) { lastNearCenter = nearCenter; continueTerrain(nearCenter); }
      const center = Math.floor(distance / 320);
      if (center === lastCenter) return;
      lastCenter = center;
      for (let index = 0; index < chunks.length; index++) {
        const id = center - 5 + index;
        const chunk = chunks[((id % chunks.length) + chunks.length) % chunks.length];
        if (chunk.id !== id) fill(chunk, id);
      }
      for (const [name, mesh] of parts) {
        const matrices = chunks.flatMap(chunk => chunk.pieces.get(name) ?? []);
        mesh.thinInstanceSetBuffer('matrix', matrices.length ? new Float32Array(matrices) : null, 16, true);
        mesh.setEnabled(matrices.length > 0);
      }
    }
  };
  landscape.update(0);
  return landscape;
}
