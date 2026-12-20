import { Color3, MaterialPluginBase, Mesh, PBRMaterial, RawTexture, Scene, Texture, TransformNode, Vector3, VertexData } from '@babylonjs/core';
import { yardLength } from './station-walk.ts';
import { TIMES } from './content.ts';
import { nearestRouteStation, cityDistance, riverVistas, routeVistas, viaductSegment, trainRouteBiome, trainRouteDistance, trainRouteMinute } from './route.ts';
import { createTerrainMaterial } from './terrain-material.ts';

const landmarkSegments = [...routeVistas.keys()];
const riverLandmarks = [...riverVistas.keys()];
const riverSections: { start: number; end: number }[] = [];
let riverStart = -1;
for (let minute = TIMES.departure; minute <= TIMES.arrival; minute++) {
  const river = trainRouteBiome(minute) === 'river';
  if (river && riverStart < 0) riverStart = trainRouteDistance(minute);
  if (!river && riverStart >= 0) {
    riverSections.push({ start: riverStart, end: trainRouteDistance(minute) });
    riverStart = -1;
  }
}

function smooth(value: number) {
  const amount = Math.max(0, Math.min(1, value));
  return amount * amount * (3 - 2 * amount);
}

function control(index: number) {
  let seed = Math.imul(index + 9137, 2246822519) >>> 0;
  function next() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const biome = trainRouteBiome(trainRouteMinute(Math.max(0, index * 390)));
  const height = ({ city: 2, fields: 5, forest: 13, river: 12, steppe: 8, hills: 34, mountains: 65 } as Record<string, number>)[biome] ?? 8;
  return {
    leftHeight: height * (0.6 + next() * 0.85), rightHeight: height * (0.5 + next() * 0.95),
    ridgeDistance: 90 + next() * 65, valleyDistance: 205 + next() * 50,
    nearBank: -31 - next() * 22, farBank: -178 - next() * 58,
    bankDepth: 5 + next() * 12, ditch: 16 + next() * 7,
    firstField: 46 + next() * 35, secondField: 106 + next() * 57
  };
}
const controls = new Map<number, ReturnType<typeof control>>();
function terrainRelief(x: number, z: number, scale: number) {
  const column = Math.floor(x / scale);
  const row = Math.floor(z / scale);
  const horizontal = smooth(x / scale - column);
  const vertical = smooth(z / scale - row);
  const heights: number[] = [];
  for (const rowOffset of [0, 1]) {
    for (const columnOffset of [0, 1]) {
      let seed = Math.imul(column + columnOffset + 751, 73856093) ^ Math.imul(row + rowOffset + 137, 19349663);
      seed = Math.imul(seed ^ (seed >>> 16), 2246822519);
      heights.push((seed >>> 0) / 4294967296);
    }
  }
  const near = heights[0] + (heights[1] - heights[0]) * horizontal;
  const far = heights[2] + (heights[3] - heights[2]) * horizontal;
  return near + (far - near) * vertical - 0.5;
}

function course(z: number) {
  const index = Math.floor(z / 390);
  if (!controls.has(index)) controls.set(index, control(index));
  if (!controls.has(index + 1)) controls.set(index + 1, control(index + 1));
  const first = controls.get(index)!;
  const second = controls.get(index + 1)!;
  const amount = smooth(z / 390 - index);
  const result = { ...first };
  for (const key of Object.keys(result) as (keyof typeof result)[]) result[key] += (second[key] - first[key]) * amount;
  return result;
}

function landmarkPlateau(z: number, segments: number[], margin: number) {
  let plateau = 0;
  for (const segment of segments) plateau = Math.max(plateau, 1 - smooth((Math.abs(z - segment * 65) - 34) / margin));
  return plateau;
}

// A terrain row and its normals sample the same three cross sections hundreds
// of times. Retain a few rows while the landscape streams past the carriage.
const bankRows = new Map<number, ReturnType<typeof sampleBanks>>();
export function routeRiverBanks(absoluteZ: number) {
  const cached = bankRows.get(absoluteZ);
  if (cached) return cached;
  if (bankRows.size >= 64) bankRows.clear();
  const banks = sampleBanks(absoluteZ);
  bankRows.set(absoluteZ, banks);
  return banks;
}

