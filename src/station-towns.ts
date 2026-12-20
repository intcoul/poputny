import {
  Color3,
  Mesh,
  PBRMaterial,
  PointLight,
  Scene,
  Texture,
  TransformNode,
  Vector3,
  VertexData
} from '@babylonjs/core';

const towns = ['Речная', 'Тихий Бор', 'Степная'];

// Leave the river and railway cutting on the opposite side of the tracks intact.
export function inStationTown(name: string, x: number, z: number) {
  return towns.includes(name) && x > 0 && x < 84 && z > -165 && z < 128;
}

export function createStationTowns(scene: Scene, station: TransformNode) {
  const root = new TransformNode('Площади промежуточных станций', scene);
  root.parent = station;
  const obstacles: { x: number; z: number; w: number; d: number }[] = [];
  function surface(name: string, color: string, texture?: string, glow = 0) {
    const m = new PBRMaterial(name, scene);
    m.albedoColor = Color3.FromHexString(color).toLinearSpace();
    m.metallic = 0;
    m.roughness = 0.96;
    m.specularIntensity = 0.08;
    if (texture) m.albedoTexture = new Texture('/textures/' + texture + '-albedo.jpg', scene);
    if (glow) m.emissiveColor = m.albedoColor.scale(glow);
    return m;
  }
  const paving = surface('Плиты площади', '#c7c4b9', 'paving');
  const grass = surface('Газоны сквера', '#687157', 'ground');
  const road = surface('Асфальт улицы', '#898d90', 'asphalt');
  const stone = surface('Камень', '#aba99b', 'wall');
  const brick = surface('Старый кирпич', '#ac7862', 'brick');
  const cream = surface('Штукатурка', '#ddc79e', 'wall');
  const wood = surface('Доски', '#9c7450', 'wood');
  const trim = surface('Окрашенная сталь', '#374447');
  const dark = surface('Тёмные окна', '#182632');
  const lit = [
    surface('Абажур', '#f7bf81', undefined, 0.5),
    surface('Кухня', '#e7dac1', undefined, 0.42),
    surface('Ночник', '#bf895f', undefined, 0.25)
  ];
  const bulb = surface('Уличный светильник', '#ffe0a6', undefined, 1.4);
  const leaves = ['tree', 'fir'].map((kind) => {
    const m = surface('Деревья сквера', '#bbbfa8');
    m.albedoTexture = new Texture('/textures/' + kind + '-billboard.png', scene);
    m.albedoTexture.hasAlpha = true;
    m.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHATEST;
    m.backFaceCulling = false;
    m.twoSidedLighting = true;
    return m;
  });

  // Batch directly into local vertex buffers. Thousands of windows cost one
  // draw per glass colour and do not create individual scene nodes at startup.
  const cube = VertexData.CreateBox({ size: 1 });
  const quad = VertexData.CreatePlane({ size: 1 });
  const batches = new Map<
    PBRMaterial,
    { positions: number[]; normals: number[]; indices: number[]; uvs: number[] }
  >();
  function part(m: PBRMaterial, x: number, y: number, z: number, w: number, h: number, d: number, yaw = 0) {
    const data = d ? cube : quad;
    let batch = batches.get(m);
    if (!batch) {
      batch = { positions: [], normals: [], indices: [], uvs: [] };
      batches.set(m, batch);
    }
    const base = batch.positions.length / 3,
      c = Math.cos(yaw),
      s = Math.sin(yaw);
    const p = data.positions!,
      n = data.normals!,
      uv = data.uvs!;
    for (const index of data.indices!) batch.indices.push(base + index);
    for (let i = 0; i < p.length; i += 3) {
      batch.positions.push(
        x + w * p[i] * c + d * p[i + 2] * s,
        y + h * p[i + 1],
        z + d * p[i + 2] * c - w * p[i] * s
      );
      batch.normals.push(n[i] * c + n[i + 2] * s, n[i + 1], n[i + 2] * c - n[i] * s);
      const u = uv[(i / 3) * 2],
        v = uv[(i / 3) * 2 + 1];
      const tile = d && m.albedoTexture ? (m === grass ? 6 : 3) : 0;
      batch.uvs.push(tile ? (u * (n[i] ? d : w)) / tile : u, tile ? (v * (n[i + 1] ? d : h)) / tile : v);
    }
  }
  function finish(parent: TransformNode) {
    for (const [material, batch] of batches) {
      const mesh = new Mesh(material.name, scene);
      mesh.parent = parent;
      mesh.material = material;
      mesh.isPickable = false;
      const data = new VertexData();
      Object.assign(data, batch);
      data.applyToMesh(mesh);
    }
    batches.clear();
  }
  function lamp(x: number, z: number, direction: number) {
    part(trim, x, 2.55, z, 0.11, 5.1, 0.11);
    part(trim, x, 0.35, z, 0.24, 0.7, 0.24);
    part(trim, x + direction * 0.42, 5, z, 1, 0.08, 0.08);
    part(trim, x + direction * 0.84, 4.94, z, 0.55, 0.12, 0.35);
    part(bulb, x + direction * 0.84, 4.86, z, 0.46, 0.05, 0.27);
  }
  // Give the long platform side of the hall its own rhythm of framed
  // frosted panels. The sills and pipes sit outside the existing masonry.
  const frosted = surface('Матовое стекло', '#bcae91', undefined, 0.18);
  part(stone, 2.57, 0.34, -21, 0.1, 0.68, 16);
  part(trim, 2.54, 3.79, -21, 0.17, 0.14, 16.22);
  for (const z of [-13.35, -28.65]) part(trim, 2.47, 1.88, z, 0.1, 3.76, 0.1);
  for (let i = 0; i < 5; i++) {
    const z = -15 - 3 * i;
    part(trim, 2.56, 2.01, z, 0.08, 1.9, 1.92);
    part(i === 2 ? dark : frosted, 2.51, 2.01, z, 1.78, 1.76, 0, Math.PI / 2);
    for (const dz of [-0.3, 0.3]) part(trim, 2.5, 2.01, z + dz, 0.035, 1.78, 0.045);
    part(trim, 2.5, 2.46, z, 0.035, 0.05, 1.81);
    part(stone, 2.48, 1.03, z, 0.27, 0.1, 2.06);
  }
  // Continue the station wing up to the street facade and shelter the exit.
  part(cream, 17.32, 2.6, -25.01, 7.6, 5.2, 8.02);
  obstacles.push({ x: 17.32, z: -25.01, w: 7.6, d: 8.02 });
  part(stone, 17.32, 0.36, -29.05, 7.6, 0.72, 0.11);
  part(trim, 17.32, 5.23, -25.01, 7.86, 0.15, 8.22);
  for (const x of [14.8, 17.32, 19.84]) {
    part(trim, x, 2.36, -29.06, 1.72, 2.45, 0.09);
    part(x === 17.32 ? dark : frosted, x, 2.36, -29.12, 1.6, 2.33, 0);
    part(trim, x, 2.36, -29.14, 0.05, 2.34, 0.04);
    part(trim, x, 2.97, -29.14, 1.61, 0.05, 0.04);
    part(stone, x, 1.1, -29.13, 1.82, 0.1, 0.27);
  }
  part(trim, 7.5, 3.51, -29.86, 5.1, 0.16, 1.77);
  part(bulb, 7.5, 3.42, -30, 1.6, 0.025, 0.12);
  // A pedestrian square leads to a crosswalk and a sheltered bus stop.
  part(paving, 11, -0.68, -44.5, 17, 1.4, 31);
  part(grass, 42, -0.74, -93, 79, 1.12, 126);
  part(grass, 55, -0.85, 50, 12, 1.22, 160);
  part(road, 24, -0.34, -87, 9, 0.48, 122);
  part(paving, 30.5, -0.24, -87, 4, 0.54, 122);
  for (let z = -142; z < -28; z += 7) if (Math.abs(z + 44) > 4) part(stone, 24, -0.095, z, 0.1, 0.01, 3);
  for (let x = 20; x < 28.5; x += 1.05) part(stone, x, -0.094, -44, 0.52, 0.01, 3.2);
  for (const z of [-37, -51, -72, -98, -123]) lamp(29, z, -1);
  for (const z of [-34, -54]) {
    lamp(13.9, z, -1);
    obstacles.push({ x: 13.9, z, w: 0.24, d: 0.24 });
    const light = new PointLight('Свет на площади', new Vector3(13, 4.76, z), scene);
    light.diffuse.set(1, 0.77, 0.47);
    light.intensity = 29;
    light.range = 19;
    light.renderPriority = 4;
    light.parent = root;
  }
  for (const z of [-38, -50]) {
    for (const dz of [-0.75, 0.75]) part(trim, 4, 0.43, z + dz, 0.48, 0.8, 0.065);
    for (let i = 0; i < 4; i++) part(wood, 3.84 + i * 0.12, 0.48, z, 0.105, 0.05, 2.1);
    for (let i = 0; i < 3; i++) part(wood, 3.82, 0.63 + i * 0.11, z, 0.05, 0.092, 2.1);
    obstacles.push({ x: 4, z, w: 0.55, d: 2.1 });
  }
  for (let z = -60; z <= -30; z += 2) part(trim, 2.58, 0.53, z, 0.055, 1.06, 0.055);
  for (const y of [0.45, 1.02]) {
    part(trim, 2.58, y, -45, 0.05, 0.05, 30);
    part(trim, 11, y, -59.45, 16.8, 0.05, 0.05);
  }
  for (let x = 2.6; x < 19.6; x += 2.1) part(trim, x, 0.53, -59.45, 0.055, 1.06, 0.055);
  part(trim, 30.6, 2.65, -36, 2.7, 0.16, 6);
  part(bulb, 30.6, 2.55, -36, 0.16, 0.04, 2.1);
  part(wood, 31.3, 0.46, -36, 0.47, 0.1, 4.5);
  for (const z of [-38.7, -36, -33.3]) {
    part(trim, 31.65, 1.32, z, 0.09, 2.64, 0.09);
    part(trim, 31.3, 0.24, z, 0.08, 0.48, 0.08);
  }
  part(stone, 31.65, 1.1, -36, 0.04, 1.88, 5.4);
  for (const z of [-73, -97, -118]) {
    part(trim, 27.2, 0.42, z, 1.75, 0.63, 4.2);
    part(dark, 27.2, 1, z, 1.57, 0.64, 2.45);
    part(trim, 27.2, 1.35, z, 1.59, 0.06, 2.49);
    for (const dz of [-1.34, 1.34]) part(dark, 27.2, 0.15, z + dz, 1.79, 0.5, 0.53);
  }
  finish(root);

  const variants = towns.map((name, index) => {
    const town = new TransformNode('Кварталы · ' + name, scene);
    town.parent = root;
    const forest = index === 1;
    const finishes = [brick, cream, stone];
    function tree(x: number, z: number, height: number) {
      const pine = forest && Math.floor(x + z) % 3 !== 0;
      for (const yaw of [0, Math.PI / 2])
        part(leaves[pine ? 1 : 0], x, height / 2 - 0.4, z, height * (pine ? 0.72 : 0.94), height, 0, yaw);
    }
    function house(x: number, z: number, w: number, d: number, floors: number, seed: number) {
      const h = floors * 3 + 0.6;
      const wall = forest && floors <= 2 ? wood : finishes[(index + seed) % 3];
      part(wall, x, h / 2 - 0.7, z, w, h + 1.4, d);
      part(trim, x, h, z, w + 0.38, 0.22, d + 0.38);
      part(stone, x + w * 0.24, h + 0.43, z, 1.3, 0.86, 1.2);
      for (const angle of [0, Math.PI / 2, Math.PI]) {
        const width = angle === Math.PI / 2 ? d : w;
        const depth = angle === Math.PI / 2 ? w : d;
        const count = Math.floor(width / 3);
        const c = Math.cos(angle),
          s = Math.sin(angle);
        function face(m: PBRMaterial, u: number, y: number, offset: number, a: number, b: number, thickness = 0) {
          const r = depth / 2 + offset;
          part(m, x + c * u - s * r, y, z - s * u - c * r, a, b, thickness, angle);
        }
        for (let floor = 0; floor < floors; floor++)
          for (let col = 0; col < count; col++) {
            const u = ((col + 0.5) / count - 0.5) * width;
            const k = Math.abs(
              Math.imul(seed + 13, 7349) + floor * 997 + col * 557 + floor * col * 101 + Math.round(angle * 283)
            );
            if (!floor && col === Math.floor(count / 2)) {
              face(trim, u, 1.13, 0.025, 1.47, 2.35);
              face(stone, u, 2.44, 0.45, 2.2, 0.12, 1.15);
              face(bulb, u, 2.32, 0.05, 0.28, 0.06);
            } else {
              const y = 1.75 + floor * 3;
              face(k % 13 < 4 ? lit[k % 3] : dark, u, y, 0.025, 1.45, 1.55);
              face(trim, u, y, 0.04, 0.065, 1.56);
              if (floor && col % 4 === 1 && !forest) {
                face(trim, u, y - 0.58, 0.34, 1.87, 0.75, 0.78);
              }
            }
          }
      }
    }
    // The end of the square has a clear landmark straight ahead. Behind
    // the station the blocks sit beyond the river quay and platform stairs.
    const levels = [
      [5, 4, 6, 3],
      [2, 3, 2, 2],
      [4, 3, 5, 4]
    ][index];
    house(11, -78 - index * 6, 15, 13, levels[0], 0);
    for (let i = 0; i < 5; i++) {
      if (i < 2) house(11, -107 - i * 24, 14, 16, levels[(i + 1) % 4], i + 2);
      house(42, -20 - i * 28, 13, 21, levels[(i + 2) % 4], i + 1);
      tree(34, -27 - i * 26, 7 + ((i + index) % 4));
    }
    for (let i = 0; i < 8; i++) {
      house(62, -130 + i * 33, 15, 25, levels[i % 4] + 1, i + 3);
      tree(51, -125 + i * 33, 9 + (i % 3));
    }
    for (const [x, z] of [
      [17, -36],
      [17, -51],
      [7, -65],
      [18, -66],
      [32, -47],
      [34, -54],
      [34, -66],
      [34, -83]
    ])
      tree(x, z, forest ? 11 : 7);
    finish(town);
    return town;
  });
  const meshes = root.getChildMeshes();
  for (const light of scene.lights)
    if (light.parent === root && light instanceof PointLight) light.includedOnlyMeshes = meshes;
  root.setEnabled(false);
  return {
    active: () => root.isEnabled(),
    show(name: string) {
      const index = towns.indexOf(name);
      root.setEnabled(index >= 0);
      variants.forEach((node, i) => node.setEnabled(i === index));
    },
    blocks(x: number, z: number) {
      return (
        root.isEnabled() &&
        obstacles.some((o) => Math.abs(x - o.x) < o.w / 2 + 0.17 && Math.abs(z - o.z) < o.d / 2 + 0.17)
      );
    }
  };
}
