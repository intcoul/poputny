import { Color3, Mesh, PBRMaterial, Scene, Texture, TransformNode, VertexData } from '@babylonjs/core';

type GeometryBatch = { positions: number[]; normals: number[]; uvs: number[]; indices: number[] };

export function addCityDistance(scene: Scene, taxi: TransformNode) {
  function material(name: string, color: string, roughness = 0.9, metallic = 0) {
    const surface = new PBRMaterial(name, scene);
    surface.albedoColor = Color3.FromHexString(color).toLinearSpace();
    surface.roughness = roughness;
    surface.metallic = metallic;
    surface.environmentIntensity = 0.6;
    surface.maxSimultaneousLights = 2;
    return surface;
  }

  const facades = [
    material('Дальний город · светлая штукатурка', '#bcb8a9'),
    material('Дальний город · кирпич', '#947e70'),
    material('Дальний город · серые панели', '#a4aba7'),
    material('Дальний город · светлые панели', '#c4c2b5')
  ];
  const frames = material('Дальний город · оконные рамы', '#c3c5bd', 0.75);
  const roofs = material('Дальний город · кровля', '#566464', 0.85, 0.15);
  const concrete = material('Дальний город · бетон', '#818a86');
  const glass = material('Дальний город · оконное стекло', '#283c46', 0.3, 0.3);
  const curtains = material('Дальний город · свет за шторами', '#ad9975');
  curtains.emissiveColor = new Color3(0.32, 0.21, 0.085);
  const amberRooms = material('Дальний город · янтарный свет квартир', '#d6aa72');
  amberRooms.emissiveColor.set(0.54, 0.28, 0.09);
  const coolRooms = material('Дальний город · холодный свет квартир', '#a5c0bd');
  coolRooms.emissiveColor.set(0.17, 0.30, 0.32);
  const dimRooms = material('Дальний город · приглушённый свет квартир', '#917c68');
  dimRooms.emissiveColor.set(0.13, 0.08, 0.045);
  const roomLights = [curtains, amberRooms, coolRooms, dimRooms];
  const facadeShades = facades.flatMap(facade => [0.005, 0.015, 0.035].map((glow, index) => {
    const shade = facade.clone(`${facade.name} · освещённость ${index}`)!;
    shade.emissiveColor.set(glow, glow * 0.9, glow * 0.8);
    return shade;
  }));
  const towerGlass = material('Высотный силуэт · тёмное стекло', '#263839', 0.24, 0.42);
  const towerFrames = material('Высотный силуэт · переплёты фасада', '#859592', 0.42, 0.65);
  const officeLight = material('Высотный силуэт · свет офисов', '#afc6be');
  officeLight.emissiveColor.set(0.30, 0.42, 0.37);
  const crownLight = material('Высотный силуэт · янтарные вершины', '#be9866');
  crownLight.emissiveColor.set(0.66, 0.33, 0.10);
  const paving = material('Дальний город · дворовые проезды', '#656c66');
  const ground = material('Дальний город · газоны', '#8c9780');
  const groundTexture = new Texture('/textures/ground-albedo.jpg', scene);
  groundTexture.uScale = 0.12;
  groundTexture.vScale = 0.12;
  ground.albedoTexture = groundTexture;
  const blocks: TransformNode[] = [];

  for (let blockIndex = 0; blockIndex < 4; blockIndex++) {
    const block = new TransformNode(`Дальний городской квартал ${blockIndex}`, scene);
    block.parent = taxi;
    block.position.z = -240 + blockIndex * 240;
    blocks.push(block);
    const batches = new Map<PBRMaterial, GeometryBatch>();

    function append(surface: PBRMaterial, positions: number[], normals: number[], uvs: number[], indices: number[]) {
      let batch = batches.get(surface);
      if (!batch) {
        batch = { positions: [], normals: [], uvs: [], indices: [] };
        batches.set(surface, batch);
      }
      const offset = batch.positions.length / 3;
      batch.positions.push(...positions);
      batch.normals.push(...normals);
      batch.uvs.push(...uvs);
      batch.indices.push(...indices.map(index => index + offset));
    }

    function box(surface: PBRMaterial, width: number, height: number, depth: number, x: number, y: number, z: number, rotation = 0) {
      // The backdrop streets must not cover the lower railway ballast on either approach.
      if (surface === ground || surface === paving) {
        // The train scenery already supplies the parallel street and its first row of houses.
        // At the terminus the city faces backwards. Its lawn must also clear
        // the first stairwell (city x = 53 - [4, 7.2]) below the platform.
        const [left, right] = blockIndex <= 1 ? [45, 131] : [-342, -263];
        const lo = x - width / 2, hi = x + width / 2;
        if (lo < right - 1e-6 && hi > left + 1e-6) {
          if (lo < left) box(surface, left - lo, height, depth, (lo + left) / 2, y, z);
          if (hi > right) box(surface, hi - right, height, depth, (hi + right) / 2, y, z);
          return;
        }
        // Exposed cut edges meet the lower railway terrain, including the
        // narrow strips of paving which sit slightly above the grass.
        const bottom = surface === ground ? -1.3 : -0.32;
        const top = y + height / 2;
        y = (top + bottom) / 2;
        height = top - bottom;
      }
      const data = VertexData.CreateBox({ width, height, depth });
      const positions = Array.from(data.positions!);
      const normals = Array.from(data.normals!);
      const uvs = Array.from(data.uvs!);
      const cosine = Math.cos(rotation);
      const sine = Math.sin(rotation);
      for (let vertex = 0; vertex < positions.length; vertex += 3) {
        const localX = positions[vertex];
        const localY = positions[vertex + 1];
        positions[vertex] = localX * cosine - localY * sine + x;
        positions[vertex + 1] = localX * sine + localY * cosine + y;
        positions[vertex + 2] += z;
        const normalX = normals[vertex];
        const normalY = normals[vertex + 1];
        normals[vertex] = normalX * cosine - normalY * sine;
        normals[vertex + 1] = normalX * sine + normalY * cosine;
        if (surface === ground) {
          uvs[vertex / 3 * 2] = positions[vertex];
          uvs[vertex / 3 * 2 + 1] = positions[vertex + 2];
        }
      }
      append(surface, positions, normals, uvs, Array.from(data.indices!));
    }

    function window(surface: PBRMaterial, x: number, y: number, z: number, width: number, height: number, axis: 'x' | 'z', direction: number) {
      const positions: number[] = [];
      const normals: number[] = [];
      for (const [horizontal, vertical] of [[-1, -1], [-1, 1], [1, 1], [1, -1]]) {
        positions.push(x + (axis === 'z' ? horizontal * width / 2 : 0), y + vertical * height / 2, z + (axis === 'x' ? horizontal * width / 2 : 0));
        normals.push(axis === 'x' ? direction : 0, 0, axis === 'z' ? direction : 0);
      }
      const clockwise = axis === 'x' ? direction < 0 : direction > 0;
      append(surface, positions, normals, [0, 0, 0, 1, 1, 1, 1, 0], clockwise ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]);
    }

    for (const side of [-1, 1]) {
      if (blockIndex === 3 && side === -1) {
        box(ground, 320, 0.08, 150, -170, -0.32, -45);
        box(ground, 200, 0.08, 90, -110, -0.32, 75);
      } else box(ground, 320, 0.08, 240, side * 170, -0.32, 0);
      for (const streetZ of [-115, 4, 115]) {
        if (blockIndex === 3 && side === -1 && streetZ === 115) {
          box(paving, 200, 0.015, 8, -110, -0.145, streetZ);
        } else box(paving, 310, 0.015, 8, side * 175, -0.145, streetZ);
      }
      for (let layer = 0; layer < 3; layer++) {
        const distance = (side > 0 && blockIndex <= 1 ? [154, 189, 245] : [65, 145, 245])[layer];
        const shortenedStreet = blockIndex === 3 && side === -1 && layer === 2;
        box(paving, 7, 0.015, shortenedStreet ? 150 : 240, side * (distance - 18), -0.145, shortenedStreet ? -45 : 0);
        for (let row = 0; row < 4; row++) {
          const variant = blockIndex * 7 + row * 3 + layer * 5 + (side > 0 ? 2 : 0);
          const x = side * (distance + variant % 3 * 7);
          const z = -88 + row * 58 + variant % 3 * 4;
          const floors = layer === 0 ? 4 + variant % 5 : 7 + variant % 10;
          const height = floors * 2.9;
          const width = 13 + variant % 3 * 4;
          const depth = 17 + variant % 4 * 4;
          const streetZ = block.position.z + z;
          if (Math.abs(x) < width / 2 + 12 || Math.abs(x + 258) < width / 2 + 12 || Math.abs(streetZ - 238) < depth / 2 + 12) continue;
          if (x + width / 2 > -290 && x - width / 2 < -210 && streetZ + depth / 2 > 510 && streetZ - depth / 2 < 640) continue;
          const facade = facadeShades[(variant * 7 + blockIndex * 3) % facadeShades.length];
          if (layer === 0) {
            box(roofs, 0.08, 3.0, 0.08, side * (distance - 18), 1.5, z + 17);
            box(curtains, 0.34, 0.08, 0.22, side * (distance - 18), 3.0, z + 17);
          }
          box(facade, width, height, depth, x, height / 2, z);
          box(concrete, width + 0.35, 0.55, depth + 0.35, x, 0.275, z);
          box(frames, width + 0.45, 0.30, depth + 0.45, x, height - 0.12, z);
          if (layer === 0 && variant % 3 === 0) {
            const rise = width * 0.17;
            const slopeLength = Math.hypot(width / 2 + 0.25, rise);
            const slopeAngle = Math.atan2(rise, width / 2 + 0.25);
            for (const edge of [-1, 1]) box(roofs, slopeLength, 0.18, depth + 0.7, x + edge * width / 4, height + rise / 2, z, -edge * slopeAngle);
            for (const end of [-1, 1]) {
              const faceZ = z + end * depth / 2;
              const positions = [x - width / 2, height, faceZ, x + width / 2, height, faceZ, x, height + rise, faceZ];
              append(facade, positions, [0, 0, end, 0, 0, end, 0, 0, end], [0, 0, 1, 0, 0.5, 1], end < 0 ? [0, 1, 2] : [0, 2, 1]);
            }
            box(roofs, 0.8, 2.1, 0.8, x - width * 0.2, height + rise * 0.7 + 0.8, z + depth * 0.22);
          } else {
            box(roofs, width - 0.3, 0.16, depth - 0.3, x, height + 0.06, z);
            box(concrete, width * 0.34, 1.75, depth * 0.22, x + width * 0.15, height + 0.875, z - depth * 0.15);
            box(roofs, width * 0.36, 0.14, depth * 0.24, x + width * 0.15, height + 1.82, z - depth * 0.15);
          }
          for (let floor = 0; floor < floors; floor++) {
            const y = 1.7 + floor * 2.9;
            if (floor > 0 && floor % 3 === 0) box(concrete, width + 0.12, 0.10, depth + 0.12, x, y - 1.25, z);
            for (let column = 0; column < Math.floor(depth / 3.4); column++) {
              const windowZ = z - depth / 2 + 2.0 + column * 3.4;
              const pane = (floor * 5 + column + variant) % 7 < 2 ? roomLights[(floor + column + variant) % roomLights.length] : glass;
              window(frames, x - side * (width / 2 + 0.02), y, windowZ, 1.6, 1.8, 'x', -side);
              window(pane, x - side * (width / 2 + 0.035), y, windowZ, 1.34, 1.56, 'x', -side);
              window(frames, x - side * (width / 2 + 0.045), y, windowZ, 0.07, 1.56, 'x', -side);
            }
            for (let column = 0; column < Math.floor(width / 3.4); column++) {
              const windowX = x - width / 2 + 2.0 + column * 3.4;
              const pane = (floor * 3 + column + variant) % 8 < 2 ? roomLights[(floor * 2 + column + variant) % roomLights.length] : glass;
              window(frames, windowX, y, z - depth / 2 - 0.02, 1.6, 1.8, 'z', -1);
              window(pane, windowX, y, z - depth / 2 - 0.035, 1.34, 1.56, 'z', -1);
              window(frames, windowX, y, z - depth / 2 - 0.045, 0.07, 1.56, 'z', -1);
            }
          }
          if (variant % 3 === 1) {
            for (let floor = 1; floor < floors; floor++) {
              const y = floor * 2.9 + 0.35;
              const balconyX = x - side * (width / 2 + 0.5);
              box(concrete, 1.25, 0.16, 2.6, balconyX, y, z + 1.5);
              box(facade, 0.12, 0.95, 2.6, balconyX - side * 0.56, y + 0.52, z + 1.5);
              for (const end of [-1, 1]) box(facade, 1.2, 0.95, 0.12, balconyX, y + 0.52, z + 1.5 + end * 1.24);
            }
          }
        }
      }
    }
    if (blockIndex === 2) {
      const towers = [
        { x: -410, z: -90, width: 28, depth: 34, floors: 32, setback: 0 },
        { x: -445, z: -30, width: 34, depth: 30, floors: 48, setback: 1 },
        { x: -390, z: 40, width: 29, depth: 38, floors: 40, setback: 2 },
        { x: -475, z: 100, width: 40, depth: 32, floors: 36, setback: 1 }
      ];
      for (const [towerIndex, tower] of towers.entries()) {
        const height = tower.floors * 3.4;
        box(concrete, tower.width + 12, 7, tower.depth + 10, tower.x, 3.5, tower.z);
        for (let floor = 0; floor < tower.floors; floor++) {
          const taper = tower.setback === 0 ? 1 : 1 - Math.floor(floor / 12) * 0.075;
          const width = tower.width * taper;
          const depth = tower.depth * taper;
          const y = 7 + floor * 3.4;
          const offsetX = tower.setback === 2 ? floor * 0.17 : 0;
          box(towerGlass, width, 3.35, depth, tower.x + offsetX, y + 1.675, tower.z);
          box(towerFrames, width + 0.10, 0.08, depth + 0.10, tower.x + offsetX, y, tower.z);
          for (const side of [-1, 1]) {
            for (let column = 0; column < 7; column++) {
              const occupied = (floor * 19 + column * 11 + towerIndex * 7) % 17 < 6;
              if (!occupied) continue;
              const panel = (floor + column * 3) % 9 === 0 ? curtains : officeLight;
              window(panel, tower.x + offsetX + side * (width / 2 + 0.02), y + 1.8, tower.z - depth * 0.41 + column * depth * 0.135, depth * 0.10, 2.15, 'x', side);
              window(panel, tower.x + offsetX - width * 0.41 + column * width * 0.135, y + 1.8, tower.z + side * (depth / 2 + 0.02), width * 0.10, 2.15, 'z', side);
            }
          }
        }
        const topScale = tower.setback === 0 ? 1 : 1 - Math.floor((tower.floors - 1) / 12) * 0.075;
        const topX = tower.x + (tower.setback === 2 ? (tower.floors - 1) * 0.17 : 0);
        box(towerFrames, tower.width * topScale, 2.1, tower.depth * topScale, topX, height + 8.05, tower.z);
        box(towerIndex === 1 ? crownLight : officeLight, tower.width * topScale + 0.12, 0.20, tower.depth * topScale + 0.12, topX, height + 9.2, tower.z);
        if (towerIndex === 1) {
          box(towerFrames, 0.28, 11, 0.28, topX, height + 14.7, tower.z);
          box(crownLight, 0.5, 0.5, 0.5, topX, height + 20.3, tower.z);
        }
      }
    }
    for (const [surface, batch] of batches) {
      const mesh = new Mesh(surface.name, scene);
      const data = new VertexData();
      data.positions = batch.positions;
      data.normals = batch.normals;
      data.uvs = batch.uvs;
      data.indices = batch.indices;
      data.applyToMesh(mesh);
      mesh.material = surface;
      mesh.parent = block;
      mesh.isPickable = false;
      mesh.metadata = { distantCity: true };
    }
  }

  return {
    setCoastal(coastal: boolean) {
      // The last backdrop block extends past the city pavement onto the sand.
      // Keep it on the inland route only, even before the shore comes into view.
      blocks[3].setEnabled(!coastal);
    },
    update(seconds: number, moving: boolean) {
      if (!moving) return;
      const distance = Math.min(seconds, 0.1) * 9;
      for (const block of blocks) {
        block.position.z -= distance;
        if (block.position.z < -360) block.position.z += 960;
      }
    }
  };
}