function sampleBanks(absoluteZ: number) {
  let strength = 0;
  for (const section of riverSections) {
    const entering = smooth((absoluteZ - section.start + 180) / 300);
    const leaving = smooth((section.end + 180 - absoluteZ) / 300);
    strength = Math.max(strength, entering * leaving);
  }
  const profile = course(absoluteZ);
  const landing = landmarkPlateau(absoluteZ, riverLandmarks, 100);
  strength = Math.max(strength, landing);
  // Both banks follow the valley, with separate coves and spits along the waterline.
  const sweep = 24 * Math.sin(absoluteZ / 73) + 12 * Math.sin(absoluteZ / 39);
  const nearBank = Math.min(-26, profile.nearBank - 5 + sweep
    + terrainRelief(11, absoluteZ, 33) * 17 + terrainRelief(19, absoluteZ, 12) * 4);
  const farBank = Math.min(nearBank - 48, profile.farBank * 0.68 + sweep
    + terrainRelief(191, absoluteZ, 72) * 77 + terrainRelief(137, absoluteZ, 20) * 16);
  // Keep pier landings fixed, but let the current cut an asymmetric bend
  // through the bridge reach. The abutments stay above both high banks.
  const bridgeZ = absoluteZ - 45 * 65;
  const bend = 1 - smooth((Math.abs(bridgeZ) - 34) / 76);
  const cove = (1 - landmarkPlateau(absoluteZ, riverLandmarks, 17)) * landing;
  const near = nearBank + (-38 - nearBank) * landing
    + cove * (7 + 8 * Math.sin(absoluteZ / 12) + 3 * Math.sin(absoluteZ / 5)) - bend * (6 + 7 * Math.sin(bridgeZ / 24) + 1.6 * Math.sin(bridgeZ / 6));
  // The diagonal bridge reaches the opposite bank 102 m upstream of its origin.
  const farLanding = Math.max(landing, 1 - smooth((Math.abs(bridgeZ + 60) - 54) / 69));
  const far = farBank + (-202 - farBank) * farLanding + bend * (9 + 10 * Math.cos(bridgeZ / 31) + 2 * Math.sin(bridgeZ / 8));
  return {
    near: -520 + (Math.min(-26 - 16 * islandClearance(absoluteZ), near) + 520) * strength,
    far: -520 + (far + 520) * strength,
    // Ease the meadow down to the water so a seated passenger can see the
    // gravel margin. Keep the short banks under the fixed docks and stairs.
    depth: 15 + profile.bankDepth * 0.5 - (11 + profile.bankDepth * 0.5) * (landing - cove),
    strength,
    waterHeight: -2.20
  };
}

// Keep the riverbank below the embankment only where the outer siding fans out.
function islandClearance(absoluteZ: number) {
  return smooth((240 - Math.abs(absoluteZ - nearestRouteStation(absoluteZ).distance)) / 125);
}

// Landscape Z runs opposite to the station's local Z. Keep the island
// platforms and their sidings level, blending back into the embankment.
export function stationYard(absoluteZ: number) {
  const station = nearestRouteStation(absoluteZ);
  const z = station.distance - absoluteZ;
  return 1 - smooth((Math.abs(z) - yardLength) / 30);
}

