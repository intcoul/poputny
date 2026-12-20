import { roofSection, windowOutline } from './coach-profile.ts';
import { createPassingInteriors } from './passing-interiors.ts';
import { Color3, Mesh, MeshBuilder, PBRMaterial, Scene, TransformNode } from '@babylonjs/core';

export function createAmbientTrain(scene: Scene, parent: TransformNode, engine: TransformNode) {
  const root = new TransformNode('Соседний ночной поезд', scene);
  root.parent = parent;

  function material(name: string, color: string, glow = 0) {
    const surface = new PBRMaterial(name, scene);
    surface.albedoColor = Color3.FromHexString(color);
    surface.emissiveColor = Color3.FromHexString(color).scale(glow);
    surface.roughness = 0.68;
    surface.metallic = 0.26;
    return surface;
  }

  const body = material('Кузов встречного поезда', '#657279');
  const stripe = material('Красная полоса встречного поезда', '#8d302f');
  const roof = material('Тёмная крыша встречного поезда', '#3e494e');
  const glass = material('Стекло ночного поезда', '#dce5e8');
  glass.alpha = 0.035;
  glass.roughness = 0.08;
  glass.metallic = 0.03;
  glass.environmentIntensity = 0.45;
  const frame = material('Алюминиевые рамы соседнего поезда', '#a4afaf');
  frame.metallic = 0.6;
  frame.roughness = 0.38;
  const metal = material('Подвагонное оборудование', '#252f32');
  const tail = material('Хвостовые огни соседнего поезда', '#cf2014', 1.4);

  function box(name: string, width: number, height: number, depth: number, x: number, y: number, z: number, surface: PBRMaterial) {
    const part = MeshBuilder.CreateBox(name, { width, height, depth }, scene);
    part.parent = root;
    part.position.set(x, y, z);
    part.material = surface;
    part.isPickable = false;
    return part;
  }

  const interiors = createPassingInteriors(scene, root);
  for (const center of [-20, 0, 20]) {
    const near = center - 9.4, far = center + 9.4;
    const arch = MeshBuilder.CreateRibbon('Крыша соседнего вагона', {
      pathArray: [roofSection(near), roofSection(far)], sideOrientation: Mesh.DOUBLESIDE
    }, scene);
    arch.parent = root;
    arch.material = roof;
    for (const end of [near, far]) {
      const curve = roofSection(end);
      const cap = MeshBuilder.CreateRibbon('Торец крыши', {
        pathArray: [curve, curve.map(p => p.clone().set(p.x, 2.63, end))], sideOrientation: Mesh.DOUBLESIDE
      }, scene);
      cap.parent = root;
      cap.material = body;
      box('Торец вагона', 3.48, 2.76, 0.08, 0, 1.25, end + Math.sign(center - end) * 0.04, body);
    }
    box('Пол вагона', 3.48, 0.14, 18.64, 0, -0.07, center, metal);
    // The same openings and rounded aluminium profiles as the player's train.
    const windows = Array.from({ length: 7 }, (_, i) => center - 7.35 + i * 2.4);
    for (const side of [-1, 1]) {
      const x = side * 1.8;
      box('Нижняя обшивка', 0.12, 1, 18.8, x, 0.37, center, body);
      box('Верхняя обшивка', 0.12, 0.60, 18.8, x, 2.33, center, body);
      box('Красный пояс', 0.018, 0.20, 18.8, side * 1.865, 0.50, center, stripe);
      for (const y of [0.11, 0.19, 0.27, 0.68, 0.76, 2.16, 2.25, 2.34, 2.43, 2.52]) {
        box('Рифление обшивки', 0.025, 0.025, 18.8, side * 1.863, y, center, body);
      }
      let start = near;
      for (const z of windows) {
        const end = z - 0.89;
        box('Простенок', 0.12, 1.16, end - start, x, 1.45, (start + end) / 2, body);
        start = z + 0.89;
        const outline = windowOutline(side, z);
        const trim = MeshBuilder.CreateTube('Оконный профиль', { path: outline, radius: 0.032, tessellation: 6 }, scene);
        trim.parent = root;
        trim.material = frame;
        const seal = MeshBuilder.CreateTube('Уплотнение', {
          path: outline.map(p => p.set(side * 1.865, 1.45 + (p.y - 1.45) * 0.96, z + (p.z - z) * 0.97)),
          radius: 0.017, tessellation: 6
        }, scene);
        seal.parent = root;
        seal.material = metal;
        box('Стекло', 0.008, 1.16, 1.78, x, 1.45, z, glass);
        box('Форточка', 0.035, 0.028, 1.76, x, 1.78, z, frame);
        box('Подоконник', 0.18, 0.038, 1.78, side * 1.76, 0.88, z, frame);
      }
      box('Тамбур', 0.12, 1.16, far - start, x, 1.45, (start + far) / 2, body);
      box('Дверное уплотнение', 0.05, 2.23, 1.03, side * 1.873, 1.13, center + 8.59, metal);
      box('Тамбурная дверь', 0.045, 2.17, 0.97, side * 1.9, 1.13, center + 8.59, body);
      box('Ручка двери', 0.05, 0.04, 0.18, side * 1.94, 1.00, center + 8.28, frame);
      box('Подножка', 0.22, 0.05, 1.00, side * 1.86, -0.06, center + 8.59, metal);
    }
    windows.forEach((z, i) => interiors.compartment(z, i + (center / 20 + 1) * 7, i === 0));
    for (const bogie of [-6.5, 6.5]) {
      box('Тележка вагона', 2.2, 0.26, 1.8, 0, -0.39, center + bogie, metal);
      for (const wheel of [-0.78, 0.78]) for (const axle of [-0.58, 0.58]) {
        const disk = MeshBuilder.CreateCylinder('Колесо соседнего поезда', { height: 0.11, diameter: 0.55, tessellation: 12 }, scene);
        disk.parent = root;
        disk.position.set(wheel, -0.48, center + bogie + axle);
        disk.rotation.z = Math.PI / 2;
        disk.material = metal;
        disk.isPickable = false;
      }
    }
  }
  for (const side of [-0.82, 0.82]) box('Хвостовой огонь', 0.22, 0.16, 0.08, side, 1.13, 29.43, tail);
  for (const z of [-10, 10]) {
    box('Межвагонный переход', 1.32, 2.24, 1.26, 0, 1.1, z, metal);
    box('Автосцепка', 0.25, 0.22, 1.26, 0, -0.17, z, roof);
  }
  box('Сцепка первого вагона', 0.30, 0.38, 1.08, 0, -0.20, -29.86, metal);
  const batches = new Map<number, Mesh[]>();
  for (const mesh of root.getChildMeshes()) {
    if (!(mesh instanceof Mesh)) continue;
    const id = mesh.material!.uniqueId;
    if (!batches.has(id)) batches.set(id, []);
    batches.get(id)!.push(mesh);
  }
  for (const parts of batches.values()) {
    const merged = Mesh.MergeMeshes(parts, true, true)!;
    merged.parent = root;
    merged.isPickable = false;
  }
  interiors.finish();
  const locomotive = engine.clone('Электровоз соседнего поезда', root)!;
  locomotive.position.z = -17.55;
  // The adjacent track runs in the opposite direction. Rotate the entire
  // consist, including the engine and tail lights, to face increasing Z.
  root.rotation.y = Math.PI;
  let stationSeconds = 0;
  let departingOffset: number | undefined;
  root.setEnabled(false);
  // Encounters are fixed to the track so pausing or skipping does not leave
  // a passing train stranded at the next platform.
  const encounters = [920, 2100, 5350, 7600, 9430, 10950];
  return {
    update(onPlatform: boolean, onRoute: boolean, seconds: number, platformZ: number, stationVisibility: number, distance: number, listenerSpeed = 0) {
      // Never fade the body: even a nearly opaque mesh exposes the seats,
      // wheels and opposite wall. Retire the train only beyond the encounter.
      let z: number | undefined;
      let speed = 0;
      if (!onPlatform || stationVisibility <= 0) {
        stationSeconds = 0;
        departingOffset = undefined;
      }
      if (onPlatform && stationVisibility > 0) {
        if (stationVisibility < 1 && stationSeconds > 0) departingOffset ??= stationTrainOffset(stationSeconds);
        if (departingOffset !== undefined) {
          if (Math.abs(departingOffset) < 255) {
            speed = 15;
            departingOffset += seconds * speed;
            z = platformZ + departingOffset;
          }
        } else if (stationVisibility >= 1) {
          stationSeconds += seconds;
          const { offset, speed: stationSpeed } = stationMotion(stationSeconds);
          speed = stationSpeed;
          if (Math.abs(offset) < 255) z = platformZ + offset;
        }
      } else if (onRoute) {
        const meeting = encounters.find(point => Math.abs(distance - point) < 180);
        if (meeting !== undefined) {
          const opposingRatio = 0.82;
          z = (distance - meeting) * (1 + opposingRatio);
          speed = listenerSpeed * opposingRatio;
        }
      }
      root.setEnabled(z !== undefined);
      if (z === undefined) return null;
      root.position.set(-4.5, 0, z);
      return { x: root.position.x, z, speed };
    }
  };
}

// Integrate a 16-second braking/acceleration ramp. Both joins have zero
// velocity at the platform, and the cycle resets beyond the visible track.
function stationMotion(seconds: number) {
  const t = seconds % 112;
  const elapsed = t < 36 ? t - 36 : t > 73 ? t - 73 : 0;
  const duration = Math.abs(elapsed);
  const metres = duration < 16 ? duration * duration * 0.3125 : (duration - 8) * 10;
  return { offset: 20 + Math.sign(elapsed) * metres, speed: Math.min(10, duration * 0.625) };
}

export function stationTrainOffset(seconds: number) {
  return stationMotion(seconds).offset;
}
