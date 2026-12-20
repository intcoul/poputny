import { stationPatina } from './station-patina';
import {
  Color3, DynamicTexture, Mesh, MeshBuilder, PBRMaterial, PointLight, Scene,
  TransformNode, Vector3, Vector4
} from '@babylonjs/core';

// Local station coordinates. The three shafts are open to the sky. Only the
// transverse passage has a ceiling, below the railway ballast.
export function createUnderpass(scene: Scene, station: TransformNode) {
  const root = new TransformNode('Подземный переход', scene);
  root.parent = station;
  const exits = [5.6, -10.5, -22.5];
  const floor = -4.5;
  const ceiling = -1.95;
  const lampColour = new Color3(1, 0.74, 0.49);

  function finish(name: string, colour: string, roughness = 0.8, metal = 0) {
    const m = new PBRMaterial(name, scene);
    m.albedoColor = Color3.FromHexString(colour).toLinearSpace();
    m.roughness = roughness;
    m.metallic = metal;
    m.maxSimultaneousLights = 6;
    return m;
  }

  // One repeating sheet of slightly mismatched glazed tiles, with recessed
  // grey joints. UVs below are measured in metres, including on stair walls.
  function tiles(name: string, colour: string, columns: number, rows: number, roughness: number) {
    const m = finish(name, colour, roughness);
    const texture = new DynamicTexture(name, 512, scene, true);
    const ctx = texture.getContext();
    ctx.fillStyle = '#9b9994';
    ctx.fillRect(0, 0, 512, 512);
    // Gloss varies slightly between tiles. The grout stays matte even
    // when a lamp catches the polished floor at a grazing angle.
    const gloss = new DynamicTexture(name + ' · глазурь', 512, scene, true);
    gloss.gammaSpace = false;
    const channels = gloss.getContext();
    channels.fillStyle = '#ffe600';
    channels.fillRect(0, 0, 512, 512);
    const w = 512 / columns, h = 512 / rows;
    for (let j = 0; j < rows; ++j) for (let i = 0; i < columns; ++i) {
      const shade = 231 + (i * 31 + j * 47 + i * j * 7) % 22;
      const grain = Math.round(255 * (roughness + (shade - 241) * 0.004));
      channels.fillStyle = `rgb(255,${grain},0)`;
      channels.fillRect(i * w + 1, j * h + 1, w - 2, h - 2);
      ctx.fillStyle = `rgb(${shade},${shade},${shade - 3})`;
      ctx.fillRect(i * w + 1, j * h + 1, w - 2, h - 2);
      ctx.fillStyle = '#ffffff73';
      ctx.fillRect(i * w + 1, j * h + 1, w - 2, 1);
    }
    texture.update();
    texture.anisotropicFilteringLevel = 4;
    gloss.update();
    gloss.anisotropicFilteringLevel = 4;
    m.metallicTexture = gloss;
    m.useRoughnessFromMetallicTextureAlpha = false;
    m.useRoughnessFromMetallicTextureGreen = true;
    m.roughness = 1;
    m.albedoTexture = texture;
    return m;
  }
  const wall = tiles('Кафель цвета слоновой кости', '#d7cfb5', 5, 5, 0.42);
  const paving = tiles('Каменные плиты перехода', '#86837b', 3, 3, 0.46);
  const stripe = tiles('Полоса зелёной глазури', '#38716a', 5, 5, 0.37);
  const concrete = finish('Бетон лестницы', '#918e81');
  const dark = finish('Гранитный цоколь', '#454c4c');
  const paint = finish('Окрашенная сталь', '#36504e', 0.59, 0.13);
  const rail = finish('Лакированный буковый поручень', '#98663e', 0.48);
  const warning = finish('Охра на краях ступеней', '#d0ac58');
  const plaster = finish('Побелённый потолок', '#c3beae');
  const diffuser = finish('Матовое стекло плафонов', '#eee7d4');
  // The frosted cover emits a soft ivory glow. It must not also reflect
  // the point source a few centimetres behind it.
  diffuser.unlit = true;
  diffuser.albedoColor.set(0.29, 0.21, 0.13);
  const trim = finish('Охристый кант кафеля', '#b68a52', 0.55);

  const batches = new Map<PBRMaterial, Mesh[]>();
  const lights: PointLight[] = [];
  function add(mesh: Mesh, surface: PBRMaterial) {
    mesh.material = surface;
    if (!batches.has(surface)) batches.set(surface, []);
    batches.get(surface)!.push(mesh);
    return mesh;
  }
  function box(m: PBRMaterial, x: number, y: number, z: number, w: number, h: number, d: number) {
    const uv = (u: number, v: number) => new Vector4(0, 0, u, v);
    const mesh = MeshBuilder.CreateBox(m.name, {
      width: w, height: h, depth: d,
      faceUV: m.albedoTexture ? [uv(w,h), uv(w,h), uv(d,h), uv(d,h), uv(w,d), uv(w,d)] : undefined
    }, scene);
    mesh.position.set(x, y, z);
    return add(mesh, m);
  }
  function pipe(m: PBRMaterial, radius: number, ...points: [number, number, number][]) {
    add(MeshBuilder.CreateTube(m.name, {
      path: points.map(([x,y,z]) => new Vector3(x,y,z)), radius, tessellation: 8, cap: Mesh.CAP_ALL
    }, scene), m);
  }
  function light(x: number, y: number, z: number, power: number) {
    const bulb = new PointLight('Свет перехода', new Vector3(x,y,z), scene);
    bulb.parent = root;
    bulb.diffuse = lampColour;
    bulb.intensity = power;
    bulb.range = 7.5;
    bulb.renderPriority = 4;
    lights.push(bulb);
  }
  // Limit each light to its section. Joining in local coordinates also keeps
  // the fixtures and masonry together while the station moves past the train.
  function batch() {
    const section: Mesh[] = [];
    for (const [surface, pieces] of batches) {
      const mesh = pieces.length === 1 ? pieces[0] : Mesh.MergeMeshes(pieces, true, true)!;
      mesh.name = surface.name;
      mesh.parent = root;
      mesh.isPickable = false;
      section.push(mesh);
    }
    for (const bulb of lights) bulb.includedOnlyMeshes = section;
    lights.length = 0;
    batches.clear();
    return section;
  }

  const wear = finish('Потемневшая отделка', '#ffffff', 0.96);
  wear.albedoTexture = stationPatina(scene);
  wear.useAlphaFromAlbedoTexture = true;
  wear.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
  function patch(x: number, y: number, z: number, yaw: number, width: number, height: number, variant: number) {
    const mesh = add(MeshBuilder.CreatePlane('Потёртость', {width, height}, scene), wear);
    const uv = mesh.getVerticesData('uv')!;
    for (let i = 0; i < uv.length; i += 2) uv[i] = (variant + uv[i]) / 4;
    mesh.setVerticesData('uv', uv);
    mesh.position.set(x, y, z);
    mesh.rotation.y = yaw;
  }

  function plate(text: string, x: number, y: number, z: number, yaw: number, subtitle?: string) {
    const m = finish('Эмалевый указатель ' + text + (subtitle ? ' · ' + subtitle : ''), '#ffffff');
    const width = subtitle ? 768 : 512, height = subtitle ? 192 : 128;
    const tex = new DynamicTexture(m.name, { width, height }, scene, true);
    const ctx = tex.getContext() as CanvasRenderingContext2D;
    ctx.fillStyle = '#183a42';
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = ctx.fillStyle = '#efe9d4';
    ctx.lineWidth = 3;
    ctx.strokeRect(7, 7, width - 14, height - 14);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = subtitle ? 'bold 68px sans-serif' : text.length > 12 ? 'bold 55px sans-serif' : 'bold 64px sans-serif';
    ctx.fillText(text, width / 2, subtitle ? 55 : 67, width - 57);
    if (subtitle) ctx.fillText(subtitle, width / 2, 140, width - 57);
    tex.update();
    m.albedoTexture = m.emissiveTexture = tex;
    m.emissiveColor.set(0.21, 0.20, 0.16);
    const face = add(MeshBuilder.CreatePlane(m.name, {
      width: subtitle ? 2.8 : 1.16,
      height: subtitle ? 0.7 : 0.29
    }, scene), m);
    face.position.set(x, y, z);
    face.rotation.y = yaw;
    return face;
  }

  // The single tiled landscape marks the exit back to the station.
  function mosaic(x: number) {
    const surface = finish('Керамическое панно', '#ffffff', 0.57);
    const tex = new DynamicTexture('Пейзаж на плитке', { width: 768, height: 256 }, scene, true);
    const ctx = tex.getContext() as CanvasRenderingContext2D;
    ctx.fillStyle = '#b2aea0';
    ctx.fillRect(0, 0, 768, 256);
    ctx.fillStyle = '#e7c27e';
    ctx.beginPath();
    ctx.arc(540, 63, 35, 0, 2 * Math.PI);
    ctx.fill();
    for (let layer = 0; layer < 3; layer++) {
      ctx.fillStyle = ['#758784', '#48676a', '#294747'][layer];
      for (let u = 0; u < 768; u++) {
        const t = u / 80 + layer * 2;
        const y = 112 + layer * 34 + 27 * Math.sin(t) + 12 * Math.sin(2.4 * t);
        ctx.fillRect(u, Math.round(y), 1, 256);
      }
    }
    ctx.fillStyle = '#627f80';
    ctx.fillRect(0, 209, 768, 47);
    ctx.fillStyle = '#d6b77d';
    for (let j = 0; j < 8; j++) ctx.fillRect(540 + 19 * Math.sin(j * 2), 212 + j * 6, 30 + 12 * Math.cos(j), 2);
    for (let u = 0; u < 768; u += 16) {
      for (let v = 0; v < 256; v += 16) {
        ctx.fillStyle = Math.sin(1.31 * u + 2.78 * v) > 0 ? '#fff3d510' : '#11282712';
        ctx.fillRect(u, v, 16, 16);
        ctx.fillStyle = '#c8bca75c';
        ctx.fillRect(u, v, 1, 16);
        ctx.fillRect(u, v, 16, 1);
      }
    }
    // Paint the border into the same surface so it cannot show through the image.
    ctx.strokeStyle = '#b68a52';
    ctx.lineWidth = 9;
    ctx.strokeRect(4.5, 4.5, 759, 247);
    tex.update();
    surface.albedoTexture = tex;
    const face = add(MeshBuilder.CreatePlane(surface.name, { width: 2.46, height: 0.86 }, scene), surface);
    face.position.set(x, floor + 1.76, 27.37);
  }

  const shaftMeshes: Mesh[][] = [];
  const cityExitBack = finish('Стальной корпус указателя выхода', '#36504e', 0.59, 0.13);
  for (const [index, x] of exits.entries()) {
    const steps = 30;
    const run = 11 / steps, rise = -floor / steps;
    for (let i = 0; i < steps; i++) {
      const z = 13 + i * run, y = -(i + 0.5) * rise;
      box(concrete, x, y - 0.12, z + run / 2, 3.2, 0.24, run);
      box(i === 0 || i === steps - 1 ? warning : dark, x, y + 0.002, z + run - 0.035, 3.14, 0.006, 0.045);
    }
    for (const side of [-1, 1]) {
      const edge = x + side * 1.6;
      const hand = edge - side * 0.16;
      box(wall, edge, -2.22, 18.5, 0.14, 4.76, 11);
      box(dark, edge, 0.17, 18.5, 0.19, 0.055, 11);
      for (let i = 0; i <= 10; ++i) box(paint, edge, 0.62, 13 + 1.1 * i, 0.046, 0.88, 0.046);
      for (const y of [0.50, 0.78, 1.05]) pipe(paint, 0.023, [edge,y,13], [edge,y,24]);
      pipe(rail, 0.032, [edge,0.9,13], [hand,0.9,13], [hand,-3.6,24], [edge,-3.6,24]);
      for (let i = 1; i < 8; ++i) {
        const z = 13 + i * 11 / 8, y = 0.9 + floor * i / 8;
        pipe(paint, 0.017, [edge,y - 0.09,z], [hand,y - 0.09,z], [hand,y,z]);
      }
      // Damp corners near the landing and occasional wear beside the handrail.
      const z = 20.6 + ((index + side + 2) % 3);
      patch(edge - side * 0.087, floor * (z - 13) / 11 + 1.32, z,
        side * Math.PI / 2, 0.72, 0.39, index % 2);
      if (side === -1) patch(edge + 0.087, -2.52, 23.46, -Math.PI / 2, 0.96, 1.15, 2 + index % 2);
      // Follow the stair pitch only where the stripe is below the parapet.
      const middle = 20, slope = -floor / 11;
      const band = box(stripe, edge - side * 0.073, 1.13 - slope * (middle - 13), middle,
        0.012, 0.19, 8 * Math.hypot(1, slope));
      band.rotation.x = Math.atan(slope);
      const line = box(trim, band.position.x, band.position.y - 0.14, middle, 0.012, 0.024, 8 * Math.hypot(1, slope));
      line.rotation.x = band.rotation.x;
    }
    // The platform slab starts at z=24. Keep the tile face clear of its concrete edge.
    box(wall, x, (ceiling + 0.16) / 2, 24.025, 3.2, 0.16 - ceiling, 0.15);
    box(dark, x, 0.17, 24.05, 3.38, 0.055, 0.19);
    for (const offset of [-0.53, 0.53]) box(paint, x + offset, 0.62, 24.05, 0.046, 0.88, 0.046);
    for (const y of [0.50, 0.78, 1.05]) pipe(paint, 0.023, [x - 1.6,y,24.05], [x + 1.6,y,24.05]);
    // Freestanding crossbar above the entrance, with a blank metal back.
    for (const side of [-1,1]) box(paint, x + 1.6 * side, 1.35, 13.08, 0.065, 2.35, 0.065);
    box(paint, x, 2.51, 13.08, 3.26, 0.07, 0.07);
    const platformLabel = '↓  Платформы ' + exits.map((_, i) => i + 1).filter(n => n !== index + 1).join('  ·  ');
    if (index === 0) {
      box(paint, x, 2.34, 13.08, 1.18, 0.31, 0.06);
      plate(platformLabel, x, 2.34, 13.043, 0);
    } else {
      box(cityExitBack, x, 2.16, 13.07, 2.82, 0.72, 0.082);
      plate(platformLabel, x, 2.16, 13.023, 0, 'Выход в город');
    }
    for (const z of [18.2, 22]) {
      const y = floor * (z - 13) / 11 + 2.05;
      box(paint, x - 1.46, y, z, 0.13, 0.21, 0.42);
      box(diffuser, x - 1.38, y, z, 0.045, 0.15, 0.34);
      box(paint, x - 1.44, y + 0.106, z, 0.19, 0.022, 0.46);
      // Spread the pool over the steps instead of burning a white spot into the wall.
      light(x - 0.65, y - 0.28, z, z < 20 ? 1.85 : 2.1);
    }
    shaftMeshes.push(batch());
  }

  // Short bays allow the warm light to fall off between lamps without
  // assigning every tunnel light to every surface.
  const corridorLights: PointLight[] = [];
  const corridorSections: Mesh[][] = [];
  const spans = [-24.1, -17.1, -10.1, -3.1, 3.1, 7.2];
  for (let i = 1; i < spans.length; ++i) {
    const a = spans[i - 1], b = spans[i], x = (a+b)/2;
    box(paving, x, floor - 0.08, 25.7, b-a, 0.16, 3.4);
    box(plaster, x, ceiling + 0.08, 25.7, b-a, 0.16, 3.4);
    for (const z of [24,27.4]) {
      const sections = z === 24 ? [[-20.9,-12.1],[-8.9,4]] : [[-24.1,7.2]];
      for (const [left,right] of sections) {
        const lo = Math.max(a,left), hi = Math.min(b,right);
        if (hi <= lo) continue;
        const mid = (hi+lo)/2, dir = z === 24 ? 1 : -1;
        box(wall, mid, -3.23, z - dir * 0.08, hi-lo, 2.56, 0.16);
        box(stripe, mid, floor + 1.13, z + dir * 0.005, hi-lo, 0.19, 0.016);
        box(trim, mid, floor + 0.99, z + dir * 0.005, hi-lo, 0.024, 0.016);
        box(dark, mid, floor + 0.14, z + dir * 0.009, hi-lo, 0.28, 0.025);
      }
    }
    // Wear gathers around the stair mouths, pipe runs and skirting.
    // Leave long clean stretches between patches.
    for (const [sx, back, top, width, height, variant] of [
      [3.36, false, false, 1.23, 0.84, 0], [0.8, true, true, 1.48, 1.31, 2],
      [-4.7, true, false, 2.52, 0.72, 1], [-8.42, false, true, 0.94, 0.85, 3],
      [-12.91, false, false, 1.56, 0.94, 1], [-15.75, true, true, 0.86, 1.1, 3],
      [-19.84, false, true, 1.36, 0.74, 2], [-21.4, true, false, 2.64, 1.04, 0]
    ] as const) {
      if (sx < a || sx >= b) continue;
      patch(sx, top ? ceiling - height / 2 : floor + 0.22 + height / 2,
        back ? 27.38 : 24.02, back ? 0 : Math.PI, width, height, variant);
    }
    if (i === 1 || i === spans.length - 1) {
      const end = i === 1 ? a - 0.08 : b + 0.08;
      box(wall, end, -3.23, 25.7, 0.16, 2.56, 3.4);
      box(stripe, end, floor + 1.13, 25.7, 0.18, 0.19, 3.4);
      box(trim, end, floor + 0.99, 25.7, 0.18, 0.024, 3.4);
      box(dark, end, floor + 0.14, 25.7, 0.19, 0.28, 3.4);
    }
    if (exits[0] >= a && exits[0] < b) mosaic(exits[0]);
    // Approaching the middle stair, show the side exit and the onward
    // destination on separate hanging boards, readable from both directions.
    for (const [sx, outbound, inbound] of [
      [-10.5, '←  Платформа 2', 'Платформа 2  →'],
      [-16.5, '↑  Платформа 3', '↑  1  ·  Вокзал']
    ] as const) {
      if (sx < a || sx >= b) continue;
      const y = ceiling - 0.30;
      for (const z of [25.32,26.08]) box(paint, sx, ceiling - 0.08, z, 0.018, 0.16, 0.018);
      box(paint, sx, y, 25.7, 0.056, 0.31, 1.18);
      plate(outbound, sx + 0.04, y, 25.7, -Math.PI / 2);
      plate(inbound, sx - 0.04, y, 25.7, Math.PI / 2);
    }
    for (const z of [26.9,27.05]) pipe(paint, 0.026, [a,ceiling-0.10,z], [b,ceiling-0.10,z]);
    box(paint, x, ceiling - 0.06, 25.7, 1.14, 0.12, 0.23);
    box(diffuser, x, ceiling - 0.13, 25.7, 1.04, 0.045, 0.17);
    light(x, ceiling - 0.57, 25.7, [5.8, 6.7, 5.2, 6.3, 6.0][i - 1]);
    const bulb = lights[0];
    const section = batch();
    for (const [k, exit] of exits.entries()) {
      if (Math.abs(x - exit) < 4) bulb.includedOnlyMeshes.push(...shaftMeshes[k]);
    }
    if (i > 1) {
      const previous = corridorLights[i - 2];
      previous.includedOnlyMeshes.push(...section);
      bulb.includedOnlyMeshes.push(...corridorSections[i - 2]);
    }
    corridorLights.push(bulb);
    corridorSections.push(section);
  }
  return { root };
}