export function routeTerrainHeight(x: number, absoluteZ: number): number {
  if (x >= -7 && x <= 28) return -1.12;
  const profile = course(absoluteZ);
  const distance = x < -7 ? -x - 7 : x - 28;
  const height = x < -7 ? profile.leftHeight : profile.rightHeight;
  const distances = [0, 12, 40, profile.ridgeDistance, profile.valleyDistance, 350, 480, 720, 1050, 1450, 2200];
  const heights = x < -7
    ? [0, 0, height * 0.015, height * 0.10, -height * 0.04, height * 0.35, height * 0.65, height * 1.7, height * 0.95, height * 2.5, height * 1.3]
    : [0, 0, height * 0.035, height, height * 0.22, height * 1.22, height * 0.65, height * 1.7, height * 0.95, height * 2.5, height * 1.3];
  let elevation = heights.at(-1)!;
  for (let index = 1; index < distances.length; index++) {
    if (distance > distances[index]) continue;
    const amount = smooth((distance - distances[index - 1]) / (distances[index] - distances[index - 1]));
    elevation = heights[index - 1] + (heights[index] - heights[index - 1]) * amount;
    break;
  }
  const ditch = 1 - smooth(Math.abs(distance - profile.ditch) / 3.8);
  elevation -= ditch * 0.65;
  const reliefAmount = smooth((distance - 42) / 70);
  const broadRelief = terrainRelief(x, absoluteZ, 92) * height * 0.34;
  const smallRelief = terrainRelief(x, absoluteZ, 23) * Math.min(3.8, height * 0.10);
  const nearRelief = x < -7 ? 0.48 + 0.52 * smooth((distance - 140) / 300) : 1;
  elevation += (broadRelief + smallRelief) * reliefAmount * nearRelief;
  const tracksideRelief = terrainRelief(x, absoluteZ, 42) * 1.7 + terrainRelief(x, absoluteZ, 23) * 0.85;
  elevation += tracksideRelief * smooth((distance - 8) / 8) * (1 - smooth((distance - 60) / 50));
  const plateauWidth = x < 0 ? 110 : 125;
  const plateau = landmarkPlateau(absoluteZ, landmarkSegments, 64) * (1 - smooth((distance - plateauWidth) / 65));
  const urbanGrade = (1 - smooth((cityDistance(absoluteZ) - 560) / 90)) * (1 - smooth((Math.abs(x) - 210) / 100));
  let ground = -1.12 + elevation * (1 - plateau) * (1 - urbanGrade);
  if (x < -7 && x > -45) {
    const grade = stationYard(absoluteZ) * smooth((x + 45) / 13);
    ground += (-1.12 - ground) * grade;
  }
  const viaductEnd = Math.abs(absoluteZ - viaductSegment * 65);
  const approach = smooth((viaductEnd - 36) / 16) * (1 - smooth((viaductEnd - 75) / 55));
  const approachWidth = 1 - smooth((Math.abs(x + 88) - 8) / 24);
  ground += (12.4 - ground) * approach * approachWidth;
  const river = routeRiverBanks(absoluteZ);
  if (river.strength < 0.005) return ground;
  if (x < river.near && x > river.far) return river.waterHeight - 1.2;
  if (x >= river.near && x < river.near + river.depth) {
    const amount = smooth((x - river.near) / Math.min(river.depth, -10 - 22 * islandClearance(absoluteZ) - river.near));
    ground = river.waterHeight + 0.02 + (ground - river.waterHeight - 0.02) * amount;
  }
  if (x <= river.far && x > river.far - river.depth) {
    const amount = smooth((river.far - x) / river.depth);
    ground = river.waterHeight + 0.02 + (ground - river.waterHeight - 0.02) * amount;
  }
  return ground;
}

export function routeTerrainColor(x: number, z: number) {
  const profile = course(z);
  const banks = routeRiverBanks(z);
  const distance = x < 0 ? -x : x - 23;
  const field = distance > profile.firstField && distance < profile.secondField;
  const shore = banks.strength > 0.005 && (Math.abs(x - banks.near) < banks.depth || Math.abs(x - banks.far) < banks.depth);
  return shore ? [0.70, 0.67, 0.53, 1] : field ? [0.83, 0.80, 0.57, 1] : [0.70, 0.78, 0.57, 1];
}

export function routeTerrainColumns(z: number) {
  const columns = [-470, -380, -310, -260, -230, -200, -170, -145, -125, -105, -85, -67, -53, -42, -33, -27, -24.2, -23, -20.8, -19, -15, -12.2, -11, -8.8, -7, 0, 3.9, 8, 17, 23, 28, 33, 38, 44, 52, 65, 81, 103, 130, 160, 200, 245, 300, 380, 470];
  const banks = routeRiverBanks(z);
  if (banks.near <= -470) return [...columns, -440, -425, -410, -395, -360, -345].sort((a, b) => a - b);

  // Keep each shoreline at a fixed column across neighbouring rows. Sorting
  // bank vertices among the field grid let land triangles cut across bends.
  const { far, near, depth } = banks;
  const farTop = Math.max(-470, far - depth);
  const nearTop = Math.min(-24.2, near + depth);
  const riverSide = [
    ...Array.from({ length: 10 }, (_, i) => -470 + (farTop + 470) * i / 9),
    far - depth * 0.45, far - 0.7, far, far + 0.6,
    near - 0.6, near, near + 0.7, (near + nearTop) / 2, nearTop,
    ...[0.25, 0.5, 0.75].map(t => nearTop + (-24.2 - nearTop) * t)
  ];
  return [...riverSide.map(x => Math.max(-470, x)), ...columns.slice(columns.indexOf(-24.2))];
}

