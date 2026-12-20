import { Color3, Matrix, Mesh, PBRMaterial, Quaternion, Scene, Texture, TransformNode, Vector3, VertexData } from '@babylonjs/core';
import { createDistantLandscape } from './distant-landscape.ts';
import { riverGrove, routeRiverBanks, stationYard } from './route-terrain.ts';
import { cityDensity, routeSceneryScale, routeVistas, viaductSegment } from './route.ts';

type Batch = { positions: number[]; normals: number[]; uvs: number[]; indices: number[] };
type Vista = { name: string; meshes: Mesh[]; river?: boolean };

export function trainLandscapeCharacter(segmentId: number, biome: string): 'birch' | 'sparse' | 'pine' | 'clearing' | 'rocky' | 'orchard' | 'telegraph' {
  segmentId /= routeSceneryScale;
  if (biome === 'city' || biome === 'station') return 'orchard';
  if (biome === 'river') return 'birch';
  if (biome === 'forest') {
    if (segmentId < 214) return 'birch';
    if (segmentId < 246) return 'pine';
    if (segmentId < 274) return 'clearing';
    if (segmentId < 302) return 'sparse';
    if (segmentId < 452) return 'pine';
    if (segmentId < 468) return 'clearing';
    return 'birch';
  }
  if (biome === 'fields') {
    if (segmentId < 115) return 'orchard';
    if (segmentId < 149) return 'telegraph';
    if (segmentId < 190) return 'clearing';
    if (segmentId < 561) return 'orchard';
    return 'telegraph';
  }
  if (biome === 'steppe') {
    if (segmentId < 732) return 'telegraph';
    if (segmentId < 776) return 'clearing';
    if (segmentId < 807) return 'sparse';
    return 'telegraph';
  }
  if (biome === 'hills') {
    if (segmentId < 866) return 'rocky';
    if (segmentId < 900) return 'orchard';
    if (segmentId < 1100) return 'rocky';
    if (segmentId < 1130) return 'pine';
    return 'sparse';
  }
  if (biome === 'mountains') {
    if (segmentId < 951) return 'rocky';
    if (segmentId < 983) return 'sparse';
    if (segmentId < 1023) return 'pine';
    if (segmentId < 1198) return 'rocky';
    if (segmentId < 1250) return 'clearing';
    if (segmentId < 1320) return 'pine';
    if (segmentId < 1371) return 'sparse';
    return 'rocky';
  }
  return 'sparse';
}

