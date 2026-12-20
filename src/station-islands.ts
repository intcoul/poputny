import { railBallast } from './rail-ballast.ts';
import { Color3, DynamicTexture, Mesh, PBRMaterial, Scene, Texture, TransformNode, Vector3, VertexData } from '@babylonjs/core';
import { trackX } from './station-walk.ts';
import type { Obstacle } from './world-builders';

export function createIslands(scene: Scene, station: TransformNode) {
  const root = new TransformNode('Островные платформы и запасной путь', scene);
  root.parent = station;
  const obstacles: Obstacle[] = [];
  function block(x: number, z: number, width: number, depth: number) {
    obstacles.push({ left: x - width / 2, right: x + width / 2, near: z - depth / 2, far: z + depth / 2 });
  }
  function surface(name: string, hex: string, map?: string) {
    const m = new PBRMaterial(name, scene);
    m.albedoColor = Color3.FromHexString(hex).toLinearSpace();
    m.roughness = 0.84;
    m.metallic = 0;
    if (map) {
      const color = new Texture(`/textures/${map}-albedo.jpg`, scene);
      color.anisotropicFilteringLevel = 8;
      m.albedoTexture = color;
      const normal = new Texture(`/textures/${map}-normal.jpg`, scene);
      normal.gammaSpace = false;
      normal.level = 0.32;
      m.bumpTexture = normal;
    }
    return m;
  }
  const paving = surface('Старая плитка островных платформ', '#bbbcb6', 'paving');
  const concrete = surface('Бетон платформ и шпал', '#92928a', 'wall');
  const edge = surface('Светлая кромка', '#d1cdbb');
  const yellow = surface('Выцветшая охра', '#dbb455');
  const steel = surface('Крашеные опоры', '#445353');
  const rust = surface('Окисленная сталь', '#654733');
  const rail = surface('Головка рельса', '#999a94');
  rail.metallic = 0.5;
  rail.roughness = 0.42;
  const wood = surface('Доски скамьи', '#956647', 'wood');
  const gravel = railBallast(scene, 'Щебень запасного пути');
  const barriers = surface('Ограждения занятого пути', '#d1ab55');
  const light = surface('Молочное стекло светильника', '#fff0cc');
  light.emissiveColor.set(0.87, 0.69, 0.39);

  // Build one mesh per finish, including the hundreds of repeated rail fasteners.
  const cube = VertexData.CreateBox({ size: 1 });
  const batches = new Map<PBRMaterial, { positions: number[]; normals: number[]; indices: number[]; uvs: number[]; colors: number[] }>();
  const lamps = [-6, 9, 28, 44, 59];
  function box(m: PBRMaterial, x: number, y: number, z: number, w: number, h: number, d: number, print = false, across = false) {
    let data = batches.get(m);
    if (!data) {
      data = { positions: [], normals: [], indices: [], uvs: [], colors: [] };
      batches.set(m, data);
    }
    const offset = data.positions.length / 3;
    for (const index of cube.indices!) data.indices.push(offset + index);
    for (let i = 0; i < cube.positions!.length; i += 3) {
      const px = x + w * cube.positions![i], py = y + h * cube.positions![i + 1], pz = z + d * cube.positions![i + 2];
      const nx = cube.normals![i], ny = cube.normals![i + 1], nz = cube.normals![i + 2];
      data.positions.push(px, py, pz);
      data.normals.push(nx, ny, nz);
      if (print) {
        // Separate outward-facing UVs keep both sides legible.
        const face = across ? nx : nz;
        if (!face) data.uvs.push(0, 0);
        else data.uvs.push(0.5 + (across ? (pz - z) / d : -(px - x) / w) * face, 0.5 + (py - y) / h);
      } else data.uvs.push((nx ? pz : px) / 2, (ny ? pz : py) / 2);
      // Bake the warm pools into the paving so distant lamps never compete
      // with the limited set of real lights inside the train.
      const lateral = Math.min(Math.abs(px + 10.5), Math.abs(px + 22.5));
      let glow = 0;
      if (lateral < 7 && m !== light && !print) {
        for (const lz of lamps) glow += Math.exp(-((pz - lz) ** 2 + lateral ** 2) / 12);
      }
      data.colors.push(1 + 2.6 * glow, 1 + 1.8 * glow, 1 + glow, 1);
    }
  }

  function numberPlate(number: number) {
    const m = surface('Номер платформы ' + number, '#ffffff');
    const texture = new DynamicTexture('Эмалированная цифра ' + number, 128, scene, true);
    const ctx = texture.getContext() as CanvasRenderingContext2D;
    ctx.fillStyle = '#1c393f';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = '#ede5ce';
    ctx.lineWidth = 2;
    ctx.strokeRect(5, 5, 118, 118);
    ctx.fillStyle = '#ede5ce';
    ctx.textAlign = 'center';
    ctx.font = 'bold 102px sans-serif';
    ctx.fillText(String(number), 64, 100);
    texture.update();
    m.albedoTexture = m.emissiveTexture = texture;
    m.emissiveColor.set(0.17, 0.15, 0.12);
    return m;
  }

  for (const [number, x, side] of [[2, -10.5, -1], [3, -22.5, 1]]) {
    const plate = numberPlate(number);
    const trackEdge = x + side * 3.8;
    function slab(cx: number, width: number, near: number, far: number) {
      box(concrete, cx, -0.57, (near + far) / 2, width, 1.14, far - near);
      for (let z = near; z < far; z += 2) {
        const length = Math.min(2, far - z);
        const strips = Math.ceil(width / 2);
        for (let i = 0; i < strips; i++) {
          const stripX = cx - width / 2 + (i + 0.5) * width / strips;
          box(paving, stripX, 0.0175, z + length / 2, width / strips, 0.035, length);
        }
      }
    }
    const start = number === 3 ? -20 : -12;
    slab(x, 7.6, start, 13);
    for (const s of [-1, 1]) slab(x + s * 2.7, 2.2, 13, 24);
    slab(x, 7.6, 24, 60);
    slab(x - side * 0.8, 6, 60, 65);
    slab(x, 7.6, 65, 70);
    for (const s of [-1, 1]) {
      for (let z = start; z < 70; z++) {
        if (s === side && z >= 60 && z < 65) continue;
        box(edge, x + s * 3.67, 0.024, z + 0.5, 0.26, 0.038, 0.982);
        box(yellow, x + s * 3.12, 0.039, z + 0.5, 0.12, 0.006, 1);
      }
    }
    const stairX = trackEdge - side * 0.8;
    for (const px of [trackEdge, trackEdge - side * 1.6]) box(barriers, px, 0.54, 60, 0.055, 1.04, 0.055);
    for (const y of [0.55, 1.04]) box(barriers, stairX, y, 60, 1.65, 0.05, 0.06);
    for (let i = 0; i < 6; i++) {
      const top = 0.035 - (i + 1) * 0.155;
      box(concrete, stairX, (top - 1.12) / 2, 60.25 + i * 0.5, 1.6, top + 1.12, 0.5);
      box(edge, stairX, top + 0.002, 60.48 + i * 0.5, 1.6, 0.004, 0.04);
    }
    box(concrete, stairX, -1.0, 64, 1.6, 0.2, 2);
    for (const z of [60, 61.6, 63.3, 65]) box(steel, trackEdge - side * 1.64, 0.51, z, 0.045, 1, 0.045);
    for (const y of [0.52, 1]) box(steel, trackEdge - side * 1.64, y, 62.5, 0.05, 0.05, 5.04);
    box(steel, stairX, 1, 65, 1.66, 0.05, 0.05);
    box(steel, trackEdge, 0.51, 65, 0.045, 1, 0.045);

    for (const z of lamps) {
      box(steel, x, 2.18, z, 0.11, 4.3, 0.11);
      box(steel, x, 0.31, z, 0.24, 0.56, 0.24);
      box(steel, x, 4.3, z, 2.2, 0.09, 0.08);
      for (const s of [-1, 1]) {
        box(steel, x + s * 1.08, 4.25, z, 0.36, 0.12, 0.74);
        box(light, x + s * 1.08, 4.17, z, 0.31, 0.07, 0.68);
      }
      block(x, z, 0.24, 0.24);
      if (z === 9 || z === 28 || z === 59) {
        const across = z === 28;
        box(steel, x + 0.42, 3.23, z, 0.84, 0.04, 0.04);
        box(plate, x + 0.72, 2.87, z, across ? 0.055 : 0.7, 0.7, across ? 0.7 : 0.055, true, across);
      }
    }
    for (const z of [-2, 32, 48]) {
      const facing = z === 32 ? side : -side;
      for (let i = 0; i < 4; i++) box(wood, x + (i - 1.5) * 0.13, 0.49, z, 0.119, 0.048, 2.12);
      for (let i = 0; i < 3; i++) box(wood, x - facing * 0.25, 0.68 + i * 0.13, z, 0.04, 0.115, 2.12);
      // Keep each bench's slats pickable as a single object with its own seat.
      const bench = finishBatch(wood);
      bench.isPickable = true;
      bench.metadata = {
        interaction: 'bench', label: 'Сесть на скамью',
        islandSeat: { position: new Vector3(x, 1.24, z), target: new Vector3(x + facing * 4, 1.35, z) }
      };
      for (const s of [-1, 1]) {
        box(steel, x, 0.25, z + s * 0.82, 0.19, 0.45, 0.09);
        box(steel, x, 0.445, z + s * 0.82, 0.54, 0.05, 0.08);
        box(steel, x - facing * 0.28, 0.7, z + s * 0.82, 0.045, 0.56, 0.055);
      }
      block(x, z, 0.6, 2.12);
    }
  }

  const track = trackX[2];
  box(gravel, track, -1.05, 29, 4.4, 0.26, 146);
  for (let i = 0; i < 222; i++) {
    const z = -43 + i * 0.65;
    box(concrete, track, -0.9, z, 2.62, 0.092, 0.22);
    for (const s of [-1, 1]) box(rust, track + s * 0.78, -0.842, z, 0.29, 0.035, 0.15);
  }
  for (const s of [-1, 1]) {
    const x = track + s * 0.78;
    box(rust, x, -0.825, 29, 0.145, 0.026, 144);
    box(rust, x, -0.797, 29, 0.024, 0.06, 144);
    box(rail, x, -0.765, 29, 0.073, 0.03, 144);
  }
  for (const z of [-42, -9, 31, 66, 100]) {
    for (const s of [-1, 1]) {
      const x = track + s * 2.55;
      box(steel, x, 2.84, z, 0.115, 7.68, 0.115);
      box(steel, x, 6.68, z, 0.14, 0.14, 0.14);
      block(x, z, 0.15, 0.15);
    }
    box(steel, track, 6.7, z, 5.22, 0.12, 0.12);
    box(steel, track, 6.25, z, 0.04, 0.9, 0.04);
  }
  for (const y of [5.8, 6.38]) box(steel, track, y, 29, 0.018, 0.018, 142);
  for (let z = -36; z < 98; z += 10) box(steel, track, 6.09, z, 0.012, 0.58, 0.012);

  function finishBatch(material: PBRMaterial) {
    const batch = batches.get(material)!;
    batches.delete(material);
    const mesh = new Mesh(material.name, scene);
    const vertices = new VertexData();
    Object.assign(vertices, batch);
    vertices.applyToMesh(mesh);
    mesh.material = material;
    mesh.parent = root;
    mesh.isPickable = false;
    mesh.receiveShadows = true;
    return mesh;
  }
  const gates = finishBatch(barriers);
  for (const material of batches.keys()) finishBatch(material);
  return { obstacles, gates };
}