export const riverColumns = [0, 1];
export function riverCrossSection(banks: ReturnType<typeof routeRiverBanks>) {
  return riverColumns.map(fraction =>
    Math.max(-470, Math.min(470, banks.far + (banks.near - banks.far) * fraction)));
}

export function riverGrove(z: number) {
  return smooth(0.5 + 0.39 * Math.sin(z / 17) + 0.36 * Math.sin(z / 6.4) + 0.12 * Math.sin(z / 2.7));
}

// All reaches share one water colour. Ripples vary its brightness slightly,
// while only the narrow reflection in the direction of the moon adds light.
class RiverReflections extends MaterialPluginBase {
  // Babylon keys the shader cache by plugin class. River and sea inject
  // different reflection code even when their PBR material settings match.
  override getClassName() { return 'RiverReflections'; }

  constructor(material: PBRMaterial) {
    super(material, 'Рябь и лунная дорожка', 181, {}, true, true);
  }

  getCustomCode(shaderType: string) {
    if (shaderType !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: `
        #ifdef BUMP
        vec2 swell = texture2D(bumpSampler, vBumpUV * vec2(0.16, 0.31)).rg - 0.5;
        vec2 chop = texture2D(bumpSampler, vBumpUV + swell * 0.14).rg - 0.5;
        float wave = swell.x * 0.72 + chop.x + chop.y * 0.36;
        float moonAngle = viewDirectionW.z - 0.31 * viewDirectionW.x;
        float path = exp(-180.0 * moonAngle * moonAngle);
        float glitter = smoothstep(0.13, 0.36, wave + chop.y * 0.55) * path;
        finalEmissive = finalEmissive * clamp(1.0 + wave * 0.9, 0.80, 1.20)
          + vec3(0.32, 0.34, 0.31) * glitter;
        #endif
      `
    };
  }
}

