import { PassingGlass } from './passing-glass.ts';
import { drawnCurtain } from './coach-profile.ts';
import { Color3, Mesh, PBRMaterial, type Scene, type TransformNode, VertexData } from '@babylonjs/core';

// Bake the small pools of lamplight into the furniture. All 21 compartments
// share one draw call and never borrow a light from the player's carriage.
export function createPassingInteriors(scene: Scene, root: TransformNode) {
  const paint = (hex: string) => Color3.FromHexString(hex).toLinearSpace();
  const cube = VertexData.CreateBox({ size: 1 });
  const round = VertexData.CreateCylinder({ diameter: 1, height: 1, tessellation: 12 });
  const fruit = VertexData.CreateSphere({ diameter: 1, segments: 5 });
  const apple = paint('#ad4627'), tea = paint('#3d2616'), steel = paint('#a7ada9');
  const positions: number[] = [], normals: number[] = [], indices: number[] = [], colors: number[] = [];
  const wall = paint('#d7c7a9'), wood = paint('#a37450'), trim = paint('#554337');
  const seat = paint('#536566'), linen = paint('#eee5d4'), shade = paint('#b59b76');
  const luggage = [paint('#464454'), paint('#754637'), paint('#384943')];
  const bulb = new Color3(1.3, 0.82, 0.38);

  const panels = [-1, 1].map(side => VertexData.CreateRibbon({
    pathArray: drawnCurtain(side), sideOrientation: Mesh.DOUBLESIDE
  }));

  function compartment(center: number, index: number, first: boolean) {
    // Sleeping compartments get only faint light from outside. A reading
    // lamp illuminates one berth without turning on the ceiling fixture.
    const mode = ['ceiling', 'off', 'reading', 'off', 'ceiling', 'off', 'reading', 'off', 'reading'][index % 9];
    const bright = mode === 'ceiling' ? 0.56 : 0;
    const drawn = [1, 3, 6].includes(index % 9);
    const open = index % 3 === 1;
    const lampSide = index % 2 ? 1 : -1;
    function part(color: Color3, x: number, y: number, z: number, w: number, h: number, d: number, shape = cube, yaw = 0) {
      const cos = Math.cos(yaw), sin = Math.sin(yaw);
      const base = positions.length / 3;
      for (const n of shape.indices!) indices.push(base + n);
      for (let i = 0; i < shape.positions!.length; i += 3) {
        const u = w * shape.positions![i], v = d * shape.positions![i + 2];
        const px = x + u * cos + v * sin, py = y + h * shape.positions![i + 1], pz = z + v * cos - u * sin;
        const nx = shape.normals![i] * cos + shape.normals![i + 2] * sin;
        const ny = shape.normals![i + 1], nz = shape.normals![i + 2] * cos - shape.normals![i] * sin;
        positions.push(px, py, center + pz);
        normals.push(nx, ny, nz);
        if (color === bulb) { colors.push(bulb.r, bulb.g, bulb.b, 1); continue; }
        const corridor = x > 0.59;
        const dx = (corridor ? 1.14 : -0.54) - px, dy = 2.48 - py;
        const distance2 = dx * dx + dy * dy + pz * pz;
        const facing = Math.max(0, (nx * dx + ny * dy - nz * pz) / Math.sqrt(distance2 + 0.01));
        let light = (corridor ? 0.34 : bright) * (0.24 + 1.72 * facing / (1 + distance2 * 0.52));
        if (mode === 'reading' && !corridor) {
          const r2 = (px + 1.22) ** 2 + (py - 1.38) ** 2 + (pz - lampSide * 1.05) ** 2;
          light += (py < 1.42 ? 0.85 : 0.27) / (1 + 2.1 * r2);
        }
        if (panels.includes(shape)) {
          // Light through linen reveals the pleats even from the platform.
          light += (0.05 + bright * 0.50) * (0.68 + 0.32 * nz);
        }
        colors.push(color.r * (0.014 + light), color.g * (0.021 + light * 0.71), color.b * (0.036 + light * 0.42), 1);
      }
    }

    part(trim, 0, 0.015, 0, 3.46, 0.03, 2.4);
    part(wall, 0, 2.58, 0, 3.46, 0.05, 2.4);
    part(mode === 'ceiling' ? bulb : shade, -0.52, 2.53, 0, 0.38, 0.05, 0.56);
    part(bulb, 1.16, 2.53, 0, 0.18, 0.04, 0.48);
    if (first) part(wall, -0.59, 1.29, -1.2, 2.29, 2.54, 0.05);
    part(wall, -0.59, 1.29, 1.2, 2.29, 2.54, 0.05);

    // Sliding door with a real opening into the continuous side corridor.
    for (const side of [-1, 1]) {
      part(wall, 0.54, 1.29, side * 0.81, 0.06, 2.54, 0.78);
      part(trim, 0.54, 1.08, side * 0.42, 0.09, 2.1, 0.04);
    }
    part(wall, 0.54, 2.34, 0, 0.06, 0.43, 0.84);
    const door = open ? 0.77 : 0;
    part(wood, 0.595, 0.54, door, 0.04, 1.04, 0.84);
    part(wood, 0.595, 2, door, 0.04, 0.25, 0.84);
    for (const side of [-1, 1]) part(wood, 0.595, 1.47, door + side * 0.37, 0.04, 0.82, 0.10);
    part(trim, 0.625, 1.04, door - 0.35, 0.025, 0.18, 0.025);
    if (!open && index % 2) part(shade, 0.598, 1.58, door, 0.01, 0.61, 0.64);
    part(wood, 1.63, 1.01, 0, 0.036, 0.036, 2.4);
    part(trim, 1.68, 1.01, 1.05, 0.12, 0.036, 0.036);
    part(trim, 0.63, 2.13, 0, 0.035, 0.044, 2.4);

    for (const side of [-1, 1]) {
      const z = side * 0.84;
      part(seat, -0.61, 0.46, z, 2.15, 0.18, 0.64);
      part(seat, -0.61, 0.78, side * 1.10, 2.15, 0.52, 0.12);
      part(wood, -0.61, 1.65, z, 2.15, 0.10, 0.64);
      part(linen, -0.61, 1.73, z, 2.11, 0.06, 0.62);
      part(linen, index % 2 ? -1.32 : 0.12, 1.82, z, 0.45, 0.12, 0.48);
      part(trim, -0.59, 1.86, side * 0.54, 1.05, 0.025, 0.025);
      for (const x of [-1.10, -0.08]) part(trim, x, 1.77, side * 0.54, 0.025, 0.20, 0.025);
      part(trim, -1.22, 1.43, side * 1.13, 0.21, 0.07, 0.10);
      part(mode === 'reading' && side === lampSide ? bulb : shade, -1.22, 1.38, side * 1.12, 0.19, 0.05, 0.10);
      if (side > 0 && index % 2) part(linen, -1.36, 0.61, z, 0.45, 0.12, 0.46);
      // Folded side curtains catch alternating bands of light at oblique angles.
      if (!drawn) for (let fold = 0; fold < 5; fold++) {
        part(fold % 2 ? shade : wall, -1.645 + (fold % 2) * 0.018, 1.50,
          side * (0.89 - fold * 0.031), 0.04, 1.18, 0.034);
      }
      if ((index + side) % 3) {
        part(luggage[(index + side + 3) % 3], -0.44, 1.92, z, 0.52, 0.32, 0.35);
        for (const x of [-0.61, -0.27]) part(wood, x, 1.92, z, 0.032, 0.33, 0.36);
      }
    }
    part(wood, -1.34, 0.84, 0, 0.78, 0.06, 0.84);
    // Fixed arrangements stay put when the camera turns or the game resumes.
    const layout = ['cup', 'empty', 'book', 'empty', 'flask', 'empty', 'pair', 'book', 'fruit', 'empty', 'cup', 'reading'][index % 12];
    const side = index % 2 ? -1 : 1;
    const offset = 0.14 + (index % 5) * 0.025;
    const cover = luggage[index % luggage.length];
    function mug(x: number, z: number, yaw: number, color: Color3) {
      part(color, x, 0.925, z, 0.085, 0.11, 0.085, round);
      part(tea, x, 0.981, z, 0.074, 0.002, 0.074, round);
      const handle = (r: number, y: number, h: number, d: number) =>
        part(color, x + r * Math.sin(yaw), y, z + r * Math.cos(yaw), 0.01, h, d, cube, yaw);
      handle(0.069, 0.93, 0.05, 0.01);
      for (const y of [0.905, 0.955]) handle(0.054, y, 0.01, 0.035);
    }
    if (['cup', 'pair', 'reading', 'flask'].includes(layout)) {
      mug(-1.14 - (index % 3) * 0.12, side * offset, index * 1.7, index % 2 ? linen : seat);
    }
    if (layout === 'pair') mug(-1.39, -side * 0.25, -0.4, linen);
    if (layout === 'book' || layout === 'reading') {
      const yaw = side * (0.12 + (index % 4) * 0.17);
      const x = index % 2 ? -1.36 : -1.17, z = -side * offset;
      for (const y of [0.872, 0.896]) part(cover, x, y, z, 0.23, 0.004, 0.16, cube, yaw);
      part(linen, x, 0.884, z, 0.225, 0.020, 0.155, cube, yaw);
    }
    if (layout === 'flask') {
      part(steel, -1.47, 1.00, -side * 0.20, 0.095, 0.26, 0.095, round);
      part(trim, -1.47, 1.15, -side * 0.20, 0.10, 0.05, 0.10, round);
    }
    if (layout === 'fruit') {
      for (const [x, z] of [[-1.24, side * offset], [-1.32, side * offset - 0.05]]) {
        part(apple, x, 0.907, z, 0.086, 0.075, 0.085, fruit);
        part(trim, x, 0.947, z, 0.004, 0.018, 0.004);
      }
    }
    if (drawn) for (const panel of panels) part(wall, -1.62, 0, 0, 1, 1, 1, panel);
    const drop = drawn ? 0.06 : [0.09, 0.14, 0.21, 0.99, 0.13, 0.40, 0.76, 0.27][index % 8];
    part(shade, -1.70, 2.04 - drop / 2, 0, 0.018, drop, 1.77);
    part(trim, -1.70, 2.04 - drop, 0, 0.026, 0.018, 1.77);
  }

  function finish() {
    const mesh = new Mesh('Купе и коридоры соседнего поезда', scene);
    const data = new VertexData();
    Object.assign(data, { positions, normals, indices, colors });
    data.applyToMesh(mesh);
    const material = new PBRMaterial('Ночное освещение соседних вагонов', scene);
    material.unlit = true;
    new PassingGlass(material, mesh);
    mesh.material = material;
    mesh.parent = root;
    mesh.isPickable = false;
  }
  return { compartment, finish };
}
