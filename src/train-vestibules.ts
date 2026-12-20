import { Mesh, MeshBuilder, Scene, TransformNode, Vector3 } from '@babylonjs/core';
import type { createBuilders, Obstacle } from './world-builders';

// The car bodies stop here. Door planes, floor, flexible bellows and exterior
// trim share these bounds so there is no open air between the two thresholds.
export const jointHalf = 0.64;
export const jointCenters = [13.2, 36];
export const restaurantRows = [39.25, 42.80, 46.35, 49.90, 53.45, 57.00];
export function carBounds(start: number) {
  return { near: start === -12 ? -11.825 : jointCenters[start === 12 ? 0 : 1] + jointHalf,
    far: start === 36 ? 59.825 : jointCenters[start === -12 ? 0 : 1] - jointHalf };
}

export function createVestibules(scene: Scene, train: TransformNode, b: ReturnType<typeof createBuilders>) {
  const { box, roundedBox, cylinder, material } = b;
  const enamel = material('Серо-зелёная эмаль тамбура', '#728482', 0.55, 0.18);
  const gasket = material('Резина оконного канта', '#273132', 0.88);
  const steel = material('Шлифованная сталь', '#9da7a8', 0.43, 0.61);
  const doors = new Map<string, { leaf: TransformNode; wall: Obstacle; open: boolean; center: number; remaining: number }>();
  b.setGroup(train);

  // Preserve saved door IDs. Slots 4 and 5 were the former restaurant partitions.
  for (const [index, z] of [-9.42, 9.61, 15.94, 32.42, null, null,
    ...jointCenters.map(z => z - jointHalf), ...jointCenters.map(z => z + jointHalf)].entries()) {
    if (z === null) continue;
    const id = 'vestibule-' + index;
    const center = 1.15;
    box('Наддверная панель тамбура', 1.04, 0.48, 0.16, center, 2.4, z, b.cream, false, id);
    for (const x of [center - 0.49, center + 0.49]) box('Стальной косяк', 0.05, 2.17, 0.16, x, 1.085, z, steel, false, id);
    for (const side of [-1, 1]) {
      roundedBox('Кожух привода', 1.03, 0.10, 0.09, 0.014, center, 2.22, z + side * 0.10, steel);
      box('Лампа над дверью', 0.31, 0.03, 0.018, center, 2.22, z + side * 0.15, b.lamp);
      roundedBox('Клавиша двери тамбура', 0.07, 0.12, 0.025, 0.01, center + 0.485, 1.19, z + side * 0.09, b.trim, false, id);
      box('Подсветка клавиши', 0.035, 0.019, 0.008, center + 0.485, 1.20, z + side * 0.105, b.lamp, false, id);
    }
    const leaf = new TransformNode('Дверь тамбура ' + (index + 1), scene);
    leaf.parent = train;
    leaf.position.set(center, 0, z);
    const wall = { left: center - 0.49, right: center + 0.49, near: z - 0.05, far: z + 0.05 };
    b.walls.push(wall);
    doors.set(id, { leaf, wall, center, open: false, remaining: 0 });
    b.setGroup(leaf);
    box('Нижняя панель', 0.97, 1.13, 0.065, 0, 0.565, 0, enamel, false, id);
    box('Верхняя панель', 0.97, 0.30, 0.065, 0, 2.01, 0, enamel, false, id);
    box('Стекло двери', 0.59, 0.73, 0.013, 0, 1.495, 0, b.glass, false, id);
    for (const side of [-1, 1]) {
      box('Стойка створки', 0.19, 0.73, 0.065, side * 0.39, 1.495, 0, enamel, false, id);
      box('Боковой уплотнитель', 0.035, 0.74, 0.071, side * 0.29, 1.495, 0, gasket, false, id);
      box('Уплотнитель форточки', 0.61, 0.035, 0.071, 0, 1.495 + side * 0.365, 0, gasket, false, id);
      box('Отбойная пластина', 0.9, 0.21, 0.012, 0, 0.16, side * 0.036, steel, false, id);
      roundedBox('Скоба двери', 0.032, 0.28, 0.033, 0.012, 0.39, 1.11, side * 0.078, steel, false, id);
      for (const y of [1, 1.22]) box('Ножка скобы', 0.032, 0.032, 0.05, 0.39, y, side * 0.055, steel, false, id);
    }
    b.setGroup(train);
  }

  const bridges: TransformNode[] = [];
  for (const joint of jointCenters) {
    const length = 2 * jointHalf;
    for (const side of [-1, 1]) box('Боковой порог перехода', 0.24, 0.10, length, 1.15 + side * 0.51, -0.06, joint, gasket);
    box('Потолок перехода', 1.06, 0.06, length, 1.15, 2.18, joint, gasket);
    for (const side of [-1, 1]) {
      box('Гибкая стенка перехода', 0.035, 2.18, length, 1.15 + side * 0.51, 1.09, joint, gasket, true);
      box('Продольный поручень перехода', 0.031, 0.031, length - 0.3, 1.15 + side * 0.425, 1, joint, steel);
      for (const end of [-1, 1]) box('Опора поручня', 0.08, 0.03, 0.03, 1.15 + side * 0.46, 1, joint + end * (jointHalf - 0.16), steel);

      box('Плафон перехода', 0.22, 0.024, 0.28, 1.15, 2.141, joint + side * jointHalf / 2, b.lamp);
    }
    // Each half follows its own car. Leave a real slit over the moving track.
    const plate = jointHalf - 0.023;
    for (const side of [-1, 1]) {
      const bridge = new TransformNode('Шарнир переходной площадки', scene);
      bridge.parent = train;
      bridge.position.set(1.15, 0.036, joint + side * jointHalf);
      bridges.push(bridge);
      b.setGroup(bridge);
      for (let i = 0; i < 6; i++) {
        const z = -side * (0.047 + i * 0.102);
        for (const edge of [-1, 1]) box('Складка перехода', 0.032, 2.12, 0.032, edge * 0.468, 1.055, z, b.rubber);
        box('Свод гофры', 0.99, 0.025, 0.03, 0, 2.109, z, b.rubber);
        box('Насечка настила', 0.89, 0.004, 0.012, 0, 0.008, z, gasket);
      }
      box('Стальная площадка', 0.96, 0.021, plate, 0, -0.004, -side * plate / 2, steel);
      box('Кромка подвижного стыка', 0.93, 0.009, 0.018, 0, 0.009, -side * (plate - 0.009), b.chrome);
      b.setGroup(train);
    }
  }

  // Paired locked washrooms at the trailing end of each sleeper.
  for (const z of [10.39, 11.78, 33.20, 34.58]) {
    box('Косяк санитарного отделения', 0.05, 2.15, 0.88, 0.704, 1.075, z, steel);
    box('Закрытая дверь туалета', 0.05, 2.10, 0.82, 0.733, 1.05, z, enamel);
    box('Табличка санитарного отделения', 0.014, 0.12, 0.18, 0.766, 1.64, z, gasket);
    for (const side of [-1, 1]) {
      const icon = z + side * 0.041;
      cylinder('Голова пиктограммы', 0.017, 0.005, 0.776, 1.674, icon, b.white, 12).rotation.z = Math.PI / 2;
      const triangle = cylinder('Треугольник М/Ж', 0.068, 0.005, 0.776, 1.628, icon, b.white, 3);
      triangle.rotation.z = side * Math.PI / 2;
    }
    roundedBox('Ручка санитарной двери', 0.08, 0.029, 0.16, 0.012, 0.79, 1.02, z - 0.28, steel);
    box('Индикатор замка', 0.018, 0.034, 0.061, 0.766, 1.13, z - 0.33, b.red);
    for (let i = 0; i < 8; i++) box('Жалюзи вентиляции', 0.015, 0.011, 0.41, 0.76, 0.22 + i * 0.022, z, gasket);
  }

  // The bin is recessed in the existing wall. Only the hatch and rim project.
  for (const z of [11.085, 33.89]) {
    roundedBox('Рамка встроенной урны', 0.025, 0.63, 0.46, 0.008, 1.665, 0.46, z, steel);
    box('Шов передней панели', 0.004, 0.37, 0.41, 1.651, 0.36, z, gasket);
    box('Дверца урны', 0.004, 0.36, 0.40, 1.648, 0.36, z, steel);
    box('Окно приёмника', 0.006, 0.15, 0.35, 1.651, 0.66, z, gasket);
    box('Качающаяся заслонка', 0.006, 0.115, 0.33, 1.643, 0.668, z, steel).rotation.z = 0.10;
    box('Шарнир заслонки', 0.013, 0.015, 0.35, 1.636, 0.726, z, b.chrome);
    cylinder('Замок урны', 0.027, 0.012, 1.643, 0.496, z, b.chrome, 12).rotation.z = Math.PI / 2;
  }

  // The second sleeper has an unoccupied staff room behind a glazed door.
  const staffZ = 14.9;
  box('Низ служебной двери', 0.08, 0.83, 1.06, 0.64, 0.415, staffZ, b.darkWood, true);
  box('Верх служебной двери', 0.08, 0.76, 1.06, 0.64, 2.26, staffZ, b.cream);
  box('Стекло служебного купе', 0.015, 1.05, 1, 0.64, 1.355, staffZ, b.glass);
  for (const side of [-1, 1]) box('Обвязка служебной двери', 0.09, 1.05, 0.06, 0.64, 1.355, staffZ + side * 0.50, b.darkWood);
  roundedBox('Ручка служебной двери', 0.05, 0.18, 0.026, 0.009, 0.70, 1.06, staffZ + 0.49, steel);
  roundedBox('Рабочий стол', 0.67, 0.06, 0.74, 0.02, -1.25, 0.79, 15.26, b.wood);
  box('Тумба рабочего стола', 0.52, 0.76, 0.63, -1.27, 0.38, 15.26, b.cream);
  box('Открытый журнал', 0.32, 0.015, 0.22, -1.17, 0.83, 15.24, b.white).rotation.y = -0.23;
  cylinder('Основание настольной лампы', 0.16, 0.03, -1.44, 0.836, 15.49, steel);
  cylinder('Стойка настольной лампы', 0.018, 0.28, -1.44, 0.97, 15.49, steel);
  cylinder('Абажур служебного купе', 0.17, 0.13, -1.44, 1.13, 15.49, b.lamp);
  roundedBox('Пустое кресло', 0.52, 0.13, 0.50, 0.04, -1.06, 0.47, 14.47, b.blue);
  roundedBox('Спинка кресла', 0.52, 0.61, 0.10, 0.04, -1.06, 0.80, 14.24, b.blue);
  for (const x of [-1.26, -0.86]) for (const z of [14.28, 14.66]) box('Ножка кресла', 0.035, 0.42, 0.035, x, 0.21, z, steel);

  // Fixed side exit, with a real narrow aperture through the car wall.
  for (const x of [1.63, 1.89]) {
    box('Низ закрытого выхода', 0.04, 1.15, 1.06, x, 0.575, staffZ, enamel);
    box('Верх закрытого выхода', 0.04, 0.32, 1.06, x, 2, staffZ, enamel);
    for (const side of [-1, 1]) box('Стойка выхода', 0.04, 0.69, 0.26, x, 1.495, staffZ + side * 0.40, enamel);
    roundedBox('Ручка закрытого выхода', 0.08, 0.03, 0.18, 0.012, x, 1.04, staffZ + 0.40, steel);
  }
  box('Стекло закрытого выхода', 0.015, 0.69, 0.54, 1.72, 1.495, staffZ, b.glass);
  for (const side of [-1, 1]) box('Откос окна выхода', 0.24, 0.69, 0.026, 1.76, 1.495, staffZ + side * 0.27, gasket);
  for (const y of [1.15, 1.84]) box('Откос окна выхода', 0.24, 0.026, 0.54, 1.76, y, staffZ, gasket);
  b.sign('Закрытый выход', ['ВЫХОД'], 0.42, 0.13, 1.60, 2.30, staffZ, Math.PI / 2, '#23463d');

  // Recess between the staff compartment and the first passenger compartment.
  const z = -8.82;
  box('Нержавеющая ниша титана', 0.08, 2.63, 1.14, -0.11, 1.315, z, steel, true);
  box('Основание титана', 0.70, 0.43, 1.12, 0.27, 0.215, z, enamel, true);
  cylinder('Кипятильник «Титан»', 0.51, 1.22, 0.23, 1.05, z, b.cream, 32);
  for (const y of [0.46, 0.72, 1.53, 1.68]) cylinder('Пояс котла', 0.53, 0.042, 0.23, y, z, steel, 32);
  cylinder('Вытяжка', 0.12, 0.98, 0.23, 2.14, z, steel, 16);
  cylinder('Труба подачи', 0.039, 2.18, 0.24, 1.53, z + 0.37, b.chrome, 12);
  box('Кран кипятка', 0.19, 0.034, 0.034, 0.55, 1.03, z, b.chrome);
  cylinder('Носик крана', 0.039, 0.09, 0.63, 1.0, z, b.chrome, 12);
  cylinder('Шток вентиля', 0.025, 0.09, 0.57, 1.07, z, steel, 12);
  box('Рукоятка', 0.035, 0.03, 0.12, 0.57, 1.12, z, b.red);
  roundedBox('Каплесборник', 0.25, 0.03, 0.30, 0.012, 0.57, 0.74, z, steel);
  for (let i = -3; i <= 3; i++) box('Прорезь поддона', 0.12, 0.003, 0.009, 0.59, 0.756, z + i * 0.029, gasket);
  for (const [diameter, x, surface] of [[0.16, 0.49, steel], [0.135, 0.512, b.white]] as const) {
    cylinder('Манометр', diameter, 0.04, x, 1.39, z, surface, 24).rotation.z = Math.PI / 2;
  }
  box('Стрелка манометра', 0.005, 0.052, 0.006, 0.535, 1.407, z, gasket).rotation.x = -0.52;

  // The dining aisle runs directly to the glazed, locked end door.
  box('Низ хвостовой двери', 1, 1.15, 0.13, 0, 0.575, 59.85, enamel, true);
  box('Верх хвостовой двери', 1, 0.29, 0.13, 0, 2.055, 59.85, enamel);
  box('Панель над хвостовой дверью', 1.04, 0.44, 0.13, 0, 2.42, 59.85, b.cream);
  box('Плафон хвостовой двери', 0.31, 0.036, 0.015, 0, 2.22, 59.74, b.lamp);
  box('Отбойная пластина хвостовой двери', 0.94, 0.21, 0.012, 0, 0.16, 59.78, steel);
  for (const side of [-1, 1]) {
    box('Торцевая стена ресторана', 1.28, 2.64, 0.13, side * 1.14, 1.32, 59.85, b.cream, true);
    box('Деревянная панель зала', 1.17, 0.85, 0.018, side * 1.12, 0.425, 59.78, b.darkWood);
    box('Стойка хвостового окна', 0.14, 0.76, 0.13, side * 0.43, 1.53, 59.85, enamel);
    box('Косяк хвостовой двери', 0.045, 2.22, 0.055, side * 0.52, 1.11, 59.775, steel);
  }
  box('Притолока хвостовой двери', 1.08, 0.05, 0.055, 0, 2.22, 59.775, steel);
  box('Ручка хвостовой двери', 0.15, 0.035, 0.08, 0.39, 1.01, 59.75, steel);
  box('Стекло хвостовой двери', 0.72, 0.76, 0.014, 0, 1.53, 59.85, b.glass);
  for (const faceZ of [59.78, 59.96]) {
    const path: Vector3[] = [];
    for (let corner = 0; corner < 4; corner++) {
      const sx = corner === 0 || corner === 3 ? 1 : -1;
      const sy = corner < 2 ? 1 : -1;
      const arc: Vector3[] = [];
      for (let i = 0; i <= 12; i++) {
        const angle = (corner + i / 12) * Math.PI / 2;
        arc.push(new Vector3(sx * 0.24 + 0.12 * Math.cos(angle), 1.53 + sy * 0.26 + 0.12 * Math.sin(angle), faceZ));
      }
      const tip = new Vector3(sx * 0.36, 1.53 + sy * 0.38, faceZ);
      const inset = MeshBuilder.CreateRibbon('Скругление проёма', { pathArray: [arc, arc.map(() => tip)], sideOrientation: Mesh.DOUBLESIDE }, scene);
      inset.parent = train;
      inset.material = enamel;
      path.push(...arc);
    }
    path.push(path[0]);
    const seal = MeshBuilder.CreateTube('Резиновая окантовка окна', { path, radius: 0.033, tessellation: 10 }, scene);
    seal.parent = train;
    seal.material = gasket;
  }

  function toggle(id: string) {
    const door = doors.get(id);
    if (!door) return;
    door.open = !door.open;
    door.remaining = 2;
  }
  function update(seconds: number, eye: Vector3 | null, speed = 0, distance = 0) {
    bridges.forEach((bridge, i) => {
      const side = i % 2 ? 1 : -1;
      const track = distance - jointCenters[Math.floor(i / 2)] - side * 2.4;
      const motion = Math.min(1, Math.max(0, speed));
      // Uneven rail joints excite a short, damped rebound at each bogie.
      // Sampling by distance keeps the motion continuous across frame rates.
      const segment = Math.floor(track / 23);
      const offset = 3 + 5 * (1 + Math.sin(segment * 17.31));
      const t = Math.max(0, track - segment * 23 - offset);
      const kick = Math.exp(-t * 0.47) * Math.sin(t * 2.1);
      const lateral = 0.012 * Math.sin(track * 0.43) + 0.006 * Math.sin(track * 1.17) + 0.013 * kick;
      const slack = 0.006 * Math.sin(track * 0.31) + 0.003 * Math.sin(track * 0.83) + 0.009 * kick;
      bridge.position.x = 1.15 + motion * lateral;
      bridge.scaling.z = 1 + motion * slack / jointHalf;
      bridge.rotation.x = motion * (0.004 * Math.sin(track * 0.95) + 0.012 * kick);
      bridge.rotation.z = motion * (0.004 * Math.sin(track * 0.52) - 0.006 * kick);
      bridge.rotation.y = motion * 0.006 * Math.sin(track * 0.35);
    });
    for (const door of doors.values()) {
      const { leaf, wall, center } = door;
      const occupied = eye && Math.abs(eye.z - leaf.position.z) < 0.35 && Math.abs(eye.x - center) < 0.67;
      const parked = center - 0.99;
      if (door.open && Math.abs(leaf.position.x - parked) < 0.001) {
        door.remaining -= seconds;
        if (door.remaining <= 0 && !occupied) door.open = false;
      }
      // Reverse a closing leaf when someone enters its swept area.
      if (occupied && !door.open && leaf.position.x < center - 0.001) {
        door.open = true;
        door.remaining = 0.25;
      }
      const target = door.open ? parked : center;
      leaf.position.x += Math.max(-1.5 * seconds, Math.min(1.5 * seconds, target - leaf.position.x));
      wall.left = leaf.position.x - 0.485;
      wall.right = leaf.position.x + 0.485;
    }
  }
  function restore(ids: string[], eye: Vector3) {
    for (const [id, door] of doors) {
      door.open = ids.includes(id) || (Math.abs(eye.z - door.leaf.position.z) < 0.31 && Math.abs(eye.x - door.center) < 0.67);
      door.remaining = 2;
    }
    update(1, null);
  }
  return { doors, bridges, toggle, update, restore };
}