export function createRiverMaterial(scene: Scene) {
  const existing = scene.getMaterialByName('Течение реки в низине');
  if (existing) return existing as PBRMaterial;
  const water = new PBRMaterial('Течение реки в низине', scene);
  water.albedoColor = new Color3(0.004, 0.004, 0.004);
  water.emissiveColor.set(0.021, 0.031, 0.035);
  water.roughness = 0.46;
  water.metallic = 0.08;
  water.environmentIntensity = 0.08;
  water.maxSimultaneousLights = 2;
  const size = 128;
  const pixels = new Uint8Array(size * size * 4);
  for (let row = 0; row < size; row++) for (let column = 0; column < size; column++) {
    const u = column / (size - 1) * Math.PI * 2;
    const v = row / (size - 1) * Math.PI * 2;
    const longRipple = Math.cos(u * 2 + v * 9 + 2 * Math.sin(u + v) + Math.sin(3 * u - v));
    const crossingRipple = Math.cos(u * 7 - v * 5 + 1.7);
    const fineRipple = Math.cos(u * 19 + v * 13 + 0.6);
    const x = longRipple * 0.28 + crossingRipple * 0.12 + fineRipple * 0.07;
    const y = longRipple * 0.42 - crossingRipple * 0.10 + fineRipple * 0.09;
    const length = Math.hypot(x, y, 1);
    const index = (row * size + column) * 4;
    pixels[index] = Math.round((x / length * 0.5 + 0.5) * 255);
    pixels[index + 1] = Math.round((y / length * 0.5 + 0.5) * 255);
    pixels[index + 2] = Math.round((1 / length * 0.5 + 0.5) * 255);
    pixels[index + 3] = 255;
  }
  const ripples = RawTexture.CreateRGBATexture(pixels, size, size, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  ripples.name = 'Мелкая ветровая рябь на реке';
  ripples.gammaSpace = false;
  ripples.anisotropicFilteringLevel = 8;
  ripples.level = 0.43;
  ripples.uScale = 0.95;
  ripples.vScale = 0.24;
  water.bumpTexture = ripples;
  new RiverReflections(water);
  scene.onBeforeRenderObservable.add(() => {
    const elapsed = Math.min(scene.getEngine().getDeltaTime(), 100) * scene.animationTimeScale;
    // Wrap only when the fine ripples and the slower swell both repeat.
    ripples.uOffset = (ripples.uOffset + elapsed * 0.000002) % 25;
    ripples.vOffset = (ripples.vOffset + elapsed * 0.000005) % 100;
  });
  return water;
}

export function createRouteTerrain(scene: Scene, chunks: TransformNode[]) {
  const land = createTerrainMaterial(scene);
  const water = createRiverMaterial(scene);
  const width = routeTerrainColumns(0).length;
  const terrain = chunks.map(chunk => {
    const ground = new Mesh('Продольный рельеф местности', scene);
    ground.parent = chunk; ground.material = land; ground.isPickable = false; ground.receiveShadows = false;
    const river = new Mesh('Извилистое русло реки', scene);
    river.parent = chunk; river.material = water; river.isPickable = false; river.receiveShadows = false;
    return { ground, river, segmentId: NaN, cut: false };
  });
  function gridIndices(width: number, positions?: number[], stationZ = 0) {
    const indices: number[] = [];
    for (let row = 0; row < 13; row++) for (let column = 0; column < width - 1; column++) {
      const corner = row * width + column;
      if (positions) {
        // Remove whole cells around the stairs. The slight overcut stays
        // under the platform slab, including where two streamed chunks meet.
        const z = stationZ - positions[3 * corner + 2];
        const left = positions[3 * corner], right = positions[3 * (corner + 1)];
        if (z > 13 && z - 5 < 24 && [5.6, -10.5, -22.5].some(x => left < x + 1.6 && right > x - 1.6)) continue;
      }
      indices.push(corner, corner + 1, corner + width, corner + 1, corner + width + 1, corner + width);
    }
    return indices;
  }
  const groundIndices = gridIndices(width), waterIndices = gridIndices(riverColumns.length);
  function upload(mesh: Mesh, positions: number[], normals: number[], uvs: number[], colors: number[], indices: number[], reindex = false) {
    if (mesh.getTotalVertices()) {
      mesh.updateVerticesData('position', positions, true, false);
      mesh.updateVerticesData('normal', normals, false, false);
      mesh.updateVerticesData('uv', uvs, false, false);
      if (colors.length) mesh.updateVerticesData('color', colors, false, false);
      if (reindex) mesh.setIndices(indices);
      return;
    }
    const data = new VertexData();
    data.positions = positions; data.normals = normals; data.uvs = uvs; data.indices = indices;
    if (colors.length) data.colors = colors;
    data.applyToMesh(mesh, true);
  }
  return {
    update(index: number, segmentId: number) {
      const section = terrain[index];
      if (section.segmentId === segmentId) return;
      section.segmentId = segmentId;
      const positions: number[] = [], normals: number[] = [], uvs: number[] = [], colors: number[] = [];
      const riverPositions: number[] = [], riverNormals: number[] = [], riverUvs: number[] = [];
      let riverVisible = false;
      for (let row = 0; row <= 13; row++) {
        const localZ = row * 5 - 32.5;
        const z = segmentId * 65 + localZ;
        const banks = routeRiverBanks(z);
        const rowColumns = routeTerrainColumns(z);
        for (const x of rowColumns) {
          const height = routeTerrainHeight(x, z);
          positions.push(x, height, localZ);
          const normal = new Vector3(routeTerrainHeight(x - 0.5, z) - routeTerrainHeight(x + 0.5, z), 1, routeTerrainHeight(x, z - 0.5) - routeTerrainHeight(x, z + 0.5)).normalize();
          normals.push(normal.x, normal.y, normal.z);
          uvs.push(x / 12, z / 12);
          colors.push(...routeTerrainColor(x, z));
        }
        riverVisible ||= banks.strength > 0.005 && banks.near > -470 && banks.far < 470;
        for (const x of riverCrossSection(banks)) {
          riverPositions.push(x, banks.waterHeight, localZ); riverNormals.push(0, 1, 0); riverUvs.push(x / 18, z / 18);
        }
      }
      const stationZ = nearestRouteStation(segmentId * 65).distance - segmentId * 65;
      const cut = stationZ + 32.5 > 13 && stationZ - 32.5 < 24;
      const indices = cut ? gridIndices(width, positions, stationZ) : groundIndices;
      upload(section.ground, positions, normals, uvs, colors, indices, cut || section.cut);
      section.cut = cut;
      upload(section.river, riverPositions, riverNormals, riverUvs, [], waterIndices);
      section.river.setEnabled(riverVisible);
    },
    meshes: terrain.flatMap(section => [section.ground, section.river])
  };
}