export function addTrainVistas(scene: Scene, sceneryChunks: TransformNode[], heightAt: (x: number, absoluteZ: number) => number = () => -1.12) {
  function material(name: string, color: string, roughness = 0.85) {
    const surface = new PBRMaterial(`За окном · ${name}`, scene);
    surface.albedoColor = Color3.FromHexString(color).toLinearSpace();
    surface.roughness = roughness;
    surface.metallic = 0;
    surface.maxSimultaneousLights = 2;
    return surface;
  }

  const stone = material('бетон и камень', '#96988b');
  const wetStone = material('мокрые прибрежные камни', '#56605a', 0.38);
  const plaster = material('светлая штукатурка', '#c3b99c');
  const brick = material('кирпич', '#936b51');
  const timber = material('старое дерево', '#716049');
  const roof = material('шифер и тёмная кровля', '#444f49');
  const metal = material('сталь', '#606c65', 0.55);
  const dark = material('стекло и глубокие проёмы', '#162321', 0.4);
  const earth = material('утоптанные дворы', '#55513d');
  const green = material('посадки и окрашенные вагоны', '#53674a');
  const straw = material('сухая трава', '#a18d58');
  const light = material('тёплые окна', '#d3b280');
  light.emissiveColor = new Color3(0.55, 0.31, 0.095);
  const coolLight = material('холодные окна', '#9db5b6');
  coolLight.emissiveColor = new Color3(0.14, 0.27, 0.31);
  const dimLight = material('приглушённые окна', '#937957');
  dimLight.emissiveColor = new Color3(0.12, 0.075, 0.025);
  const homeLights = [light, coolLight, dimLight];
  const red = material('редкие сигнальные огни', '#773f32');
  red.emissiveColor = new Color3(0.40, 0.045, 0.012);
  const textures = new Map<string, Texture>();
  function texture(name: string) {
    if (!textures.has(name)) {
      const image = new Texture(`/textures/${name}.jpg`, scene);
      image.anisotropicFilteringLevel = 4;
      textures.set(name, image);
    }
    return textures.get(name)!;
  }
  for (const [surface, prefix] of [[stone, 'wall'], [plaster, 'wall'], [brick, 'brick'], [timber, 'wood'], [roof, 'metal'], [metal, 'metal'], [earth, 'ground']] as const) {
    surface.albedoTexture = texture(`${prefix}-albedo`);
    surface.bumpTexture = texture(`${prefix}-normal`);
    surface.bumpTexture.level = 0.22;
    surface.bumpTexture.gammaSpace = false;
    surface.metallicTexture = texture(`${prefix}-roughness`);
    surface.metallicTexture.gammaSpace = false;
    surface.useRoughnessFromMetallicTextureAlpha = false;
    surface.useRoughnessFromMetallicTextureGreen = true;
    surface.useMetallnessFromMetallicTextureBlue = false;
    surface.albedoColor = surface === earth ? new Color3(0.52, 0.48, 0.40) : surface === roof ? new Color3(0.43, 0.49, 0.46) : new Color3(0.82, 0.79, 0.72);
  }
  metal.metallic = 0.45;
  roof.metallic = 0.12;
  const bark = material('кора стволов и ветвей', '#c2b4a1');
  bark.albedoTexture = texture('vegetation-bark-albedo');
  bark.bumpTexture = texture('vegetation-bark-normal');
  bark.bumpTexture.gammaSpace = false;
  bark.bumpTexture.level = 0.45;
  const birchBark = material('светлая береста', '#c0c0ab');
  birchBark.bumpTexture = bark.bumpTexture;
  const vegetationAtlas = new Texture('/textures/vegetation-atlas.png', scene);
  vegetationAtlas.hasAlpha = true;
  vegetationAtlas.anisotropicFilteringLevel = 4;
  vegetationAtlas.wrapU = Texture.CLAMP_ADDRESSMODE;
  vegetationAtlas.wrapV = Texture.CLAMP_ADDRESSMODE;
  const foliage = material('просвечивающая листва и разнотравье', '#c4c9b8', 0.98);
  foliage.albedoTexture = vegetationAtlas;
  foliage.emissiveTexture = vegetationAtlas;
  foliage.emissiveColor.set(0.06, 0.075, 0.055);
  foliage.useAlphaFromAlbedoTexture = true;
  foliage.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHATEST;
  foliage.alphaCutOff = 0.32;
  foliage.backFaceCulling = false;
  foliage.twoSidedLighting = true;
  const masonry = material('кладка старого виадука', '#aaa392');
  masonry.albedoTexture = texture('viaduct-stone-albedo');
  masonry.bumpTexture = texture('viaduct-stone-normal');
  masonry.bumpTexture.gammaSpace = false;
  masonry.bumpTexture.level = 0.5;
  const archStone = masonry.clone('Светлые замковые камни арок');
  archStone.albedoColor = Color3.FromHexString('#d4cbb4').toLinearSpace();
  const templates = new Map<string, Vista>();
  let batches = new Map<PBRMaterial, Batch>();

  function projectedUvs(data: VertexData, density = 1) {
    const uvs: number[] = [];
    for (let vertex = 0; vertex < data.positions!.length; vertex += 3) {
      const x = data.positions![vertex];
      const y = data.positions![vertex + 1];
      const z = data.positions![vertex + 2];
      if (Math.abs(data.normals![vertex + 1]) > 0.5) uvs.push(x * density, z * density);
      else if (Math.abs(data.normals![vertex]) > 0.5) uvs.push(z * density, y * density);
      else uvs.push(x * density, y * density);
    }
    data.uvs = uvs;
  }

  function append(surface: PBRMaterial, data: VertexData, transform: Matrix) {
    if (!data.uvs) projectedUvs(data);
    data.transform(transform);
    let batch = batches.get(surface);
    if (!batch) {
      batch = { positions: [], normals: [], uvs: [], indices: [] };
      batches.set(surface, batch);
    }
    const offset = batch.positions.length / 3;
    for (const value of data.positions!) batch.positions.push(value);
    for (const value of data.normals!) batch.normals.push(value);
    for (const value of data.uvs!) batch.uvs.push(value);
    for (const value of data.indices!) batch.indices.push(value + offset);
  }

  function box(surface: PBRMaterial, x: number, y: number, z: number, width: number, height: number, depth: number, pitch = 0, yaw = 0) {
    const data = VertexData.CreateBox({ width, height, depth });
    projectedUvs(data, surface === earth ? 0.25 : surface === brick ? 1.2 : 0.8);
    append(surface, data, Matrix.Compose(Vector3.One(), Quaternion.RotationYawPitchRoll(yaw, pitch, 0), new Vector3(x, y, z)));
  }

  function beam(surface: PBRMaterial, start: number[], end: number[], thickness: number) {
    const from = Vector3.FromArray(start);
    const to = Vector3.FromArray(end);
    const direction = to.subtract(from);
    const rotation = Quaternion.FromUnitVectorsToRef(Vector3.Up(), direction.normalizeToNew(), new Quaternion());
    append(surface, VertexData.CreateBox({ width: thickness, height: direction.length(), depth: thickness }), Matrix.Compose(Vector3.One(), rotation, from.add(to).scale(0.5)));
  }

  function cylinder(surface: PBRMaterial, x: number, y: number, z: number, diameter: number, height: number, pitch = 0, topDiameter = diameter) {
    const data = VertexData.CreateCylinder({ diameterTop: topDiameter, diameterBottom: diameter, height, tessellation: 10 });
    data.uvs = Array.from(data.uvs!, (value, index) => value * (index % 2 ? height : Math.PI * diameter) * 0.8);
    append(surface, data, Matrix.Compose(Vector3.One(), Quaternion.RotationYawPitchRoll(0, pitch, 0), new Vector3(x, y, z)));
  }

  function pitchedRoof(x: number, y: number, z: number, width: number, depth: number, rise = 1.7) {
    const slope = Math.atan2(rise, depth / 2);
    const length = Math.hypot(depth / 2, rise) + 0.35;
    for (const side of [-1, 1]) {
      box(roof, x, y + rise / 2, z + side * depth / 4, width + 0.65, 0.16, length, side * slope);
      box(timber, x, y - 0.06, z + side * (depth / 2 + 0.1), width + 0.7, 0.19, 0.12);
      box(metal, x, y - 0.12, z + side * (depth / 2 + 0.24), width + 0.72, 0.10, 0.12);
    }
    box(metal, x, y + rise + 0.1, z, width + 0.75, 0.13, 0.22);
    const data = new VertexData();
    data.positions = [x - width / 2, y, z - depth / 2, x - width / 2, y + rise, z, x - width / 2, y, z + depth / 2, x + width / 2, y, z - depth / 2, x + width / 2, y + rise, z, x + width / 2, y, z + depth / 2];
    data.indices = [0, 1, 2, 3, 5, 4];
    data.normals = [-1, 0, 0, -1, 0, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0];
    append(timber, data, Matrix.Identity());
  }

  function house(x: number, z: number, width = 7, depth = 9, floors = 1, surface = plaster, base = -1.12) {
    const height = floors * 2.7;
    box(stone, x, base + 0.20, z, width + 0.24, 0.4, depth + 0.24);
    box(surface, x, base + 0.35 + height / 2, z, width, height, depth);
    pitchedRoof(x, base + height + 0.35, z, width, depth);
    const front = x < 0 ? x + width / 2 : x - width / 2;
    const outward = x < 0 ? 1 : -1;
    for (let floor = 0; floor < floors; floor++) {
      for (const offset of [-depth * 0.3, 0, depth * 0.3]) {
        const y = base + 1.85 + floor * 2.7;
        box(plaster, front + outward * 0.04, y, z + offset, 0.1, 1.42, 1.25);
        const pane = (Math.abs(Math.round(x + z + offset)) + floor) % 5 < 2 ? homeLights[(Math.abs(Math.round(z + offset)) + floor) % homeLights.length] : dark;
        box(pane, front + outward * 0.10, y, z + offset, 0.04, 1.16, 1.0);
        box(timber, front + outward * 0.13, y, z + offset, 0.04, 1.16, 0.06);
        for (const edge of [-1, 1]) box(plaster, front + outward * 0.16, y, z + offset + edge * 0.60, 0.10, 1.45, 0.10);
        box(plaster, front + outward * 0.16, y + 0.67, z + offset, 0.10, 0.10, 1.3);
        box(metal, front + outward * 0.19, y - 0.70, z + offset, 0.32, 0.07, 1.35);
      }
    }
    box(brick, x - 1.6, base + height + 1.8, z + 1, 0.55, 2.0, 0.6);
    box(dark, x, base + 1.1, z - depth / 2 - 0.04, 1.0, 2.1, 0.08);
    box(stone, x, base + 0.12, z - depth / 2 - 0.65, 1.9, 0.24, 1.2);
    box(roof, x, base + 2.3, z - depth / 2 - 0.50, 1.7, 0.12, 1.05);
    for (const edge of [-1, 1]) {
      cylinder(metal, front + outward * 0.15, base + height / 2 + 0.1, z + edge * (depth / 2 + 0.24), 0.075, height + 0.2);
      box(dark, front + outward * 0.15, base + 0.22, z + edge * depth * 0.28, 0.04, 0.15, 0.40);
    }
  }

  function fence(x: number, start: number, end: number, height = 1.2) {
    for (let z = start; z <= end; z += 2.5) box(timber, x, -1.12 + height / 2, z, 0.13, height, 0.13);
    for (const y of [-0.73, -0.16]) box(timber, x, y, (start + end) / 2, 0.09, 0.10, end - start);

  }

  function yard(x: number, z: number, width: number, depth: number) {
    box(earth, x, -1.084, z, width, 0.025, depth);
  }

  function lamp(x: number, z: number, height = 4) {
    box(metal, x, -1.12 + height / 2, z, 0.10, height, 0.10);
    box(metal, x - 0.45, height - 1.18, z, 0.95, 0.08, 0.08);
    box(light, x - 0.80, height - 1.25, z, 0.40, 0.07, 0.20);
    box(earth, x - 0.80, -1.06, z, 2.0, 0.015, 3.4);
  }

  function utilityLine(x: number, start = -28, end = 28) {
    for (const z of [start, end]) {
      box(timber, x, 2.63, z, 0.16, 7.5, 0.16);
      box(metal, x, 6.2, z, 2.1, 0.11, 0.13);
    }
    for (const offset of [-0.85, 0, 0.85]) {
      beam(dark, [x + offset, 6.2, start], [x + offset, 5.55, 0], 0.025);
      beam(dark, [x + offset, 5.55, 0], [x + offset, 6.2, end], 0.025);
    }
  }

  function shed(x: number, z: number, width = 8, depth = 12, height = 3.5) {
    box(timber, x, -1.12 + height / 2, z, width, height, depth);
    pitchedRoof(x, height - 1.12, z, width, depth, 1.25);
    box(dark, x + width / 2 + 0.03, 0.25, z, 0.05, 2.7, depth * 0.5);
    for (let beamZ = z - depth / 2 + 1; beamZ < z + depth / 2; beamZ += 2.3) box(metal, x + width / 2 + 0.08, 0.6, beamZ, 0.12, height, 0.10);
  }

  function rails(x: number, start = -29, end = 29) {
    box(stone, x, -1.04, (start + end) / 2, 3.6, 0.12, end - start);
    for (let z = start + 0.8; z < end; z += 1.3) box(timber, x, -0.91, z, 2.4, 0.12, 0.18);
    for (const side of [-1, 1]) box(metal, x + side * 0.76, -0.79, (start + end) / 2, 0.09, 0.13, end - start);
  }

  function shunter(x: number, z: number, direction = 1) {
    // Short diesel engines fit the sidings without an overhead contact wire.
    const at = (offset: number) => z + direction * offset;
    box(dark, x, -0.04, z, 2.88, 0.46, 11.4);
    box(metal, x, 1.15, z, 2.25, 2.05, 10.9);
    box(red, x, 1.89, at(-2.3), 2.85, 3.35, 2.8);
    box(roof, x, 3.64, at(-2.3), 3.08, 0.18, 3.1);
    box(dimLight, x, 2.81, at(-0.88), 2.37, 0.95, 0.05);
    box(light, x, 2.23, at(5.36), 0.32, 0.25, 0.22);
    box(dark, x, 0.17, at(-6.1), 0.29, 0.24, 1.1);
    for (const side of [-1, 1]) {
      box(dimLight, x + side * 1.43, 2.81, at(-2.3), 0.06, 0.94, 1.92);
      box(plaster, x + side * 1.45, 0.74, at(-2.3), 0.05, 0.16, 2.8);
      box(dark, x + side * 1.14, 1.51, at(2.5), 0.06, 0.87, 4.1);
      for (let i = 0; i < 6; i++) box(metal, x + side * 1.18, 1.18 + i * 0.13, at(2.5), 0.09, 0.045, 4.1);
      for (const truck of [-3.6, 3.6]) box(dark, x + side * 0.88, -0.48, z + truck, 0.60, 0.65, 2.8);
    }
  }

  function wagon(x: number, z: number, tanker = false) {
    box(dark, x, 0.2, z, 2.8, 0.28, 12);
    for (const wheelZ of [-3.8, -2.6, 2.6, 3.8]) {
      for (const side of [-1, 1]) {
        const wheel = VertexData.CreateCylinder({ diameter: 0.85, height: 0.22, tessellation: 8 });
        append(dark, wheel, Matrix.Compose(Vector3.One(), Quaternion.RotationYawPitchRoll(0, 0, Math.PI / 2), new Vector3(x + side * 0.9, -0.2, z + wheelZ)));
      }
    }
    if (tanker) {
      cylinder(plaster, x, 1.7, z, 2.7, 10.6, Math.PI / 2);
      box(metal, x, 3.14, z, 0.9, 0.1, 8);

      for (const side of [-1, 1]) beam(metal, [x + side * 1.2, 0.25, z], [x + side * 0.45, 3.1, z], 0.08);
    } else {
      box(green, x, 1.9, z, 2.8, 3.1, 11.7);
      box(roof, x, 3.5, z, 2.95, 0.15, 11.9);

      for (let offset = -5.2; offset <= 5.2; offset += 1.3) {
        for (const side of [-1, 1]) box(metal, x + side * 1.43, 1.9, z + offset, 0.07, 3.2, 0.10);
      }
    }
    for (const side of [-1, 1]) box(dark, x, 0.30, z + side * 6.3, 0.3, 0.25, 0.7);
  }

  function waterTower(x: number, z: number) {
    cylinder(brick, x, 3.3, z, 4, 8.8);
    cylinder(metal, x, 8.8, z, 6.6, 3.1);
    cylinder(roof, x, 10.9, z, 7.0, 1.2, 0, 0.15);

    box(dark, x + 2.02, 1.5, z, 0.04, 1.3, 0.65);
    box(light, x + 2.02, 4.5, z, 0.04, 0.8, 0.55);
    for (const side of [-1, 1]) box(metal, x + 2.2, 3.0, z + side * 0.28, 0.07, 8.2, 0.07);
    for (let y = -0.9; y < 7.2; y += 0.4) box(metal, x + 2.2, y, z, 0.07, 0.06, 0.62);
  }

  function greenhouse(x: number, z: number) {
    box(dark, x, 0.05, z, 4.2, 2.3, 9);
    pitchedRoof(x, 1.2, z, 4.2, 9, 0.7);
    for (const offset of [-4, -2, 0, 2, 4]) {
      for (const side of [-1, 1]) box(plaster, x + side * 2.16, 0.05, z + offset, 0.06, 2.4, 0.08);
    }
    for (const y of [-0.7, 0.1, 1.2]) {
      for (const side of [-1, 1]) box(plaster, x + side * 2.16, y, z, 0.06, 0.06, 9.1);
    }
  }

  function make(name: string, build: () => void, river = false) {
    batches = new Map();
    build();
    const meshes: Mesh[] = [];
    for (const [surface, batch] of batches) {
      const mesh = new Mesh(`${name} · ${surface.name}`, scene);
      const data = new VertexData();
      data.positions = batch.positions;
      data.normals = batch.normals;
      data.uvs = batch.uvs;
      data.indices = batch.indices;
      data.applyToMesh(mesh);
      mesh.material = surface;
      mesh.isPickable = false;
      mesh.receiveShadows = false;
      mesh.setEnabled(false);
      meshes.push(mesh);
    }
    templates.set(name, { name, meshes, river });
  }

  make('Дом обходчика', () => {
    yard(-44, 0, 25, 43);
    house(-45, -8, 6.5, 8, 1, timber);
    shed(-51, 14, 5, 7, 2.7);
    fence(-32, -21, -4); fence(-32, 3, 22);
    box(stone, -36, -1.04, 0, 13, 0.08, 2.5);
    box(timber, -34, -0.2, 5, 0.12, 1.8, 0.12);
    box(plaster, -34, 0.58, 5, 0.13, 0.45, 0.55);
    for (const z of [-10, -8, -6]) box(timber, -38, -0.7, z, 2, 0.8, 0.5);
    utilityLine(-31); lamp(-39, 0, 3.5);
  });

  make('Лесопилка на просеке', () => {
    yard(-57, 0, 45, 51); shed(-70, 2, 14, 26, 5.4);
    for (let row = 0; row < 3; row++) {
      for (let log = 0; log < 5 - row; log++) cylinder(timber, -43 - log * 0.9 - row * 0.45, -0.6 + row * 0.7, -14, 0.8, 13, Math.PI / 2);
    }
    for (let stack = 0; stack < 3; stack++) {
      for (let layer = 0; layer < 5; layer++) box(timber, -43, -0.85 + layer * 0.25, 9 + stack * 3.4, 9, 0.17, 2.5);
    }
    fence(-33, -26, -9); fence(-33, 5, 26); lamp(-58, -18, 6); utilityLine(-81);
  });

  make('Лесная пожарная вышка', () => {
    yard(-51, 0, 24, 29); house(-65, 16, 5, 7, 1, timber);
    for (const x of [-54, -48]) {
      for (const z of [-3, 3]) beam(timber, [x, -1.12, z], [-51 + (x + 51) * 0.4, 13, z * 0.4], 0.28);
    }
    for (let level = 0; level < 3; level++) {
      const y = level * 4;
      const half = 2.9 - level * 0.55;
      beam(timber, [-51 - half, y, -half], [-51 + half - 0.5, y + 4, -half + 0.5], 0.14);
      beam(timber, [-51 + half, y, half], [-51 + half - 0.5, y + 4, -half + 0.5], 0.14);
    }
    box(timber, -51, 12.9, 0, 4.7, 0.3, 4.7);
    box(timber, -51, 14.2, 0, 3.7, 2.3, 3.7);
    box(light, -49.12, 14.4, 0, 0.06, 1.2, 2.9);
    pitchedRoof(-51, 15.4, 0, 4.7, 4.7, 1);
    for (const z of [-2.3, 2.3]) box(timber, -51, 13.5, z, 4.7, 0.10, 0.10);
    for (const z of [-0.35, 0.35]) beam(timber, [-47.9, -1.12, z], [-49.4, 12.9, z], 0.09);
    for (let rung = 0; rung < 35; rung++) box(timber, -47.9 - rung * 1.5 / 35, -0.8 + rung * 0.4, 0, 0.08, 0.08, 0.8);
    utilityLine(-77);
  });

  make('Тихая лесная платформа', () => {
    rails(-12.8);
    box(stone, -17, -0.55, 0, 4, 1.1, 50);
    for (const z of [-18, 0, 18]) lamp(-18, z, 4);
    box(plaster, -15.03, 0.02, 0, 0.08, 0.08, 49);
    for (const z of [-8, 8]) box(metal, -18, 1.3, z, 0.12, 2.6, 0.12);
    box(roof, -17, 2.7, 0, 5, 0.16, 18);

    box(timber, -18, 0.55, 0, 0.6, 0.12, 3);
    box(timber, -18.25, 0.9, 0, 0.10, 0.7, 3);
    house(-38, 16, 6, 7, 1, timber); yard(-29, 16, 16, 3);
  });

  make('Дачи и теплицы', () => {
    yard(-53, 0, 42, 53);
    for (const z of [-16, 16]) {
      house(-61, z, 6, 7, 1, z < 0 ? timber : plaster);
      greenhouse(-43, z);
    }
    fence(-31, -27, -3); fence(-31, 3, 27); utilityLine(-34);
    box(stone, -44, -1.04, 0, 29, 0.06, 2.4);
  });

  make('Молочная ферма', () => {
    yard(-66, 0, 65, 52); shed(-70, 0, 15, 36, 5.4);
    for (const z of [-12, -6, 0, 6, 12]) box(dark, -62.46, 2.1, z, 0.05, 1.2, 2.1);
    for (const z of [-8, 0, 8]) { cylinder(metal, -48, 1.2, z, 3.5, 4.6); cylinder(roof, -48, 3.65, z, 3.8, 0.5, 0, 0.1); }
    house(-92, -17, 6, 8, 1); fence(-35, -26, -7); fence(-35, 7, 26);
    lamp(-55, 17, 5); utilityLine(-36);
  });

  make('Зерновой элеватор', () => {
    yard(-69, 0, 62, 50);
    for (const x of [-62, -72, -82]) {
      for (const z of [-10, 1, 12]) { cylinder(stone, x, 6, z, 8, 14.2); cylinder(roof, x, 13.8, z, 8.3, 1.5, 0, 0.3); }
    }
    box(stone, -95, 9, 0, 8, 20.2, 13);

    box(metal, -76, 14.5, 0, 38, 1.3, 2.1);
    beam(metal, [-48, 0, 18], [-60, 14.3, 0], 0.65);
    shed(-46, -17, 10, 13, 4.7); lamp(-40, 4, 6);
    box(red, -95, 19.2, 0, 0.25, 0.25, 0.25);
  });

  make('Стога у просёлка', () => {
    yard(-33, 0, 3.2, 62);
    for (const [x, z] of [[-50, -19], [-63, 4], [-48, 20], [-85, -11], [-91, 20]]) {
      cylinder(straw, x, -0.1, z, 2.2, 2.4, Math.PI / 2);

      for (const offset of [-0.75, 0.75]) cylinder(timber, x, -0.1, z + offset, 2.23, 0.05, Math.PI / 2);
    }
    shed(-112, 13, 11, 16, 4.4);
    fence(-38, -26, -13); fence(-38, 13, 26);
    utilityLine(-31);
  });

  make('Сортировочный парк', () => {
    yard(-62, 0, 65, 64);
    for (const [x, shift] of [[-38, -5], [-46, 5], [-57, -2]]) {
      rails(x);
      const direction = shift > 0 ? -1 : 1;
      const center = shift * 0.4;
      wagon(x, center - direction * 13, x === -57);
      wagon(x, center, x === -57);
      shunter(x, center + direction * 12.8, direction);
    }
    house(-79, 13, 8, 9, 2, brick); lamp(-72, -18, 8);
    box(metal, -35, 1.2, 25, 0.12, 4.6, 0.12);
    box(dark, -35, 3.3, 25, 0.4, 0.7, 0.2); box(red, -34.78, 3.4, 25, 0.05, 0.16, 0.16);
  });

  make('Локомотивное депо', () => {
    yard(-63, 0, 62, 61);
    box(brick, -66, 3.0, 9, 33, 8.2, 32); pitchedRoof(-66, 7.1, 9, 33, 32, 2.5);
    for (const x of [-56, -66, -76]) {
      rails(x, -29, -7);
      box(metal, x, 2.3, -7.06, 6.2, 6.3, 0.1);
      box(dark, x, 3.6, -7.13, 5.5, 2.0, 0.05);
      for (const offset of [-2.5, 0, 2.5]) box(stone, x + offset, 3.6, -7.17, 0.08, 2, 0.04);
      for (const side of [-1, 1]) box(brick, x + side * 3.3, 2.3, -7.12, 0.45, 6.4, 0.35);
      box(stone, x, 5.6, -7.20, 6.9, 0.24, 0.36);
      box(dark, x, 6.35, -7.09, 4.2, 0.82, 0.05);
      for (const offset of [-1.4, 0, 1.4]) box(stone, x + offset, 6.35, -7.13, 0.08, 0.86, 0.05);
    }
    shunter(-56, -20, -1); waterTower(-91, 14); lamp(-39, -15, 7);
    for (const z of [-2, 7, 16]) box(light, -49.45, 4.2, z, 0.06, 1.4, 4.3);
  });

  make('Промышленная окраина', () => {
    yard(-72, 0, 77, 57); shed(-74, 0, 25, 37, 7.0);
    for (const x of [-47, -55]) { cylinder(metal, x, 2.7, -15, 6, 7.6); cylinder(roof, x, 6.6, -15, 6.1, 0.25); }
    for (const x of [-90, -101]) { cylinder(brick, x, 14, 15, 3.8, 30.2, 0, 2.4); cylinder(stone, x, 24, 15, 2.9, 1.1); box(red, x, 29.2, 15, 0.25, 0.25, 0.25); }
    beam(metal, [-47, 4, -15], [-47, 4, 19], 0.5); beam(metal, [-47, 4, 19], [-72, 4, 19], 0.5);
    for (const z of [-12, 1, 14]) box(light, -61.46, 3.8, z, 0.06, 1.1, 2.2);
    fence(-34, -28, -5); fence(-34, 5, 28); lamp(-40, 9, 6);
  });

  make('Спящий жилой квартал', () => {
    yard(-48, 0, 4.5, 61);
    for (const [x, z, floors] of [[-65, -16, 5], [-69, 17, 7], [-104, 1, 9]]) {
      const height = floors * 2.8;
      box(plaster, x, -1.12 + height / 2, z, 13, height, 23);
      box(roof, x, height - 1.0, z, 13.4, 0.25, 23.4);

      for (let floor = 0; floor < floors; floor++) {
        for (let window = 0; window < 6; window++) {
          const pane = (floor * 7 + window * 3 + floors) % 17 === 0 ? light : dark;
          box(stone, x + 6.55, 0.7 + floor * 2.8, z - 8.7 + window * 3.5, 0.10, 1.7, 1.6);
          box(pane, x + 6.61, 0.7 + floor * 2.8, z - 8.7 + window * 3.5, 0.04, 1.4, 1.3);
        }
      }
      box(dark, x + 6.55, 0, z, 0.12, 2.1, 1.7);
      box(light, x + 6.65, 1.4, z, 0.08, 0.13, 0.5);
    }
    for (const z of [-21, 0, 21]) lamp(-44, z, 4.5);
    box(timber, -54, -0.4, 4, 0.7, 0.15, 2.6);
    for (const z of [-6, 12]) { box(metal, -37, -0.1, z, 1.8, 1.2, 4); box(dark, -37, 0.5, z, 1.55, 0.5, 2.2); }
  });

  make('Речная пристань', () => {
    house(-24, -15, 7, 8, 1, timber);
    box(timber, -39, -0.46, 4, 20, 0.25, 3.5);
    box(timber, -49, -0.46, 7, 3, 0.25, 14);

    for (const x of [-32, -39, -47, -50]) {
      for (const z of [2.5, 5.5]) cylinder(timber, x, -2.05, z, 0.28, 3.6);
    }
    for (const z of [-8, 18]) lamp(-27, z, 3.5);
    for (const z of [4, 10]) {
      box(timber, -54, -2.05, z, 2.1, 0.3, 5);

      for (const side of [-1, 1]) box(timber, -54 + side, -1.78, z, 0.12, 0.5, 5);
      box(timber, -54, -1.8, z, 2, 0.12, 0.4);
      beam(timber, [-54, -1.66, z - 2.4], [-49, -0.4, z - 1.4], 0.04);
    }
    yard(-23, 4, 7, 28);
  }, true);

  make('Лодочные сараи', () => {
    for (const z of [-18, -6, 6, 18]) {
      shed(-24, z, 9, 8, 3.2);
      box(metal, -28.56, 0.3, z, 0.08, 2.6, 5.5);
      for (const offset of [-1.3, 1.3]) beam(timber, [-28.5, -0.95, z + offset], [-36, -1.25, z + offset], 0.16);
    }
    utilityLine(-17); lamp(-18, 0, 4);
    box(light, -19.45, 1.2, 18, 0.06, 0.5, 0.9);
  }, true);

  // Cross at an angle so the spans, water and opposite bank remain visible
  // together from the carriage. Distances along the footbridge are in metres.
  const bridgeAngle = -Math.atan(0.74);
  const bridgeLength = 175 / Math.cos(bridgeAngle);
  function bridgePoint(d: number, y: number, side = 0) {
    return [-35 - d * Math.cos(bridgeAngle) + side * Math.sin(bridgeAngle), y,
      28 + d * Math.sin(bridgeAngle) + side * Math.cos(bridgeAngle)];
  }
  make('Речной железный мост', () => {
    const span = bridgeLength / 6;
    const deck = 2.15;
    function block(surface: PBRMaterial, d: number, y: number, side: number, w: number, h: number, depth: number) {
      const [x, , z] = bridgePoint(d, y, side);
      box(surface, x, y, z, w, h, depth, 0, bridgeAngle);
    }
    block(timber, bridgeLength / 2, deck, 0, bridgeLength, 0.20, 3.2);
    for (let i = 0; i <= 6; i++) {
      const d = i * span;
      block(masonry, d, -0.92, 0, 1.85, 5.4, 3.5);
      block(archStone, d, 1.80, 0, 2.2, 0.44, 4.1);
      block(wetStone, d, -1.95, 0, 2.5, 0.8, 4.3);
      for (const side of [-1.55, 1.55]) {
        block(metal, d, deck + 1.8, side, 0.13, 3.6, 0.13);
        block(light, d, deck + 3.6, side, 0.46, 0.52, 0.46);
        block(metal, d, deck + 3.91, side, 0.64, 0.12, 0.64);
        if (i && i < 6) block(red, d, 1.3, side * 1.15, 0.30, 0.18, 0.12);
        if (i === 6) continue;
        block(metal, d + span / 2, deck - 0.15, side, span, 0.32, 0.16);
        block(metal, d + span / 2, deck + 1.2, side, span, 0.10, 0.10);
        const arch = (t: number) => bridgePoint(d + t * span, deck + 0.15 + 5.4 * Math.sin(t * Math.PI), side);
        for (let j = 0; j < 14; j++) {
          const t = j / 14;
          beam(metal, arch(t), arch((j + 1) / 14), 0.23);
          beam(metal, bridgePoint(d + t * span, deck, side), arch(t), 0.085);
        }
      }
    }
    for (const sign of [-1, 1]) {
      const landing = sign < 0 ? 0 : bridgeLength;
      const top = deck + 0.1;
      for (let stair = 0; stair < 20; stair++) {
        block(timber, landing + sign * (stair + 0.5) * 0.39, top - 0.17 * (stair + 1), 0, 0.40, 0.10, 3.1);
      }
      for (const side of [-1.48, 1.48]) {
        for (const y of [top - 0.25, top + 1.1]) {
          beam(metal, bridgePoint(landing, y, side), bridgePoint(landing + sign * 7.8, y - 3.4, side), y < top ? 0.21 : 0.08);
        }
        for (let j = 1; j <= 5; j++) block(metal, landing + sign * j * 1.56, top + 0.43 - j * 0.68, side, 0.07, 1.37, 0.07);
      }
    }
    house(-221, -18, 7, 9, 1, brick);
  }, true);

  make('Насосная у воды', () => {
    house(-24, -8, 8, 13, 1, brick);
    waterTower(-219, 12);
    for (const z of [-10, -6]) {
      beam(metal, [-29, 0.2, z], [-36, 0.2, z], 0.5);
      beam(metal, [-36, 0.2, z], [-36, -1.8, z], 0.5);
    }
    box(stone, -25, -0.77, 14, 10, 0.7, 11);
    box(metal, -25, 0.8, 14, 5, 2.5, 6);

    for (const z of [11.5, 13, 14.5, 16]) box(dark, -22.46, 0.9, z, 0.06, 1.1, 0.65);
    fence(-18, -25, -2); fence(-18, 3, 25); lamp(-19, 0, 4.5);
  }, true);

  make('Степная высоковольтная линия', () => {
    const towerPositions = [-64, -131, -210];
    for (const x of towerPositions) {
      for (const side of [-1, 1]) {
        beam(metal, [x + side * 5, -1.12, -3], [x + side * 1.3, 22, 0], 0.25);
        beam(metal, [x + side * 5, -1.12, 3], [x + side * 1.3, 22, 0], 0.25);
      }
      for (let level = 0; level < 4; level++) {
        const half = 4.3 - level * 0.8;
        const y = level * 5;
        beam(metal, [x - half, y, -half * 0.5], [x + half - 0.6, y + 5, -half * 0.35], 0.13);
        beam(metal, [x + half, y, half * 0.5], [x - half + 0.6, y + 5, half * 0.35], 0.13);
      }
      for (const y of [15, 20]) box(metal, x, y, 0, 0.24, 0.22, 14);
      for (const offset of [-6, 6]) {
        for (const y of [15, 20]) cylinder(stone, x, y - 0.5, offset, 0.22, 1);
      }
    }
    for (let span = 0; span < towerPositions.length - 1; span++) {
      const start = towerPositions[span];
      const end = towerPositions[span + 1];
      for (const z of [-6, 6]) {
        for (const y of [14, 19]) {
          beam(dark, [start, y, z], [(start + end) / 2, y - 2.5, z], 0.035);
          beam(dark, [(start + end) / 2, y - 2.5, z], [end, y, z], 0.035);
        }
      }
    }
    yard(-36, 0, 3, 62); shed(-46, 18, 4, 5, 2.8);
    for (const z of [-6, 6]) {
      box(metal, -45, 0.3, z, 3, 2.8, 3);
      cylinder(stone, -45, 2.4, z, 0.35, 1.4);
      beam(dark, [-64, 14, z], [-45, 3.1, z], 0.04);
    }
    fence(-39, -11, 10);
  });

  make('Старая ветряная мельница', () => {
    cylinder(stone, -66, 3.7, 0, 6, 9.6, 0, 4.4);
    cylinder(roof, -66, 9.2, 0, 6, 2.1, 0, 0.2);

    box(dark, -62.96, 0, 0, 0.08, 2.1, 1.2);
    box(light, -63.4, 5.4, 0, 0.06, 0.8, 0.7);
    for (const angle of [0.25, Math.PI / 2 + 0.25, Math.PI + 0.25, Math.PI * 1.5 + 0.25]) {
      const endY = 6.3 + Math.cos(angle) * 7;
      const endZ = Math.sin(angle) * 7;
      beam(timber, [-62.7, 6.3, 0], [-62.7, endY, endZ], 0.2);
      for (let rung = 2; rung < 8; rung++) {
        const y = 6.3 + Math.cos(angle) * rung;
        const z = Math.sin(angle) * rung;
        beam(timber, [-62.7, y - Math.sin(angle) * 0.6, z + Math.cos(angle) * 0.6], [-62.7, y + Math.sin(angle) * 0.6, z - Math.cos(angle) * 0.6], 0.09);
      }
    }
    house(-87, 16, 7, 9, 1, timber); yard(-66, 0, 18, 24); yard(-50, 15, 36, 3);
  });

  make('Одинокий полустанок', () => {
    rails(-12.8);
    box(stone, -18, -0.55, 0, 6, 1.1, 54);
    house(-30, 0, 9, 14, 1, brick);
    box(roof, -23, 2.9, 0, 8, 0.18, 15);

    for (const z of [-7, 7]) box(metal, -20.5, 1.15, z, 0.10, 3.1, 0.10);
    for (const z of [-21, 21]) lamp(-19, z, 4.5);
    box(timber, -21, 0.25, 3, 0.65, 0.14, 3.0);
    waterTower(-47, -15); utilityLine(-43);
    box(plaster, -14.96, 0.03, 0, 0.07, 0.08, 53);
  });

  make('Посёлок на склоне', () => {
    for (const [x, z, elevation] of [[-42, -16, 1.5], [-63, 12, 5], [-87, -14, 8]]) {
      box(stone, x, -1.12 + elevation / 2, z, 20, elevation, 23);
      house(x, z, 8, 10, 2, plaster, -1.12 + elevation);
      box(earth, x + 6.3, -1.05 + elevation, z, 4, 0.08, 23);

      for (let step = 0; step < 6; step++) box(stone, x + 10.5, -1.06 + elevation - step * elevation / 6, z - 11 + step * 1.5, 2, 0.18, 1.6);
    }
    utilityLine(-31); fence(-31, -27, -6); fence(-31, 6, 27);
  });

  make('Дорога на подпорной стене', () => {
    box(stone, -57, 0.7, 0, 18, 3.64, 32);
    box(earth, -57, 2.53, 0, 18, 0.05, 32);
    for (const side of [-1, 1]) {
      box(earth, -57, 0.73, side * 24, 18, 0.22, 16.4, side * 0.222);
      for (let step = 0; step < 8; step++) box(stone, -57, -1.12 + (3.64 - step * 0.455) / 2, side * (16 + step * 2), 18, 3.64 - step * 0.455, 2);
    }
    for (const x of [-47, -65]) {
      box(metal, x, 3.35, 0, 0.12, 0.18, 32);
      for (let z = -15; z < 16; z += 4) box(metal, x, 3.0, z, 0.09, 1.0, 0.09);
      for (const side of [-1, 1]) beam(metal, [x, 3.35, side * 16], [x, -0.25, side * 32], 0.12);
    }
    for (let z = -12; z < 16; z += 8) box(plaster, -57, 2.57, z, 0.10, 0.01, 3.2);
    for (const z of [-12, 12]) { box(metal, -65, 5, z, 0.10, 5, 0.10); box(light, -65, 7.5, z, 0.45, 0.10, 0.30); }
    box(stone, -47.94, 0.4, 12, 0.15, 1.0, 0.8); box(dark, -47.84, 0.4, 12, 0.04, 0.65, 0.5);
    for (const z of [-12, 3, 12]) box(stone, -47.94, -0.6, z, 0.14, 0.6, 0.5);
  });

  make('Каменный виадук', () => {
    function stoneFace(points: number[][], surface = masonry) {
      const data = new VertexData();
      data.positions = points.flat();
      data.indices = [0, 1, 2, 0, 2, 3];
      data.normals = [];
      VertexData.ComputeNormals(data.positions, data.indices, data.normals);
      projectedUvs(data, 0.5);
      append(surface, data, Matrix.Identity());
    }
    const bridgeX = -88;
    const deckHeight = 12;
    const springHeight = 2.6;
    const radius = 8.6;
    for (const centerZ of [-30, -10, 10, 30]) {
      for (let segment = 0; segment < 24; segment++) {
        const startAngle = segment * Math.PI / 24;
        const endAngle = (segment + 1) * Math.PI / 24;
        const startZ = centerZ + Math.cos(startAngle) * radius;
        const endZ = centerZ + Math.cos(endAngle) * radius;
        const startY = springHeight + Math.sin(startAngle) * radius;
        const endY = springHeight + Math.sin(endAngle) * radius;
        const nearX = bridgeX + 3.5, farX = bridgeX - 3.5;
        stoneFace([[nearX, startY, startZ], [nearX, deckHeight, startZ], [nearX, deckHeight, endZ], [nearX, endY, endZ]]);
        stoneFace([[farX, startY, startZ], [farX, endY, endZ], [farX, deckHeight, endZ], [farX, deckHeight, startZ]]);
        stoneFace([[nearX, startY, startZ], [nearX, endY, endZ], [farX, endY, endZ], [farX, startY, startZ]]);
        stoneFace([[nearX, deckHeight, startZ], [farX, deckHeight, startZ], [farX, deckHeight, endZ], [nearX, deckHeight, endZ]]);
        for (const faceX of [nearX + 0.07, farX - 0.07]) {
          const innerStart = startAngle + 0.003;
          const innerEnd = endAngle - 0.003;
          const ring = [
            [faceX, springHeight + Math.sin(innerStart) * radius, centerZ + Math.cos(innerStart) * radius],
            [faceX, springHeight + Math.sin(innerEnd) * radius, centerZ + Math.cos(innerEnd) * radius],
            [faceX, springHeight + Math.sin(innerEnd) * (radius + 0.7), centerZ + Math.cos(innerEnd) * (radius + 0.7)],
            [faceX, springHeight + Math.sin(innerStart) * (radius + 0.7), centerZ + Math.cos(innerStart) * (radius + 0.7)]
          ];
          stoneFace(faceX > bridgeX ? ring.reverse() : ring, archStone);
        }
      }
    }
    for (const z of [-40, -20, 0, 20, 40]) {
      box(masonry, bridgeX, -0.72, z, 8.0, 0.8, 4.1);
      box(masonry, bridgeX, 0.75, z, 7.4, 2.4, 3.2);
      box(masonry, bridgeX, 6.85, z, 7.0, 10.2, 2.8);
      for (const side of [-1, 1]) box(masonry, bridgeX + side * 3.6, 2.5, z, 0.35, 0.22, 3.6);
    }
    box(masonry, bridgeX, 12.05, 0, 8, 0.5, 94);
    box(earth, bridgeX, 12.37, 0, 6.8, 0.14, 140);
    for (const side of [-1, 1]) {
      box(masonry, bridgeX + side * 3.72, 12.9, 0, 0.45, 1.05, 94);
      box(stone, bridgeX + side * 3.72, 13.46, 0, 0.64, 0.16, 94);
      for (const end of [-1, 1]) {
        for (let section = 0; section < 5; section++) {
          const z = end * (48 + section * 4);
          const x = bridgeX + side * (4 + section * 0.7);
          const bottom = Math.min(heightAt(x, 1090 * 65 + z), 11.8);
          box(masonry, x, (bottom + 12.3) / 2, z, 0.6, 12.3 - bottom, 4.1, 0, side * end * 0.17);
          box(masonry, x, 12.8, z, 0.55, 1.0, 4.1, 0, side * end * 0.17);
        }
      }
      box(metal, bridgeX + side * 0.76, 12.65, 0, 0.075, 0.15, 140);
    }
    for (let z = -69; z < 70; z += 0.8) box(timber, bridgeX, 12.5, z, 2.7, 0.12, 0.22);
    for (const z of [-42, -14, 14, 42]) {
      box(metal, bridgeX - 3.0, 15.2, z, 0.13, 5.4, 0.13);
      box(metal, bridgeX - 1.45, 17.6, z, 3.2, 0.09, 0.10);
      beam(metal, [bridgeX - 3, 17.2, z], [bridgeX - 0.3, 17.65, z], 0.06);
    }
    box(dark, bridgeX, 17.7, 0, 0.025, 0.025, 142);
    box(metal, bridgeX - 5.5, 13.15, 68, 0.75, 1.5, 0.45);
    box(roof, bridgeX - 5.5, 13.96, 68, 0.84, 0.12, 0.55);
  });

  make('Горная противообвальная галерея', () => {
    box(stone, -55, -1.3, 0, 13, 0.5, 58);
    box(stone, -61, 1.2, 0, 0.6, 5.5, 58);
    box(stone, -55, 3.8, 0, 14, 0.65, 59);

    for (let z = -27; z < 28; z += 6) box(stone, -48.7, 1.2, z, 0.55, 5.5, 0.55);
    for (const z of [-21, -3, 15]) box(light, -60.6, 2.7, z, 0.08, 0.15, 0.7);
    box(earth, -55, -1.02, 0, 10, 0.04, 58);
    for (let z = -27; z < 28; z += 8) box(plaster, -55, -0.99, z, 0.12, 0.01, 3);
    for (const z of [-27, 27]) box(metal, -48.3, -0.25, z, 0.15, 0.2, 3);
  });

  make('Горная метеостанция', () => {
    box(stone, -80, 2.1, 0, 24, 6.44, 29); house(-82, 0, 9, 13, 1, plaster, 5.32);

    box(metal, -72, 13, -8, 0.16, 16, 0.16);
    for (const z of [-10, 9]) beam(metal, [-72, 20, -8], [-87, 5.5, z], 0.035);
    box(red, -72, 21.2, -8, 0.25, 0.25, 0.25);
    box(plaster, -73, 6.5, 8, 1.8, 1.5, 1.5);
    for (let y = 6; y < 7.2; y += 0.2) box(roof, -72.07, y, 8, 0.04, 0.05, 1.35);
    for (let step = 0; step < 12; step++) box(stone, -65, 5.5 - step * 0.55, -12 + step * 2, 3, 0.18, 2.1);
    yard(-48, 0, 3, 62);
  });

  make('Товарный двор станции', () => {
    yard(-62, 0, 65, 59); rails(-40); wagon(-40, 11); shunter(-40, -1.8, -1);
    box(stone, -57, -0.4, 0, 15, 1.4, 46); shed(-62, 0, 14, 38, 5.5);
    box(roof, -51, 3.9, 0, 8, 0.2, 42);

    for (const z of [-19, -6, 6, 19]) box(metal, -48, 1.7, z, 0.13, 4.5, 0.13);
    for (const [x, z] of [[-52, -15], [-50, -8], [-52, 5]]) {
      box(timber, x, 0.9, z, 2, 1.6, 2.4);
      for (const side of [-1, 1]) box(metal, x + side * 0.7, 0.9, z - 1.23, 0.09, 1.65, 0.03);
    }
    house(-85, -15, 7, 8, 1, brick); lamp(-35, -16, 5.5);
  });

  make('Маяк на водохранилище', () => {
    // Breakwater and lantern sit well beyond the reeds on the near bank.
    box(masonry, -61, -2.1, 0, 61, 1.7, 5);
    cylinder(masonry, -90, -1.8, 0, 14, 3, 0, 12);
    for (let band = 0; band < 5; band++) {
      cylinder(band % 2 ? brick : plaster, -90, 1.2 + band * 3, 0, 6 - band * 0.5, 3, 0, 5.5 - band * 0.5);
    }
    cylinder(metal, -90, 14.9, 0, 5.6, 0.4);
    cylinder(light, -90, 16, 0, 2.9, 1.8);
    cylinder(roof, -90, 17.7, 0, 4.4, 1.6, 0, 0.18);
    for (let post = 0; post < 12; post++) {
      const angle = post * Math.PI / 6;
      cylinder(dark, -90 + 1.5 * Math.cos(angle), 16, 1.5 * Math.sin(angle), 0.12, 2);
      cylinder(metal, -90 + 2.6 * Math.cos(angle), 15.5, 2.6 * Math.sin(angle), 0.07, 0.9);
    }
    for (let i = 0; i < 24; i++) {
      box(i % 3 ? dimLight : light, -86 + i * 1.4, -2.17, Math.sin(i * 5) * 0.6, 0.08, 0.01, 0.3 + 1.6 * Math.abs(Math.cos(i)));
    }
    house(-26, 11, 8, 10, 1, plaster);
    lamp(-32, 4);
  }, true);

  make('Канатная дорога', () => {
    const cable = (t: number) => [-30 - t * 94, 10 + t * 30 - 6 * Math.sin(Math.PI * t), -26 + 52 * t];
    for (const t of [0, 1]) {
      const [x, y, z] = cable(t);
      for (const side of [-1, 1]) beam(metal, [x + side * 3, -2, z], [x, y, z], 0.5);
      box(metal, x, y, z, 1, 0.5, 5);
      box(red, x, y + 0.35, z, 0.35, 0.23, 0.35);
    }
    for (let span = 0; span < 32; span++) beam(dark, cable(span / 32), cable((span + 1) / 32), 0.09);
    for (const t of [0.125, 0.4375, 0.75]) {
      const [x, y, z] = cable(t);
      box(metal, x, y - 1, z, 0.12, 2, 0.12);
      box(roof, x, y - 2, z, 2.5, 0.25, 3.2);
      box(coolLight, x, y - 2.7, z, 2.25, 1.15, 3);
      box(brick, x, y - 3.7, z, 2.35, 0.9, 3.1);
      for (const dz of [-1.45, 0, 1.45]) box(dark, x, y - 2.7, z + dz, 2.31, 1.2, 0.10);
    }
    shed(-31, -24, 10, 12, 5);
    lamp(-23, -19);
  });

  make('Горная обсерватория', () => {
    cylinder(masonry, -76, 2, 0, 46, 6.5, 0, 29);
    cylinder(plaster, -76, 9, 0, 16, 7.6);
    cylinder(metal, -76, 12.9, 0, 18, 0.5);
    for (let ring = 0; ring < 16; ring++) {
      const diameter = (i: number) => 16 * Math.sqrt(1 - (i / 16) ** 2);
      cylinder(plaster, -76, 13.4 + ring / 2, 0, diameter(ring), 0.5, 0, diameter(ring + 1));
    }
    beam(dark, [-71, 17, 0], [-63, 24, 0], 1.8);
    for (let angle = 0; angle < Math.PI * 2; angle += Math.PI / 12) {
      box(dimLight, -76 + 8 * Math.cos(angle), 10.9, 8 * Math.sin(angle), 0.45, 0.8, 0.45);
    }
    house(-44, -17, 8, 13, 2, brick);
    for (let step = 0; step < 36; step++) {
      box(stone, -38 - step * 0.43, -1.13 + step * 0.18, 0, 0.46, 0.22, 2);
      if (step % 6 === 0) box(light, -38 - step * 0.43, -0.96 + step * 0.18, 1, 0.12, 0.14, 0.12);
    }
  });

  const pool = new TransformNode('Непрерывный придорожный пейзаж', scene);
  pool.parent = sceneryChunks[0].parent;
  const distant = createDistantLandscape(scene, sceneryChunks[0].parent as TransformNode, heightAt);
  const unitBox = VertexData.CreateBox({ size: 1 });
  projectedUvs(unitBox, 6);
  const unitStem = VertexData.CreateCylinder({ height: 1, diameterBottom: 1, diameterTop: 0.45, tessellation: 7 });
  unitStem.uvs = Array.from(unitStem.uvs!, (value, index) => value * (index % 2 ? 4 : 1));
  const unitBale = VertexData.CreateCylinder({ height: 1, diameter: 1, tessellation: 12 });
  const unitRock = VertexData.CreateIcoSphere({ radius: 0.5, subdivisions: 1, flat: true });
  const unitGable = new VertexData();
  unitGable.positions = [-0.5, -0.5, -0.5, -0.5, -0.5, 0.5, -0.5, 0.5, 0, 0.5, -0.5, -0.5, 0.5, -0.5, 0.5, 0.5, 0.5, 0];
  unitGable.indices = [0, 2, 1, 3, 4, 5, 0, 1, 4, 0, 4, 3, 0, 3, 5, 0, 5, 2, 2, 5, 4, 2, 4, 1];
  unitGable.normals = [];
  VertexData.ComputeNormals(unitGable.positions, unitGable.indices, unitGable.normals);
  projectedUvs(unitGable, 5);
  const sources: [string, PBRMaterial, VertexData][] = [
    ['red', red, unitBox], ['stone', stone, unitBox], ['plaster', plaster, unitBox], ['brick', brick, unitBox], ['wood', timber, unitBox], ['roof', roof, unitBox],
    ['dark', dark, unitBox], ['light', light, unitBox], ['cool-light', coolLight, unitBox], ['dim-light', dimLight, unitBox], ['earth', earth, unitBox],
    ['bark', bark, unitStem], ['birch-bark', birchBark, unitStem],
    ['hedge', green, unitRock], ['soil', earth, unitRock], ['rock', stone, unitRock], ['wet-rock', wetStone, unitRock], ['gable', timber, unitGable], ['straw', straw, unitBale]
  ];
  const atlasBounds = [
    [33, 29, 479, 496], [70, 118, 462, 399], [94, 113, 421, 397],
    [100, 20, 412, 491], [87, 25, 440, 486], [105, 51, 460, 461],
    [125, 65, 410, 434], [64, 103, 393, 450], [47, 139, 481, 393],
    [21, 146, 491, 368], [117, 95, 441, 421], [148, 21, 385, 491]
  ];
  for (let tile = 0; tile < atlasBounds.length; tile++) {
    const card = new VertexData();
    card.positions = [-0.5, -0.5, -0.12, 0, -0.5, 0.10, 0.5, -0.5, -0.12, -0.5, 0.5, -0.12, 0, 0.5, 0.10, 0.5, 0.5, -0.12];
    card.indices = [0, 3, 1, 1, 3, 4, 1, 4, 2, 2, 4, 5];
    card.normals = [];
    VertexData.ComputeNormals(card.positions, card.indices, card.normals);
    const [leftPixel, bottomPixel, rightPixel, topPixel] = atlasBounds[tile];
    const left = ((tile % 4) * 512 + leftPixel) / 2048;
    const right = ((tile % 4) * 512 + rightPixel) / 2048;
    const bottom = (Math.floor(tile / 4) * 512 + bottomPixel) / 1536;
    const top = (Math.floor(tile / 4) * 512 + topPixel) / 1536;
    card.uvs = [left, bottom, (left + right) / 2, bottom, right, bottom, left, top, (left + right) / 2, top, right, top];
    sources.push([`foliage-${tile}`, foliage, card]);
  }
  const parts = new Map<string, Mesh>();
  for (const [key, surface, geometry] of sources) {
    const mesh = new Mesh(`Пейзаж · общие экземпляры ${key}`, scene);
    geometry.applyToMesh(mesh);
    mesh.material = surface;
    mesh.parent = pool;
    mesh.isPickable = false;
    mesh.receiveShadows = false;
    mesh.setEnabled(false);
    parts.set(key, mesh);
  }
  const active = sceneryChunks.map(chunk => {
    const root = new TransformNode('Пейзаж за окном', scene);
    root.parent = chunk;
    return { root, segmentId: NaN, biome: '', clearing: false, pieces: new Map<string, number[]>() };
  });
  let dirty = false;

  const settlements = ([
    { first: 0, last: 8, side: -1, depth: 45, bend: 9 },
    { first: 17, last: 29, side: 1, depth: 51, bend: -8 },
    { first: 39, last: 55, side: -1, depth: 48, bend: 12 },
    { first: 65, last: 79, side: 1, depth: 56, bend: -10 },
    { first: 101, last: 113, side: -1, depth: 45, bend: 8 },
    { first: 132, last: 145, side: 1, depth: 53, bend: 10 },
    { first: 164, last: 174, side: -1, depth: 58, bend: -9 },
    { first: 212, last: 227, side: 1, depth: 63, bend: 7 },
    { first: 467, last: 481, side: 1, depth: 57, bend: 11 },
    { first: 496, last: 525, side: 1, depth: 49, bend: 16 },
    { first: 544, last: 561, side: 1, depth: 61, bend: -12 },
    { first: 721, last: 740, side: 1, depth: 70, bend: 14 },
    { first: 865, last: 883, side: 1, depth: 73, bend: 13 },
    { first: 994, last: 1008, side: -1, depth: 75, bend: -8 },
    { first: 1065, last: 1083, side: 1, depth: 79, bend: 12 },
    { first: 1135, last: 1154, side: -1, depth: 66, bend: 9 },
    { first: 1260, last: 1286, side: 1, depth: 84, bend: -12 },
    { first: 1405, last: 1433, side: -1, depth: 59, bend: 18 },
    { first: 1443, last: 1452, side: 1, depth: 61, bend: -8 }
  ]).map(place => ({ ...place, first: Math.round(place.first * routeSceneryScale), last: Math.round(place.last * routeSceneryScale) }));

  function ordinaryLandscape(segmentId: number, biome: string, hero: boolean) {
    const atStation = [-32.5, 32.5].some(z => stationYard(segmentId * 65 + z) > 0);
    const character = trainLandscapeCharacter(segmentId, biome);
    let seed = (Math.imul(segmentId, 747796405) + 2891336453) >>> 0;
    function random() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    const pieces = new Map<string, number[]>();
    let signature = 2166136261;
    // Cull whole trees by trunk position so crowns never float at the yard edge.
    let trunkX: number | undefined;
    function place(key: string, x: number, y: number, z: number, width: number, height: number, depth: number, pitch = 0, yaw = 0, roll = 0) {
      const centerX = trunkX ?? x;
      if (atStation && centerX < 0 && centerX > -35) return;
      const values = pieces.get(key) ?? [];
      const matrix = Matrix.Compose(new Vector3(width, height, depth), Quaternion.RotationYawPitchRoll(yaw, pitch, roll), new Vector3(x, y, z + segmentId * 65));
      matrix.copyToArray(values, values.length);
      pieces.set(key, values);
      for (const character of `${key}:${x.toFixed(2)}:${y.toFixed(2)}:${z.toFixed(2)}:${width.toFixed(2)}:${height.toFixed(2)}:${depth.toFixed(2)}:${pitch.toFixed(2)}:${yaw.toFixed(2)}`) signature = Math.imul(signature ^ character.charCodeAt(0), 16777619) >>> 0;
    }
    function landX(side: number, distance: number) { return side < 0 ? -distance : 23 + distance; }
    function groundAt(x: number, z: number) { return heightAt(x, segmentId * 65 + z); }
    function stem(key: string, start: number[], end: number[], width: number) {
      const dx = end[0] - start[0], dy = end[1] - start[1], dz = end[2] - start[2];
      place(key, (start[0] + end[0]) / 2, (start[1] + end[1]) / 2, (start[2] + end[2]) / 2,
        width, Math.hypot(dx, dy, dz), width, Math.atan2(Math.hypot(dx, dz), dy), Math.atan2(dx, dz));
    }
    function foliageCluster(tile: number, x: number, y: number, z: number, width: number, height: number, yaw: number) {
      place(`foliage-${tile}`, x, y, z, width, height, width * 0.65, 0.06, yaw, (random() - 0.5) * 0.12);
      place(`foliage-${tile}`, x, y - height * 0.02, z, width * 0.88, height * 0.94, width * 0.55, -0.12, yaw + 1.45);
    }
    function pine(x: number, z: number, height: number) {
      trunkX = x;
      const base = groundAt(x, z);
      const slender = random() < 0.24;
      const yaw = Math.PI / 2 + (random() - 0.5) * 0.5;
      const tile = 3 + Math.floor(random() * 3);
      stem('bark', [x, base, z], [x + height * 0.025, base + height * 0.88, z], 0.16 + height * 0.027);
      if (slender) {
        for (const side of [-1, 1]) {
          const branchX = x + side * height * 0.16;
          const branchZ = z + (random() - 0.5) * height * 0.13;
          const branchY = base + height * (0.72 + random() * 0.08);
          stem('bark', [x, base + height * 0.57, z], [branchX, branchY, branchZ], 0.10 + height * 0.008);
          foliageCluster(tile, branchX, branchY, branchZ, height * 0.46, height * 0.41, yaw + side * 0.5);
        }
      } else {
        foliageCluster(tile, x, base + height * 0.5, z, height * (0.59 + random() * 0.12), height, yaw);
      }
      trunkX = undefined;
    }
    function birch(x: number, z: number, height: number) {
      trunkX = x;
      const base = groundAt(x, z);
      const bendX = x + (random() - 0.5) * height * 0.07;
      const bendZ = z + (random() - 0.5) * height * 0.06;
      const barkKey = character === 'orchard' ? 'bark' : 'birch-bark';
      stem(barkKey, [x, base, z], [bendX, base + height * 0.59, bendZ], 0.13 + height * 0.025);
      stem(barkKey, [bendX, base + height * 0.59, bendZ], [bendX + height * 0.045, base + height * 0.94, bendZ], 0.10 + height * 0.012);
      const yaw = Math.PI / 2 + random() * 0.7;
      const crowns = [[-0.20, 0.64, 0.08], [0.19, 0.72, -0.10], [0.025, 0.87, 0.035]];
      for (const [offsetX, offsetY, offsetZ] of crowns) {
        const crownX = bendX + height * offsetX;
        const crownY = base + height * offsetY;
        const crownZ = bendZ + height * offsetZ;
        stem(barkKey, [bendX, base + height * 0.44, bendZ], [crownX, crownY, crownZ], 0.055 + height * 0.008);
        foliageCluster(Math.floor(random() * 3), crownX, crownY, crownZ, height * (0.46 + random() * 0.1), height * 0.46, yaw + offsetX * 2);
      }
      if (barkKey === 'birch-bark') {
        for (const y of [0.4, 1.15, 2.3]) place('dark', x + 0.10, base + y, z, 0.07, 0.06, 0.16, 0, random() * 3);
      }
      trunkX = undefined;
    }
    function grassTufts(x: number, z: number, width: number, height: number, tall = false) {
      const tufts = tall ? 3 : 4;
      for (let tuft = 0; tuft < tufts; tuft++) {
        const tuftX = x + (random() - 0.5) * width * 0.8;
        const tuftZ = z + (random() - 0.5) * width;
        const tuftHeight = height * (0.65 + random() * 0.55);
        const tile = tall ? 11 : 9 + Math.floor(random() * 2);
        const tuftWidth = tall ? tuftHeight * 0.8 : tuftHeight * (1.3 + random() * 0.8);
        foliageCluster(tile, tuftX, groundAt(tuftX, tuftZ) + tuftHeight * 0.48, tuftZ, tuftWidth, tuftHeight, random() * Math.PI);
      }
    }
    function bushes(x: number, z: number, width: number, height: number) {
      for (let clump = 0; clump < 3; clump++) {
        const partX = x + (clump - 1) * width * 0.23;
        const partZ = z + (random() - 0.5) * width * 0.4;
        const partHeight = height * (0.75 + random() * 0.35);
        const tile = 6 + Math.floor(random() * 3);
        foliageCluster(tile, partX, groundAt(partX, partZ) + partHeight * 0.48, partZ, width * 0.68, partHeight, random() * Math.PI);
      }
    }
    function home(x: number, z: number, width: number, depth: number, floors: number, lit: boolean) {
      const corners = [-1, 1].flatMap(sideX => [-1, 1].map(sideZ => groundAt(x + sideX * width / 2, z + sideZ * depth / 2)));
      const foundationTop = Math.max(...corners) + 0.36;
      const foundationBottom = Math.min(...corners) - 0.15;
      const height = 2.5 * floors;
      const detailed = Math.abs(x) < 115;
      const exterior = floors > 2 || random() < 0.35 ? 'brick' : random() < 0.5 ? 'plaster' : 'wood';
      place('stone', x, (foundationTop + foundationBottom) / 2, z, width + 0.25, foundationTop - foundationBottom, depth + 0.25);
      place(exterior, x, foundationTop + height / 2, z, width, height, depth);
      const roofBase = foundationTop + height;
      const rise = 0.8 + random() * 1.1;
      if (floors >= 5) {
        place('roof', x, roofBase + 0.08, z, width + 0.45, 0.16, depth + 0.45);
        for (const side of [-1, 1]) {
          place('stone', x + side * width / 2, roofBase + 0.28, z, 0.13, 0.5, depth + 0.2);
          place('stone', x, roofBase + 0.28, z + side * depth / 2, width + 0.2, 0.5, 0.13);
        }
        place('brick', x - width * 0.2, roofBase + 0.75, z, 2.8, 1.5, 2.3);
        place('roof', x - width * 0.2, roofBase + 1.55, z, 3.0, 0.12, 2.5);
      } else {
        const pitch = Math.atan2(rise, depth / 2);
        const roofDepth = Math.hypot(depth / 2, rise) + 0.35;
        place('gable', x, roofBase + rise / 2, z, width, rise, depth);
        for (const side of [-1, 1]) {
          place('roof', x, roofBase + rise / 2, z + side * depth / 4, width + 0.7, 0.15, roofDepth, side * pitch);
          place('wood', x, roofBase - 0.05, z + side * (depth / 2 + 0.12), width + 0.72, 0.18, 0.13);
        }
        place('roof', x, roofBase + rise + 0.08, z, width + 0.72, 0.12, 0.2);
      }
      const outward = x < 0 ? 1 : -1;
      const faceX = x + outward * (width / 2 + 0.05);
      for (let floor = 0; floor < floors; floor++) {
        const windowY = foundationTop + 1.5 + floor * 2.5;
        for (const offset of [-depth * 0.25, depth * 0.25]) {
          place('dark', faceX, windowY, z + offset, 0.05, 1.35, 1.23);
          const windowLit = lit && (floor === 0 && offset < 0 || random() < 0.14);
          const windowLight = ['light', 'cool-light', 'dim-light'][(floor + Math.round(Math.abs(z + offset))) % 3];
          place(windowLit ? windowLight : 'dark', faceX + outward * 0.035, windowY, z + offset, 0.025, 1.08, 0.94);
          if (detailed) {
            for (const edge of [-1, 1]) place('stone', faceX + outward * 0.12, windowY, z + offset + edge * 0.58, 0.13, 1.4, 0.11);
            place('stone', faceX + outward * 0.12, windowY + 0.65, z + offset, 0.13, 0.10, 1.25);
            place('roof', faceX + outward * 0.18, windowY - 0.67, z + offset, 0.35, 0.07, 1.3);
            place('wood', faceX + outward * 0.08, windowY, z + offset, 0.035, 1.08, 0.055);
          }
        }
        if (floors > 2) place('stone', faceX, foundationTop + floor * 2.5, z, 0.16, 0.12, depth + 0.1);
      }
      place('dark', faceX + outward * 0.03, foundationTop + 0.90, z, 0.08, 1.8, 0.85);
      place('stone', faceX + outward * 0.60, foundationTop - 0.13, z, 1.2, 0.26, 1.4);
      place('wood', x - width * 0.2, roofBase + rise * 0.4, z + depth * 0.15, 0.42, 1.4, 0.5);
      if (detailed) {
        place('roof', faceX + outward * 0.55, foundationTop + 2.05, z, 1.5, 0.11, 1.8);
        if (lit) place('light', faceX + outward * 0.18, foundationTop + 1.78, z + 0.65, 0.09, 0.17, 0.15);
        for (const edge of [-1, 1]) {
          place('roof', faceX + outward * 0.15, foundationTop + height / 2, z + edge * (depth / 2 + 0.20), 0.065, height, 0.065);
          place('dark', faceX + outward * 0.10, foundationTop - 0.18, z + edge * depth * 0.3, 0.04, 0.15, 0.35);
        }
        if (floors === 2) {
          place('stone', faceX + outward * 0.45, foundationTop + 2.48, z - depth * 0.25, 1.0, 0.12, 2.0);
          place('wood', faceX + outward * 0.90, foundationTop + 2.94, z - depth * 0.25, 0.08, 0.8, 1.95);
        }
      }
      return { foundationTop, faceX };
    }
    function roadStrip(startX: number, startZ: number, endX: number, endZ: number, width: number) {
      const startY = groundAt(startX, startZ) + 0.045;
      const endY = groundAt(endX, endZ) + 0.045;
      const horizontal = Math.hypot(endX - startX, endZ - startZ);
      place('earth', (startX + endX) / 2, (startY + endY) / 2, (startZ + endZ) / 2, width, 0.045, Math.hypot(horizontal, endY - startY) + 0.02, -Math.atan2(endY - startY, horizontal), Math.atan2(endX - startX, endZ - startZ));
    }

    // The second track ends at x = -7. Keep the nearest stones, verge and
    // cable markers beyond it, with openings between groups of taller plants.
    const savedSeed = seed;
    for (let patch = 0; patch < 12; patch++) {
      const z = -30 + patch * 5 + random() * 2;
      const x = -10.2 - random() * 3.8;
      const spread = 1.4 + random() * 2.5;
      const h = 0.32 + random() * 0.65;
      place('soil', x, groundAt(x, z) - 0.02, z, spread, 0.17, spread * 1.8, 0, random() * 0.8);
      grassTufts(x, z, spread, h);
      if (random() < 0.53) {
        const sx = x - 1.8;
        place('hedge', sx, groundAt(sx, z) + h * 0.28, z, 1.7, h, spread, 0, random() * 0.5);
        bushes(sx, z, spread, h * 1.35);
      }
      for (let stone = 0; stone < 4; stone++) {
        const sx = -7.6 - random() * 1.9;
        const sz = z + random() * 3;
        const size = 0.15 + random() * 0.42;
        place('rock', sx, groundAt(sx, sz) + size * 0.09, sz, size, size * 0.47, size * 0.68, 0, random() * 3);
      }
    }
    if (!hero && (biome === 'fields' || biome === 'steppe' || biome === 'river')) {
      for (let patch = 0; patch < 7; patch++) {
        const x = -19 - random() * 12;
        const z = -30 + patch * 9 + random() * 5;
        bushes(x, z, 3.5 + random() * 3, 1.1 + random() * 1.4);
        if (random() < 0.23) birch(x, z, 4.5 + random() * 4);
      }
    }
    seed = savedSeed;

    // Streets run continuously across the streamed sections. Leave the east
    // side clear for the station square, depot and sorting yard.
    const density = cityDensity(segmentId * 65);
    if (density > 0) {
      // A narrow service path and an open fence divide the railway from
      // planted courtyards.
      place('earth', -18, -1.085, 0, 2.7, 0.09, 65);
      const fence = density > 0.45 ? 'roof' : 'wood';
      for (let z = -32.5; z < 32.5; z += 3.25) {
        place(fence, -15.8, -0.52, z, 0.13, 1.2, 0.13);
        for (const y of [-0.80, -0.20]) place(fence, -15.8, y, z + 1.625, 0.09, 0.10, 3.27);
      }
      const gardenSeed = seed;
      for (let patch = 0; patch < 9; patch++) {
        const z = -29 + patch * 7 + random() * 2;
        const x = -22 - random() * 7;
        bushes(x, z, 4 + random() * 3, 1.4 + random() * 0.9);
        grassTufts(x + 1.7, z, 3, 1.1);
        if (patch % 4 === 1) birch(x - 1, z, 6 + random() * 4);
      }
      if (density > 0.33) {
        const z = -10 + random() * 20;
        place('stone', -21, -0.86, z, 1.8, 0.49, 5.4);
        bushes(-21, z, 1.7, 1.6);
        for (const offset of [-9, 9]) {
          place('roof', -19.7, 0.72, z + offset, 0.12, 3.7, 0.12);
          place('light', -19.7, 2.68, z + offset, 0.33, 0.34, 0.33);
          place('roof', -19.7, 2.90, z + offset, 0.47, 0.09, 0.47);
          for (const dz of [-0.86, 0.86]) place('roof', -20.5, -0.85, z + offset + 2 + dz, 0.51, 0.54, 0.1);
          for (const dx of [-0.18, 0, 0.18]) place('wood', -20.5 + dx, -0.57, z + offset + 2, 0.16, 0.07, 2.1);
          place('wood', -20.78, -0.30, z + offset + 2, 0.07, 0.52, 2.1);
        }
      }
      seed = gardenSeed;
      for (const side of [-1, 1]) {
        const road = side < 0 ? -43 : 141;
        const junction = (segmentId + side) % 3 === 0;
        const edge = [-1, 1].find(sign => !cityDensity((segmentId + sign) * 65));
        place('dark', road, -1.10, 0, 9, 0.07, 65);
        for (const curb of [-1, 1]) {
          for (const half of [-1, 1]) {
            const gap = junction && curb === side ? 5 : 0;
            place('stone', road + curb * 5.55, -1.04, half * (32.5 + gap) / 2, 2.1, 0.19, 32.5 - gap);
          }
        }
        for (let z = -30; z <= 30; z += 6) if (!junction || Math.abs(z) > 9) place('plaster', road, -1.05, z, 0.11, 0.015, 2.4);
        if (junction) {
          place('dark', road + side * 35, -1.10, 0, 61, 0.07, 9);
          for (let lane = -4; lane <= 4; lane++) place('plaster', road + lane, -1.05, -7, 0.52, 0.015, 2.8);
        }
        if (edge) {
          place('earth', road, -1.08, edge * 28, 17, 0.09, 9);
          for (const dx of [-4, 0, 4]) place('wood', road + dx, -0.61, edge * 32, 0.18, 1, 0.18);
          place('wood', road, -0.31, edge * 32, 9, 0.14, 0.12);
        }
        for (const half of [-1, 1]) {
          const z = half * 18;
          const pole = road - side * 4.8;
          place('roof', pole, 2, z, 0.14, 6, 0.14);
          place('roof', pole + side, 5, z, 2.1, 0.13, 0.15);
          place('light', pole + side * 2, 4.9, z, 0.74, 0.15, 0.38);
          if (random() < density * 0.75) {
            const x = road + side * 3.2;
            place(random() < 0.5 ? 'stone' : 'roof', x, -0.46, z, 1.85, 0.76, 4.4);
            place('dark', x, 0.13, z, 1.66, 0.57, 2.42);
            for (const dx of [-0.66, 0.66]) {
              place('red', x + dx, -0.36, z - 2.21, 0.34, 0.16, 0.05);
              place('cool-light', x + dx, -0.36, z + 2.21, 0.38, 0.13, 0.05);
            }
          }
          const front = road + side * (10 + random() * 6);
          const walk = Math.abs(front - road) - 6.5;
          place('stone', front - side * walk / 2, -1.04, z, walk, 0.15, 2.4);
          if (density < 0.44) {
            if (random() < density + 0.3) home(front + side * 4.5, z, 9, 8, 1, true);
            else {
              place('earth', front + side * 4, -1.09, z, 9, 0.08, 10);
              for (let i = 0; i < 4; i++) bushes(front + side * 8, z - 4 + 2.5 * i, 2.5, 1.3);
            }
            for (let i = 0; i < 5; i++) birch(front + side * (15 + random() * 30), z + random() * 20 - 10, 6 + random() * 7);
          } else {
            const floors = 1 + Math.floor(density * (2 + random() * 4));
            const height = floors * 3.1;
            const x = front + side * 7;
            const length = 18 + random() * 6;
            place(random() < 0.46 ? 'brick' : 'plaster', x, height / 2 - 1.12, z, 14, height, length);
            place('roof', x, height - 1, z, 14.6, 0.28, length + 0.55);
            place('stone', x + side, height, z + 3, 4, 2, 3);
            place('dark', front, 0.14, z, 0.16, 2.5, 1.8);
            place('roof', front - side, 1.55, z, 2.2, 0.2, 3.2);
            place('light', front - side, 1.41, z, 0.14, 0.08, 1.3);
            const shop = (segmentId + half * side) % 3 === 0;
            if (shop) {
              place('roof', front - side * 0.6, 1.96, z, 1.35, 0.19, length);
              place('dim-light', front - side * 1.29, 1.96, z, 0.04, 0.08, length);
            }
            for (let floor = 0; floor < floors; floor++) {
              for (const bay of [-2, -1, 1, 2]) {
                const y = 0.65 + floor * 3.1;
                const wz = z + bay * length / 5;
                const key = random() < 0.63 ? 'dark' : ['light', 'dim-light', 'cool-light'][Math.floor(random() * 3)];
                place(shop && !floor ? 'dim-light' : key, front, y, wz, 0.08, shop && !floor ? 2.3 : 1.52, floor ? 1.8 : 2.6);
                place('roof', front - side * 0.06, y, wz, 0.08, 1.56, 0.08);
                if (floor && bay === half) {
                  place('stone', front - side * 0.56, y - 1.42, wz, 1.2, 0.16, 3);
                  place('roof', front - side * 1.11, y - 0.92, wz, 0.11, 0.92, 3);
                }
              }
            }
          }
          birch(road - side * 9, z + 6, 5 + random() * 5);
          bushes(road - side * 11, z - 4, 5, 1.1);
          if (side > 0 && !hero && density < 0.65) {
            for (let tree = 0; tree < 6; tree++) birch(55 + random() * 54, z + random() * 23 - 12, 6 + random() * 6);
          }
        }
      }
      return { pieces, signature: signature.toString(16), clearing: true, roadEnds: null };
    }
    const river = biome === 'river';
    const forest = biome === 'forest';
    const mountains = biome === 'mountains' || biome === 'hills';
    const settlement = settlements.find(place => segmentId >= place.first && segmentId <= place.last);
    const side = settlement?.side ?? (river ? 1 : random() < 0.5 ? -1 : 1);
    const nearDistance = 15 + random() * 10;
    const middleDistance = 42 + random() * 38;
    const farDistance = river ? 215 + random() * 18 : 120 + random() * 110;
    const village = !hero && character !== 'clearing' && Boolean(settlement);
    for (const bankSide of [-1, 1]) {
      const patches = 5 + Math.floor(random() * 5);
      for (let patch = 0; patch < patches; patch++) {
        const x = landX(bankSide, 15 + random() * 5);
        const z = -29 + random() * 58;
        const width = 1.8 + random() * 3.5;
        const height = 0.20 + random() * 0.45;
        grassTufts(x, z, width, height);
        if (random() < 0.3) bushes(landX(bankSide, 18 + random() * 7), z, 2.1 + random() * 2, hero ? 0.35 : 0.6 + random() * 0.7);
      }
    }
    function streetX(z: number) {
      const start = (settlement!.first - 0.5) * 65;
      const length = (settlement!.last - settlement!.first + 1) * 65;
      const progress = (segmentId * 65 + z - start) / length;
      const bend = progress < 0.5 ? progress * 2 : (1 - progress) * 2;
      return landX(settlement!.side, settlement!.depth + settlement!.bend * bend);
    }
    if (settlement) {
      for (let z = -32.5; z < 32.5; z += 6.5) roadStrip(streetX(z), z, streetX(z + 6.5), z + 6.5, 3.2);
      if (segmentId === settlement.last) place('earth', streetX(27), groundAt(streetX(27), 27) + 0.03, 27, 12, 0.05, 11);
      if (segmentId === settlement.first) roadStrip(streetX(-27), -27, landX(side, settlement.depth + 65), -27, 3.2);
      if (!hero && segmentId === Math.floor((settlement.first + settlement.last) / 2)) {
        const stopX = streetX(0) - side * 4.2;
        const ground = [-1, 1].flatMap(dx => [-1, 1].map(dz => groundAt(stopX + dx * 1.8, dz * 3.4)));
        const floor = Math.max(...ground) + 0.12;
        const bottom = Math.min(...ground) - 0.08;
        place('stone', stopX, (floor + bottom) / 2, 0, 3.6, floor - bottom, 6.8);
        roadStrip(streetX(0), 0, stopX + side * 1.8, 0, 2.4);
        const structure = 'wood';
        for (const dx of [-0.9, 0.9]) for (const z of [-2, 2]) place(structure, stopX + dx, floor + 1.12, z, 0.11, 2.24, 0.11);
        place('roof', stopX, floor + 2.35, 0, 2.5, 0.13, 4.8, 0, 0, side * 0.06);
        place(structure, stopX - side * 0.9, floor + 1.85, 0, 0.12, 0.28, 4.2);
        const benchX = stopX - side * 0.55;
        for (const z of [-1.05, 1.05]) place('roof', benchX, floor + 0.24, z, 0.42, 0.48, 0.09);
        for (const dx of [-0.15, 0, 0.15]) place('wood', benchX + dx, floor + 0.51, 0, 0.12, 0.07, 2.8);
        for (const y of [0.78, 0.94]) place('wood', benchX - side * 0.22, floor + y, 0, 0.07, 0.12, 2.8);
        const signX = streetX(0) - side * 2.6;
        const signY = groundAt(signX, 3.1);
        place('roof', signX, signY + 1.4, 3.1, 0.07, 2.8, 0.07);
        place('plaster', signX, signY + 2.55, 3.1, 0.08, 0.65, 0.52);
        place('dark', signX - side * 0.045, signY + 2.56, 3.1, 0.015, 0.24, 0.29);
        place('plaster', signX - side * 0.056, signY + 2.6, 3.1, 0.008, 0.08, 0.23);
      }
    }
    if (!hero) {
      const nearTrees = character === 'clearing' ? 0 : character === 'birch' ? 3 + Math.floor(random() * 3) : forest ? 1 + Math.floor(random() * 3) : Math.floor(random() * 3);
      for (let tree = 0; tree < nearTrees; tree++) {
        const x = landX(tree % 2 ? 1 : -1, nearDistance + random() * 4);
        const z = -27 + random() * 54;
        const height = 3.5 + random() * 4;
        if (character === 'birch' || character === 'orchard') birch(x, z, height);
        else if (character === 'pine' || random() > 0.7) pine(x, z, height);
        else birch(x, z, height);
      }
    }
    if (village) {
      const houses = 2 + Math.floor(random() * 2);
      for (let houseIndex = 0; houseIndex < houses; houseIndex++) {
        const z = -23 + houseIndex * 46 / (houses - 1) + (random() - 0.5) * 2;
        const roadX = streetX(z);
        const x = roadX + side * (12 + random() * 6);
        const distance = side < 0 ? -x : x - 23;
        const width = 5 + random() * 4;
        const depth = 5 + random() * 3;
        home(x, z, width, depth, 1, random() > 0.4);
        const doorwayX = x + (roadX < x ? -width / 2 : width / 2);
        roadStrip(roadX, z, doorwayX, z, 1.4);
        const fenceX = landX(side, distance - width / 2 - 2.3);
        for (const [near, far] of [[z - depth / 2 - 2, z - 1.1], [z + 1.1, z + depth / 2 + 2]]) {
          for (let fenceZ = near; fenceZ <= far; fenceZ += 1.7) {
            const height = 0.95 + random() * 0.25;
            place('wood', fenceX, groundAt(fenceX, fenceZ) + height / 2, fenceZ, 0.11, height, 0.13, 0, 0, (random() - 0.5) * 0.055);
          }
          const startY = groundAt(fenceX, near);
          const endY = groundAt(fenceX, far);
          for (const level of [0.42, 0.91]) place('wood', fenceX, (startY + endY) / 2 + level, (near + far) / 2, 0.07, 0.09, Math.hypot(far - near, endY - startY), -Math.atan2(endY - startY, far - near));
          for (let boardZ = near + 0.35; boardZ < far; boardZ += 0.36) place('wood', fenceX, groundAt(fenceX, boardZ) + 0.52, boardZ, 0.055, 0.9 + random() * 0.15, 0.18, 0, 0, (random() - 0.5) * 0.05);
        }
        bushes(fenceX + side * 1.5, z - depth / 2 - 0.5, 2.5, 0.8);
        {
          home(landX(side, distance + 14), z + 2, 3.5 + random() * 1.5, 4.5, 1, false);
          for (let row = 0; row < 4; row++) {
            const bedX = landX(side, distance + width / 2 + 2 + row * 1.15);
            place('earth', bedX, groundAt(bedX, z - 1) + 0.06, z - 1, 0.75, 0.12, 5.5);
            for (const plantZ of [z - 2.8, z - 1.1, z + 0.6]) foliageCluster(6 + row % 3, bedX, groundAt(bedX, plantZ) + 0.25, plantZ, 0.65, 0.50, random() * Math.PI);
          }
          const stackX = x + side * (width / 2 + 1.2);
          for (let log = 0; log < 5; log++) place('wood', stackX, groundAt(stackX, z + depth / 2) + 0.18 + (log % 2) * 0.23, z + depth / 2 - 0.55 + log * 0.24, 1.3, 0.21, 0.21);
        }
        if (character === 'orchard') {
          for (let row = 0; row < 2; row++) {
            for (let tree = 0; tree < 3; tree++) birch(landX(side, distance + 21 + row * 3.8), z - 3 + tree * 3.5, 3.1 + random() * 1.2);
          }
        }
      }
    } else if (!hero && (forest || character === 'pine' || character === 'birch')) {
      const groves = character === 'clearing' ? 0 : character === 'sparse' ? 1 : 3;
      for (let grove = 0; grove < groves; grove++) {
        const treeSide = river ? 1 : grove === 1 ? -side : side;
        const centerX = landX(treeSide, 40 + grove * 17 + random() * 12);
        const centerZ = -19 + grove * 18;
        const height = 7 + random() * 6;
        const trees = character === 'birch' ? 5 + Math.floor(random() * 4) : 3 + Math.floor(random() * 4);
        for (let tree = 0; tree < trees; tree++) {
          const x = centerX + (random() - 0.5) * 17;
          const z = centerZ + (random() - 0.5) * 18;
          if (character === 'birch' || random() < 0.22) birch(x, z, height * (0.65 + random() * 0.45));
          else pine(x, z, height * (0.7 + random() * 0.4));
        }
        bushes(centerX - treeSide * 7, centerZ, 4 + random() * 3, 1.4 + random() * 0.9);
      }
    } else if (!hero) {
      const rocks = character === 'rocky' ? 7 + Math.floor(random() * 5) : character === 'clearing' ? 0 : mountains ? 3 + Math.floor(random() * 3) : 1 + Math.floor(random() * 3);
      for (let rock = 0; rock < rocks; rock++) {
        const x = landX(river ? 1 : side, middleDistance + random() * 24);
        const z = -26 + random() * 52;
        const width = 1.3 + random() * (character === 'rocky' ? 11 : mountains ? 7 : 2.5);
        const height = 0.8 + random() * (character === 'rocky' ? 5.5 : mountains ? 3.6 : 1.2);
        place('rock', x, groundAt(x, z) + height * 0.4, z, width, height, width * 0.8, 0, random() * 3);
      }
    }
    if (!hero && !settlement && (biome === 'fields' || biome === 'steppe')) {
      const fieldEdge = landX(side, 83 + random() * 18);
      for (let patch = 0; patch < 5; patch++) bushes(fieldEdge + (random() - 0.5) * 5, -27 + patch * 13 + random() * 3, 3 + random() * 3, 0.8 + random() * 0.5);
      if (random() < 0.36) {
        const fieldX = landX(side, 40 + random() * 19);
        const fieldZ = (random() - 0.5) * 18;
        const bales = 4 + Math.floor(random() * 3);
        for (let bale = 0; bale < bales; bale++) {
          const x = fieldX + (random() - 0.5) * 22;
          const z = fieldZ + (random() - 0.5) * 26;
          place('straw', x, groundAt(x, z) + 0.9, z, 1.8, 1.6, 1.8, Math.PI / 2, random() * 0.4);
        }
        for (const wheel of [-0.7, 0.7]) roadStrip(fieldX + side * 14 + wheel, -23, fieldX + side * 18 + wheel, 23, 0.32);
      }
    }
    if (segmentId === 45) {
      for (let i = 1; i < 6; i++) {
        const [x, , lampZ] = bridgePoint(i * bridgeLength / 6, 0);
        for (let fleck = 0; fleck < 46; fleck++) {
          const dx = 1.4 + random() * 12;
          const z = lampZ + (random() - 0.5) * (2 + dx * 0.54);
          place(dx < 4 ? 'light' : 'dim-light', x + dx, -2.17, z, 0.13 + random() * 0.26, 0.018, 0.28 + random() * 1.2);
        }
      }
      for (let i = 0; i < 12; i++) {
        const z = -30 + i * 4.6;
        const x = routeRiverBanks(segmentId * 65 + z).near + 2;
        grassTufts(x, z, 3.2, 1.8, true);
        bushes(x + 3, z, 4, 0.8);
      }
    }
    if (river) {
      // Group trees in uneven stands and leave bridge landings clear.
      for (let i = 0; i < 15; i++) {
        const z = (i + random()) * 65 / 15 - 32.5;
        const distance = segmentId * 65 + z;
        const bank = routeRiverBanks(distance);
        if (bank.strength < 0.65 || Math.abs(distance - (45 * 65 - 102)) < 13) continue;
        const canopy = riverGrove(distance);
        const x = bank.far - 1.5 - random() * 5;
        if (canopy > 0.29) birch(x, z, 2.1 + canopy * (5 + random() * 4));
        if (random() < 0.6) bushes(x, z, 3 + random() * 4, 1 + canopy);
        if (random() < 0.55) grassTufts(bank.far - 1.4, z, 2.2, 1.1, true);

        // Low, broken clumps of reeds mark the waterline without screening
        // the view from the compartment or growing through landing stages.
        if ((hero && Math.abs(z) < 24) || Math.sin(distance / 6) + Math.sin(distance / 15) < -0.15) continue;
        for (let tuft = 0; tuft < 5; tuft++) {
          const dz = (random() - 0.5) * 4.8;
          const edge = routeRiverBanks(distance + dz);
          const reedX = edge.near + 0.25 + random() * 1.7;
          const height = 0.65 + random() * 1.25;
          foliageCluster(11, reedX, groundAt(reedX, z + dz) + height * 0.47,
            z + dz, height * 1.6, height, random() * Math.PI);
        }
        if (random() < 0.4) bushes(bank.near + 3, z, 4.5, 1.2 + random());
        // Gravel bars interrupt the waterline. The low stones sit partly
        // submerged, with a few larger ones breaking the surface offshore.
        if (random() < 0.56) {
          const reach = 1.8 + random() * 4;
          for (let stone = 0; stone < 14; stone++) {
            const dz = (random() - 0.5) * 6;
            const edge = routeRiverBanks(distance + dz);
            const dx = random() * reach * (1 - Math.abs(dz) / 3) - 1;
            const width = 0.5 + random() * 1.5;
            const y = Math.max(bank.waterHeight, groundAt(edge.near - dx, z + dz));
            place(stone % 4 ? 'wet-rock' : 'rock', edge.near - dx, y, z + dz,
              width, width * (0.25 + random() * 0.38), width * 0.83, 0.11, random() * Math.PI);
          }
        }
      }
    }
    if (river && (!hero || segmentId === 45)) {
      const patches = 2 + Math.floor(random() * 4);
      for (let patch = 0; patch < patches; patch++) {
        const z = -25 + random() * 50;
        if (segmentId === 45 && Math.abs(z - 12) < 6) continue;
        const bank = routeRiverBanks(segmentId * 65 + z);
        const reedsX = bank.near + 1.1 + random() * 1.6;
        grassTufts(reedsX, z, 3 + random() * 4, 0.9 + random() * 0.7, true);
        if (random() < 0.5) bushes(Math.min(-18, bank.near + bank.depth + 3), z + 3, 3 + random() * 3, 0.7 + random() * 0.7);
        const stones = 7 + Math.floor(random() * 8);
        for (let pebble = 0; pebble < stones; pebble++) {
          const stoneZ = z + (random() - 0.5) * 8;
          const edge = routeRiverBanks(segmentId * 65 + stoneZ);
          const stoneX = edge.near + edge.depth * (0.10 + random() * 0.45);
          const width = 0.25 + random() * 1.1;
          const height = width * (0.3 + random() * 0.25);
          place('wet-rock', stoneX, groundAt(stoneX, stoneZ) + height * 0.25, stoneZ, width, height, width * (0.6 + random() * 0.5), random() * 0.2, random() * Math.PI);
        }
        if (random() < 0.23) {
          const startX = bank.near + bank.depth * 0.55;
          const endX = startX + 2 + random() * 2;
          const endZ = z + 1 + random() * 3;
          stem('bark', [startX, groundAt(startX, z) + 0.16, z], [endX, groundAt(endX, endZ) + 0.16, endZ], 0.30);
        }
      }
    }
    if (character === 'telegraph' && !hero) {
      for (const z of [-32.5, 32.5]) {
        place('wood', -35, groundAt(-35, z) + 3.5, z, 0.16, 7, 0.16);
        place('wood', -35, groundAt(-35, z) + 6.67, z, 2.5, 0.13, 0.13);
        for (const offset of [-1, 0, 1]) place('stone', -35 + offset, groundAt(-35, z) + 6.9, z, 0.13, 0.3, 0.13);
      }
      for (const offset of [-1, 0, 1]) {
        const startY = groundAt(-35, -32.5) + 6.85;
        const endY = groundAt(-35, 32.5) + 6.85;
        const middleY = (startY + endY) / 2 - 0.6;
        place('dark', -35 + offset, (startY + middleY) / 2, -16.25, 0.025, 0.025, Math.hypot(32.5, middleY - startY), -Math.atan2(middleY - startY, 32.5));
        place('dark', -35 + offset, (endY + middleY) / 2, 16.25, 0.025, 0.025, Math.hypot(32.5, endY - middleY), -Math.atan2(endY - middleY, 32.5));
      }
    }
    {
      const farTrees = character === 'clearing' ? 13 + Math.floor(random() * 8) : character === 'rocky' ? 2 + Math.floor(random() * 3) : forest ? 6 + Math.floor(random() * 6) : 4 + Math.floor(random() * 8);
      for (let tree = 0; tree < farTrees; tree++) {
        const treeSide = river ? -1 : tree % 2 ? side : -side;
        let x = landX(treeSide, farDistance + random() * (river ? 14 : 50));
        const z = -27 + random() * 54;
        if (river) while (groundAt(x, z) < -2.2) x -= 8;
        const height = 5 + random() * 8;
        if (character === 'birch' || character === 'orchard') birch(x, z, height);
        else if (random() > 0.22) pine(x, z, height);
        else birch(x, z, height);
      }
    }
    // Long formations run across chunk boundaries. Their silhouettes open
    // gradually so the passenger gets a view across the valley between cuts.
    const absoluteZ = segmentId * 65;
    if (mountains) {
      const cliff = Math.max(0, Math.sin(absoluteZ / 173) * 0.7 + Math.cos(absoluteZ / 86) * 0.45);
      if (cliff > 0.12 && !hero) {
        const face = Math.sin(absoluteZ / 440) > 0 ? -1 : 1;
        for (let outcrop = 0; outcrop < 12; outcrop++) {
          const z = -31 + outcrop * 5.6;
          const distance = 49 + Math.sin((absoluteZ + z) / 79) * 14 + random() * 9;
          const x = landX(face, distance);
          const height = 4 + cliff * (14 + random() * 27);
          place('rock', x, groundAt(x, z) + height * 0.21, z, 17 + random() * 10, height, 15, 0.12, random() * 0.6, face * 0.18);
          if (random() < 0.64) pine(x - face * 12, z, 5 + random() * 10);
        }
      }
      if (segmentId >= 151 && segmentId <= 173 && !hero) {
        const bend = Math.sin(absoluteZ / 102);
        for (let building = 0; building < 4; building++) {
          const x = -135 - 70 * bend - random() * 46;
          home(x, -23 + building * 15 + random() * 4, 6 + random() * 5, 8, random() < 0.32 ? 2 : 1, random() < 0.65);
        }
      }
    }
    if (river && !hero) {
      const bank = routeRiverBanks(absoluteZ);
      if (bank.strength > 0.96 && random() < 0.54) {
        const z = random() * 32 - 16;
        const x = Math.max(...[-5, 0, 5].map(dz => routeRiverBanks(absoluteZ + z + dz).far)) + 8;
        const glow = random() < 0.36 ? 'cool-light' : 'light';
        place('dark', x, bank.waterHeight + 0.32, z, 2.8, 0.9, 8.6);
        place('plaster', x, bank.waterHeight + 1.4, z, 2.2, 1.4, 3.7);
        place(glow, x + 1.12, bank.waterHeight + 1.65, z, 0.05, 0.48, 2.8);
        stem('dark', [x, bank.waterHeight + 2, z], [x, bank.waterHeight + 4.3, z], 0.12);
        for (let ripple = 0; ripple < 11; ripple++) {
          place(ripple < 2 ? glow : 'dim-light', x + 2 + ripple * 1.35, bank.waterHeight + 0.025, z + random() - 0.5, 0.1, 0.01, 0.6 + random() * 2.6);
        }
      }
    }
    const roadEnds = settlement ? [[streetX(-32.5), segmentId * 65 - 32.5], [streetX(32.5), segmentId * 65 + 32.5]] : null;
    return { pieces, signature: signature.toString(16), clearing: hero || Boolean(settlement), roadEnds };
  }

  scene.onBeforeRenderObservable.add(() => {
    const anchorIndex = active.findIndex(chunk => Number.isFinite(chunk.segmentId));
    if (anchorIndex >= 0) {
      pool.position.z = sceneryChunks[anchorIndex].position.z - active[anchorIndex].segmentId * 65;
      distant.update(-pool.position.z);
    }
    if (!dirty) return;
    dirty = false;
    for (const [key, mesh] of parts) {
      const matrices = active.flatMap(chunk => chunk.pieces.get(key) ?? []);
      mesh.thinInstanceSetBuffer('matrix', matrices.length ? new Float32Array(matrices) : null, 16, true);
      mesh.setEnabled(matrices.length > 0);
    }
  });

  return {
    setChunk(index: number, biome: string, _minute: number, segmentId: number) {
      const chunk = active[index];
      if (chunk.segmentId === segmentId && chunk.biome === biome) return chunk.clearing;
      for (const mesh of chunk.root.getChildMeshes()) mesh.dispose();
      chunk.segmentId = segmentId;
      chunk.biome = biome;
      const vista = templates.get(routeVistas.get(segmentId) ?? '');
      const orientation = cityDensity(segmentId * 65) > 0 ? Math.PI : vista?.river || segmentId === viaductSegment || segmentId % 3 !== 1 ? 0 : Math.PI;
      chunk.root.rotation.y = orientation;
      chunk.root.position.x = orientation ? 23 : 0;
      if (vista) {
        for (const source of vista.meshes) source.clone(source.name, chunk.root)!.setEnabled(true);
      }
      const ordinary = ordinaryLandscape(segmentId, biome, Boolean(vista));
      chunk.pieces = ordinary.pieces;
      chunk.clearing = ordinary.clearing;
      chunk.root.metadata = { vista: vista?.name ?? 'Ночная дорога', biome, segmentId, character: trainLandscapeCharacter(segmentId, biome), signature: ordinary.signature, roadEnds: ordinary.roadEnds };
      dirty = true;
      return chunk.clearing;
    }
  };
}
