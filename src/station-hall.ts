import { Color3, Mesh, MeshBuilder, PBRMaterial, PointLight, Scene, Texture, TransformNode, Vector3 } from '@babylonjs/core';
import type { Obstacle } from './world-builders';

export function createStationHall(scene: Scene, station: TransformNode) {
  const root = new TransformNode('Входной зал вокзала', scene);
  root.parent = station;
  const obstacles: Obstacle[] = [];
  const seats: { position: Vector3; target: Vector3 }[] = [];
  function surface(name: string, color: string, roughness = 0.8, metallic = 0) {
    const material = new PBRMaterial(name, scene);
    material.albedoColor = Color3.FromHexString(color).toLinearSpace();
    material.roughness = roughness;
    material.metallic = metallic;
    return material;
  }
  const wall = surface('Светлый камень вокзала', '#d5d4cb');
  wall.albedoTexture = new Texture('/textures/wall-albedo.jpg', scene);
  wall.bumpTexture = new Texture('/textures/wall-normal.jpg', scene);
  wall.bumpTexture.level = 0.12;
  const floor = surface('Серая плитка вестибюля', '#727a71', 0.30);
  floor.albedoTexture = new Texture('/textures/wall-albedo.jpg', scene);
  floor.albedoTexture.level = 0.75;
  floor.bumpTexture = new Texture('/textures/wall-normal.jpg', scene);
  floor.bumpTexture.level = 0.025;
  floor.metallicTexture = new Texture('/textures/paving-roughness.jpg', scene);
  floor.useRoughnessFromMetallicTextureAlpha = false;
  floor.useRoughnessFromMetallicTextureGreen = true;
  floor.useMetallnessFromMetallicTextureBlue = false;
  floor.clearCoat.isEnabled = true;
  floor.clearCoat.intensity = 0.45;
  floor.clearCoat.roughness = 0.22;
  for (const map of [floor.albedoTexture, floor.bumpTexture, floor.metallicTexture] as Texture[]) { map.uScale = 6; map.vScale = 9; }

  const joint = surface('Швы плитки', '#69736f');
  const trim = surface('Профиль входной группы', '#535e5b', 0.45, 0.5);
  const glass = surface('Стекло входной группы', '#b1c8cb', 0.13, 0.08);
  glass.alpha = 0.14;
  glass.backFaceCulling = false;
  const seat = surface('Сиденья зала ожидания', '#354d57', 0.7);
  const lamp = surface('Рассеиватели света вестибюля', '#fff4dd');
  lamp.emissiveColor = new Color3(0.8, 0.77, 0.67);
  function box(name: string, width: number, height: number, depth: number, x: number, y: number, z: number, material: PBRMaterial, solid = false) {
    const mesh = MeshBuilder.CreateBox(name, { width, height, depth }, scene);
    mesh.parent = root;
    mesh.position.set(x, y, z);
    mesh.material = material;
    mesh.receiveShadows = true;
    if (solid) obstacles.push({ left: x - width / 2, right: x + width / 2, near: z - depth / 2, far: z + depth / 2 });
    return mesh;
  }
  box('Пол вестибюля', 10.7, 0.05, 16, 8.05, 0.03, -21, floor);
  box('Потолок вестибюля', 10.95, 0.18, 16.25, 8.05, 3.76, -21, wall);
  for (const x of [2.7, 13.4]) {
    box('Боковая стена вестибюля', 0.22, 3.7, 16, x, 1.85, -21, wall, true);
    box('Плинтус вестибюля', 0.25, 0.18, 16, x, 0.12, -21, trim);
  }
  const doors = new Set<TransformNode>();
  for (const z of [-29, -13]) {
    for (const [width, x] of [[3.6, 4.5], [4.7, 11.05]]) {
      box('Каменный низ фасада', width, 0.80, 0.22, x, 0.4, z, wall, true);
      box('Остекление фасада', width - 0.18, 2.52, 0.025, x, 2.09, z, glass);
      box('Верх фасада', width, 0.35, 0.22, x, 3.525, z, wall);
      for (const frameX of [x - width / 2 + 0.06, x, x + width / 2 - 0.06]) box('Стойка витража', 0.07, 2.60, 0.10, frameX, 2.1, z, trim);
      box('Подоконный профиль', width, 0.07, 0.10, x, 0.81, z, trim);
    }
    box('Перемычка дверного проёма', 2.4, 0.7, 0.25, 7.5, 3.35, z, wall);
    for (const x of [6.3, 8.7]) box('Дверная коробка', 0.08, 3.0, 0.12, x, 1.5, z, trim);
    for (const side of [-1, 1]) {
      const hinge = new TransformNode('Дверь вокзала', scene);
      hinge.parent = root;
      hinge.position.set(7.5 + side * 1.2, 0, z);
      hinge.rotation.y = side * Math.PI / 2;
      doors.add(hinge);
      const leaf = box('Стеклянное дверное полотно', 1.13, 2.91, 0.024, -side * 0.575, 1.49, 0, glass);
      leaf.parent = hinge;
      for (const x of [-side * 0.035, -side * 1.115]) {
        const stile = box('Боковая обвязка двери', 0.045, 2.96, 0.055, x, 1.49, 0, trim);
        stile.parent = hinge;
      }
      for (const y of [0.03, 1.05, 2.96]) {
        const rail = box('Поперечина стеклянной двери', 1.15, 0.05, 0.055, -side * 0.575, y, 0, trim);
        rail.parent = hinge;
      }
      const handle = box('Дверная ручка', 0.035, 0.65, 0.035, -side * 0.93, 1.35, -0.06, trim);
      handle.parent = hinge;
    }
  }
  for (const [left, right] of [[2.82, 6.54], [8.46, 9.02], [10.2, 13.28]]) {
    const center = (left + right) / 2;
    box('Ограждение зоны досмотра', right - left, 1.18, 0.045, center, 0.62, -23, glass, true);
    box('Поручень зоны досмотра', right - left, 0.055, 0.07, center, 1.22, -23, trim);
    for (const x of [left + 0.035, right - 0.035]) box('Стойка ограждения досмотра', 0.06, 1.22, 0.07, x, 0.61, -23, trim);
  }
  for (let x = 3.1; x < 13.3; x += 0.85) box('Продольный шов пола', 0.008, 0.003, 15.9, x, 0.057, -21, joint);
  for (let z = -28.7; z < -13; z += 0.85) box('Поперечный шов пола', 10.5, 0.003, 0.008, 8.05, 0.057, z, joint);
  for (const x of [3.35, 12.75]) {
    const direction = x < 7.5 ? 1 : -1;
    const cushion = box('Скамья в зале', 0.56, 0.13, 2.6, x, 0.49, -17.25, seat, true);
    const back = box('Спинка скамьи в зале', 0.09, 0.51, 2.6, x - direction * 0.24, 0.81, -17.25, seat);
    for (const mesh of [cushion, back]) mesh.metadata = { interaction: 'bench', label: 'Сесть на скамью' };
    seats.push({ position: new Vector3(x, 1.24, -17.25), target: new Vector3(7.5, 1.35, -17.25) });
    for (const z of [-18.23, -16.27]) box('Опора скамьи', 0.45, 0.42, 0.06, x, 0.24, z, trim);
  }
  for (const z of [-28.65, -24.9, -21.15, -17.4, -13.65]) {
    box('Поперечное ребро потолка вестибюля', 10.4, 0.18, 0.22, 8.05, 3.59, z, wall);
    for (const x of [2.94, 13.16]) {
      box('Пилястра входного зала', 0.18, 3.4, 0.32, x, 1.72, z, wall);
      box('Капитель пилястры зала', 0.34, 0.15, 0.53, x, 3.34, z, trim);
    }
  }
  for (const x of [3.05, 13.04]) {
    box('Верхний карниз вестибюля', 0.34, 0.14, 15.8, x, 3.41, -21, wall);
    box('Теневая полоса под карнизом', 0.06, 0.035, 15.8, x, 3.31, -21, trim);
  }
  for (const x of [2.84, 13.26]) {
    const inward = x < 8 ? 1 : -1;
    for (const z of [-25.5, -15.0]) {
      box('Рамка вентиляционной решётки зала', 0.035, 0.29, 0.86, x, 2.82, z, trim);
      box('Углубление вентиляционной решётки зала', 0.009, 0.23, 0.78, x + inward * 0.022, 2.82, z, joint);
      for (let slat = 0; slat < 5; slat++) box('Жалюзи приточной вентиляции зала', 0.018, 0.018, 0.77, x + inward * 0.036, 2.73 + slat * 0.045, z, trim);
    }
  }
  box('Настенный шкаф станционной связи', 0.09, 0.68, 0.58, 13.245, 1.35, -26.0, trim);
  box('Закрытая дверца шкафа связи', 0.012, 0.62, 0.52, 13.192, 1.35, -26.0, wall);
  box('Утопленная ручка шкафа связи', 0.010, 0.10, 0.024, 13.181, 1.34, -25.81, trim);
  box('Кабельный короб над шкафом связи', 0.035, 1.75, 0.055, 13.25, 2.56, -26.0, trim);
  for (const z of [-28.1, -13.9]) {
    box('Рама входной грязезащитной решётки', 2.1, 0.02, 1.35, 7.5, 0.067, z, trim);
    for (let bar = 0; bar < 20; bar++) box('Ребро входной решётки', 0.055, 0.018, 1.26, 6.55 + bar * 0.10, 0.081, z, joint);
  }
  for (const z of [-26.3, -21.2, -16.3]) {
    for (const x of [5, 10.8]) {
      box('Корпус светильника вестибюля', 1.25, 0.07, 0.28, x, 3.61, z, trim);
      box('Плафон вестибюля', 1.16, 0.015, 0.21, x, 3.567, z, lamp);
    }
  }
  const lights = [-25, -17.5].map(z => {
    const light = new PointLight('Свет входного зала', new Vector3(8, 3.35, z), scene);
    light.parent = root;
    light.diffuse = new Color3(1, 0.95, 0.84);
    light.intensity = 4;
    light.range = 9;
    light.radius = 0.7;
    return light;
  });
  const batches = new Map<PBRMaterial, Mesh[]>();
  for (const mesh of root.getChildMeshes()) {
    if (!(mesh instanceof Mesh) || !(mesh.material instanceof PBRMaterial) || mesh.metadata?.interaction || (mesh.parent instanceof TransformNode && doors.has(mesh.parent))) continue;
    const meshes = batches.get(mesh.material) || [];
    meshes.push(mesh);
    batches.set(mesh.material, meshes);
  }
  root.computeWorldMatrix(true);
  for (const meshes of batches.values()) {
    const merged = Mesh.MergeMeshes(meshes, true, true);
    if (!merged) continue;
    merged.parent = root;
    merged.receiveShadows = true;
  }
  return { root, obstacles, lights, seats };
}
