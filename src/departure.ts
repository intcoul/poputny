import { addSteeringWheel } from './taxi-steering';
import { mergeStaticParts } from './merge-static-parts';
import { Color3, DynamicTexture, Mesh, MeshBuilder, PointLight, Scene, StandardMaterial, TransformNode, Vector3 } from '@babylonjs/core';
import { courtyardPickup } from './taxi-parking';
import { createBuilders } from './world-builders';
import type { HomeArea, WorldSnapshot } from './world-contract';

type FloorSurface = { left: number; right: number; near: number; far: number; height: number };

export function createDeparture(scene: Scene, home: TransformNode, driverReady: Promise<TransformNode>) {
  const stairwell = new TransformNode('Лестница и выход из дома', scene);
  stairwell.parent = home;
  const car = new TransformNode('Приезжающее такси во дворе', scene);
  // Keep the headlight transforms in the courtyard even while the car is hidden.
  const taxiPose = new TransformNode('Положение такси и фар во дворе', scene);
  taxiPose.parent = home;
  taxiPose.position.y = -6.1;
  car.parent = taxiPose;
  car.setEnabled(false);
  const b = createBuilders(scene);
  const plaster = b.material('Стены подъезда', '#d1d0c2', 0.92);
  const lowerPaint = b.material('Окрашенный низ стен подъезда', '#7b9388', 0.88);
  const concrete = b.material('Бетон лестничных ступеней', '#999c96', 0.93);
  const steel = b.material('Поручни подъезда', '#4c5757', 0.7, 0.3);
  const doorPaint = b.material('Входная дверь подъезда', '#535f5d', 0.73, 0.2);
  const doorColors = [
    b.material('Коричневая квартирная дверь', '#71513d', 0.72),
    b.material('Бордовая квартирная дверь', '#704e4b', 0.78),
    b.material('Зелёная квартирная дверь', '#50695c', 0.82),
    doorPaint
  ];
  const exposedConcrete = b.material('Вытертый старый бетон', '#aba99a', 0.65);
  const cornerDust = b.material('Пыль в стыках площадок', '#72776c', 1);
  function paintedTexture(name: string, base: string, speckles: string, marks: string) {
    const texture = new DynamicTexture(name, { width: 512, height: 256 }, scene, false);
    const context = texture.getContext() as CanvasRenderingContext2D;
    context.fillStyle = base; context.fillRect(0, 0, 512, 256);
    context.fillStyle = speckles;
    for (let grain = 0; grain < 1800; grain++) context.fillRect(grain * 73 % 512, grain * 137 % 256, 1 + grain % 3, 1);
    context.fillStyle = marks;
    for (let scratch = 0; scratch < 38; scratch++) context.fillRect(scratch * 113 % 500, 145 + scratch * 17 % 100, 2 + scratch % 13, 1 + scratch % 3);
    texture.update();
    return texture;
  }
  plaster.albedoTexture = paintedTexture('Неровная побелка подъезда', '#d1d0c2', '#c7c8ba', '#bfc2b5');
  plaster.albedoColor = Color3.White();
  plaster.bumpTexture = b.cream.bumpTexture;
  lowerPaint.albedoTexture = paintedTexture('Старая зелёная краска со следами обуви', '#7b9388', '#82978c', '#5e776d');
  lowerPaint.albedoColor = Color3.White();
  lowerPaint.bumpTexture = b.cream.bumpTexture;
  lowerPaint.roughness = 0.78;
  const ivory = b.material('Белая краска такси', '#d7dad4', 0.36, 0.38);
  const dark = b.material('Чёрные накладки такси', '#222a2c', 0.82);
  const fabric = b.material('Сиденья ожидающего такси', '#68716f', 0.90);
  fabric.bumpTexture = b.blue.bumpTexture;
  const glass = b.material('Стёкла ожидающего такси', '#7d9297', 0.1, 0.06);
  glass.alpha = 0.16;
  glass.backFaceCulling = false;
  const tailLight = b.material('Рубиновое стекло задних огней', '#540c17', 0.14);
  tailLight.clearCoat.isEnabled = true;
  tailLight.clearCoat.intensity = 1;
  tailLight.clearCoat.roughness = 0.08;
  tailLight.emissiveColor.set(0.055, 0.001, 0.003);
  const tailStrip = b.material('Рёбра отражателя', '#7e1626', 0.18);
  tailStrip.emissiveColor.set(0.13, 0.003, 0.005);
  const headLight = b.material('Фары ожидающего такси', '#dce3d9', 0.2);
  headLight.emissiveColor.set(2 / 3, 0.58, 0.44);
  const floors: FloorSurface[] = [];
  const landingLights: PointLight[] = [];
  const landingIntensity = 1.65;
  const numberTexture = new DynamicTexture('Номера квартир и почтовых ящиков', { width: 1024, height: 128 }, scene, false);
  const numberContext = numberTexture.getContext() as CanvasRenderingContext2D;
  numberContext.fillStyle = '#535f5d';
  numberContext.fillRect(0, 0, 1024, 128);
  numberContext.fillStyle = '#eee8d8';
  numberContext.font = '58px sans-serif';
  numberContext.textAlign = 'center';
  numberContext.textBaseline = 'middle';
  for (let number = 9; number <= 18; number++) numberContext.fillText(String(number), (number - 8.5) * 102.4, 64);
  numberTexture.update();
  const numberMaterial = new StandardMaterial('Эмалированные номера', scene);
  numberMaterial.diffuseTexture = numberTexture;
  numberMaterial.specularColor = Color3.Black();
  numberMaterial.backFaceCulling = false;
  function apartmentNumber(number: number, x: number, y: number, z: number, rotation: number, width = 0.19) {
    const label = MeshBuilder.CreatePlane('Номер квартиры', { width, height: width * 0.65 }, scene);
    const left = (number - 9) / 10;
    const right = (number - 8) / 10;
    label.setVerticesData('uv', [left, 0, right, 0, right, 1, left, 1]);
    label.material = numberMaterial;
    label.position.set(x, y, z);
    label.rotation.y = rotation;
    label.parent = stairwell;
    label.isPickable = false;
  }
  let apartmentDoorOpen = false;
  let buildingDoorOpen = false;
  let taxiWaiting = false;
  const wheels: TransformNode[] = [];
  b.setGroup(stairwell);

  function floor(left: number, right: number, near: number, far: number, height: number) {
    floors.push({ left, right, near, far, height });
  }

  // Both rows of posts sit inside the concrete tread edges (x = 0.15 and 0.55).
  const leftRail = 0.07, rightRail = 0.63;
  const handrail = [new Vector3(-1.80, 0.95, 4.88), new Vector3(rightRail, 0.95, 4.88)];
  function railing(points: Vector3[]) {
    // Bend one continuous tube around the landings, rounding each welded elbow.
    const path = [points[0]];
    for (let i = 1; i < points.length - 1; i++) {
      const joint = points[i];
      const toward = (end: Vector3) => joint.add(end.subtract(joint).normalize().scale(0.032));
      const a = toward(points[i - 1]), b = toward(points[i + 1]);
      for (let j = 0; j <= 5; j++) {
        const t = j / 5;
        path.push(Vector3.Lerp(Vector3.Lerp(a, joint, t), Vector3.Lerp(joint, b, t), t));
      }
    }
    path.push(points[points.length - 1]);
    const rail = MeshBuilder.CreateTube('Лестничный поручень', { path, radius: 0.025, tessellation: 10, cap: Mesh.CAP_ALL }, scene);
    rail.parent = stairwell;
    rail.material = steel;
    rail.receiveShadows = true;
  }

  b.box('Правая стена лестничной клетки', 0.18, 8.95, 6.25, 2.49, -1.675, 6.575, plaster);
  b.box('Наружная стена лестничной клетки', 4.45, 8.95, 0.18, 0.35, -1.675, 9.61, plaster);
  b.box('Левая стена над входным коридором', 0.18, 6.35, 1.45, -1.88, -0.375, 4.225, plaster);
  b.box('Левая стена лестничной клетки', 0.18, 8.95, 4.66, -1.88, -1.675, 7.28, plaster);
  // End the slab inside the shared wall so its lit underside stays out of the apartment.
  b.box('Потолок лестничной клетки', 4.55, 0.14, 6.2, 0.35, 2.83, 6.60, plaster);
  b.box('Стена под квартирой', 4.45, 5.98, 0.16, 0.35, -3.12, 3.48, plaster);
  for (const level of [0, -3.05, -6.1]) {
    b.box('Этажная площадка', 4.0, 0.16, 1.45, 0.35, level - 0.08, 4.225, concrete);
    if (level === 0) {
      // The upper landing has a drop where the return flight ends one floor below.
      floor(-1.48, 2.18, 3.5, 4.72, level);
      floor(0.70, 2.18, 4.72, 4.95, level);
      b.box('Нижняя перекладина ограждения', rightRail + 1.80, 0.025, 0.025, (rightRail - 1.80) / 2, 0.13, 4.88, steel);
      for (let i = 0; i <= 16; i++) {
        const x = rightRail - i * (rightRail + 1.58) / 16;
        if (i % 4 === 0) {
          b.cylinder('Стойка ограждения площадки', 0.031, 0.95, x, 0.475, 4.88, steel, 10);
          b.box('Опорная пятка ограждения', 0.11, 0.025, 0.11, x, 0.013, 4.88, steel);
        } else {
          b.cylinder('Прут ограждения площадки', 0.015, 0.82, x, 0.54, 4.88, steel, 8);
        }
      }
    } else {
      floor(-1.48, 2.18, 3.5, 4.95, level);
    }
    b.box('Защитная окраска стены', 0.025, 1.22, 1.4, 2.382, level + 0.61, 4.225, lowerPaint);
    b.box('Плинтус площадки', 0.045, 0.11, 1.35, 2.362, level + 0.055, 4.225, steel);
    b.box('Кабельный короб над площадкой', 0.035, 0.045, 1.35, 2.365, level + 2.28, 4.225, plaster);
    b.box('Выключатель лестничного света', 0.04, 0.10, 0.09, 2.351, level + 1.12, 4.65, plaster);
    b.box('Клавиша выключателя', 0.014, 0.06, 0.045, 2.323, level + 1.12, 4.65, steel);
    for (const z of [3.52, 4.92]) b.box('Пыль у стыка площадки со стеной', 3.9, 0.003, 0.035, 0.35, level + 0.002, z, cornerDust);
    for (const x of [-0.65, 0.35, 1.35]) b.box('Шов плит площадки', 0.008, 0.003, 1.36, x, level + 0.002, 4.225, cornerDust);
    b.box('Поперечный стык плит площадки', 3.9, 0.003, 0.008, 0.35, level + 0.002, 4.25, cornerDust);
    b.roundedBox('Плафон на площадке', 0.32, 0.08, 0.30, 0.025, 1.2, level + 2.55, 4.1, b.lamp);
    if (level < 0) b.box('Потолок площадки', 4.0, 0.08, 1.40, 0.35, level + 2.89, 4.225, plaster);
    const light = new PointLight('Свет этажной площадки', new Vector3(1.2, level + 2.42, 4.1), scene);
    light.parent = home;
    light.diffuse = Color3.FromHexString('#ffdfad');
    light.intensity = landingIntensity;
    light.range = 8.5;
    light.renderPriority = 1;
    landingLights.push(light);
  }
  for (const [doorIndex, [level, x, number]] of [[0, -0.75, 18], [-3.05, -0.75, 13], [-3.05, 1.45, 14], [-6.1, -0.75, 9], [-6.1, 1.45, 10]].entries()) {
    b.box('Наличник соседской двери', 1.13, 2.23, 0.09, x, level + 1.12, 3.59, steel);
    b.box('Закрытая соседская дверь', 0.99, 2.09, 0.06, x, level + 1.05, 3.65, doorColors[doorIndex % doorColors.length]);
    b.box('Ручка соседской двери', 0.12, 0.035, 0.04, x + 0.34, level + 1.04, 3.71, b.chrome);
    b.box('Глазок соседской двери', 0.026, 0.026, 0.025, x, level + 1.57, 3.695, b.chrome);
    b.box('Корпус квартирного звонка', 0.075, 0.11, 0.035, x + 0.62, level + 1.43, 3.65, plaster);
    b.box('Кнопка квартирного звонка', 0.031, 0.045, 0.018, x + 0.62, level + 1.43, 3.677, steel);
    b.box('Нижняя защитная накладка двери', 0.86, 0.23, 0.015, x, level + 0.16, 3.69, steel);
    for (const y of [0.42, 1.72]) b.box('Дверная петля', 0.045, 0.12, 0.035, x - 0.48, level + y, 3.70, steel);
    apartmentNumber(number, x, level + 1.78, 3.695, Math.PI);
    b.box('Коврик перед соседской дверью', 0.73, 0.018, 0.43, x, level + 0.012, 3.96, lowerPaint);
  }
  for (let number = 9; number <= 18; number++) {
    const row = Math.floor((number - 9) / 2);
    const z = 3.82 + (number - 9) % 2 * 0.45;
    const y = -5.55 + row * 0.25;
    b.box('Почтовый ящик', 0.22, 0.23, 0.42, 2.25, y, z, doorPaint);
    b.box('Щель для писем', 0.015, 0.025, 0.29, 2.128, y + 0.06, z, steel);
    apartmentNumber(number, 2.123, y - 0.035, z, Math.PI / 2, 0.13);
    if (number === 12 || number === 17) b.box('Бумажное письмо в ящике', 0.04, 0.07, 0.17, 2.105, y + 0.063, z - 0.02, plaster);
    b.box('Замок почтового ящика', 0.018, 0.035, 0.035, 2.124, y - 0.04, z + 0.14, steel);
  }
  b.cylinder('Вертикальный стояк у стены', 0.065, 8.55, 2.33, -1.70, 9.25, steel, 8);
  for (const y of [-5.6, -3.1, -0.6, 1.9]) b.box('Хомут крепления стояка', 0.13, 0.04, 0.09, 2.36, y, 9.25, steel);
  // Flush against the plaster, with 17 cm of clearance above the green dado.
  const panelY = -3.05 + 1.22 + 0.17 + 0.32;
  b.box('Щиток связи в подъезде', 0.10, 0.64, 0.42, 2.35, panelY, 4.54, doorPaint);
  b.box('Дверца щитка связи', 0.025, 0.55, 0.35, 2.288, panelY, 4.54, steel);
  b.box('Замок щитка', 0.024, 0.05, 0.026, 2.266, panelY - 0.06, 4.66, b.chrome);
  for (const [level, z, width, height] of [[0, 4.45, 0.28, 0.13], [-3.05, 3.83, 0.16, 0.23], [-6.1, 4.64, 0.34, 0.17]]) {
    b.box('Сбитая краска у плинтуса', 0.004, height, width, 2.367, level + 0.2, z, plaster);
    b.box('Тёмная потёртость под выключателем', 0.003, 0.055, width * 0.8, 2.364, level + 0.42, z + 0.08, cornerDust);
  }
  b.box('Свежая штукатурка вокруг отремонтированного кабеля', 0.006, 0.55, 0.24, 2.395, -1.14, 4.68, plaster);
  b.box('След старого крепления щитка', 0.007, 0.18, 0.30, 2.394, -0.56, 4.54, exposedConcrete);
  b.box('Полочка над почтовыми ящиками', 0.31, 0.045, 0.53, 2.23, -4.30, 4.22, steel);
  b.cylinder('Горшок соседского растения', 0.19, 0.20, 2.19, -4.18, 4.22, b.darkWood, 12);
  b.cylinder('Земля в горшке', 0.17, 0.012, 2.19, -4.075, 4.22, cornerDust, 12);
  b.cylinder('Стебель соседского растения', 0.014, 0.34, 2.19, -3.91, 4.22, lowerPaint, 8);
  for (const [x, y, z, angle] of [[2.12, -3.94, 4.22, -0.7], [2.25, -3.87, 4.21, 0.7], [2.18, -3.78, 4.25, 0.2]]) {
    const leaf = b.sphere('Лист комнатного растения', 0.16, x, y, z, lowerPaint);
    leaf.scaling.set(0.65, 1.0, 0.18); leaf.rotation.z = angle;
  }
  const pictureTexture = new DynamicTexture('Небольшая картина речного пейзажа', { width: 256, height: 192 }, scene, false);
  const pictureContext = pictureTexture.getContext() as CanvasRenderingContext2D;
  pictureContext.fillStyle = '#b4bcb5'; pictureContext.fillRect(0, 0, 256, 192);
  pictureContext.fillStyle = '#657c6d'; pictureContext.fillRect(0, 86, 256, 106);
  pictureContext.fillStyle = '#849a9b'; pictureContext.fillRect(0, 120, 256, 42);
  pictureContext.fillStyle = '#c7c7b6';
  for (const x of [22, 39, 66, 203, 226]) pictureContext.fillRect(x, 23 + x % 17, 4, 115);
  pictureContext.fillStyle = '#4e6656';
  for (const x of [10, 30, 49, 181, 208, 231]) pictureContext.fillRect(x, 14 + x % 19, 22, 43 + x % 11);
  pictureTexture.update();
  // Match the light falloff on the surrounding plaster.
  const pictureSurface = b.material('Картина на межэтажной площадке', '#ffffff', 0.95);
  pictureSurface.albedoTexture = pictureTexture;
  b.box('Тонкая деревянная рама картины', 0.70, 0.55, 0.035, 0.35, 0.24, 9.49, b.darkWood);
  const picture = MeshBuilder.CreatePlane('Пейзаж в настенной раме', { width: 0.63, height: 0.48 }, scene);
  picture.parent = stairwell; picture.position.set(0.35, 0.24, 9.468); picture.material = pictureSurface; picture.isPickable = false;
  for (const level of [-1.525, -4.575]) {
    b.box('Межэтажная площадка', 4.0, 0.16, 1.39, 0.35, level - 0.08, 8.705, concrete);
    floor(-1.48, 2.18, 8.01, 9.40, level);
    b.box('Защитная окраска у поворота', 4.0, 1.22, 0.025, 0.35, level + 0.61, 9.50, lowerPaint);
  }
  for (let flight = 0; flight < 4; flight++) {
    const right = flight % 2 === 0;
    const startHeight = -flight * 1.525;
    const centerX = right ? 1.45 : -0.75;
    const railX = right ? rightRail : leftRail;
    const firstZ = right ? 4.95 : 8.01;
    const lastZ = right ? 8.01 : 4.95;
    const endHeight = startHeight - 1.525;
    handrail.push(new Vector3(railX, startHeight + 0.95, firstZ),
      new Vector3(railX, endHeight + 0.95, lastZ));
    for (let step = 0; step < 9; step++) {
      const height = startHeight - (step + 1) * 1.525 / 9;
      const near = right ? 4.95 + step * 0.34 : 8.01 - (step + 1) * 0.34;
      b.box('Бетонная ступень', 1.8, 0.22, 0.34, centerX, height - 0.11, near + 0.17, concrete);
      b.box('Противоскользящий край ступени', 1.72, 0.009, 0.035, centerX, height + 0.004, right ? near + 0.03 : near + 0.31, steel);
      b.box('Вытертая середина ступени', 0.46 + step % 3 * 0.07, 0.002, 0.14, centerX + (step % 2 ? 0.13 : -0.09), height + 0.002, near + 0.18, exposedConcrete);
      if ((step + flight) % 3 === 0) b.box('Небольшой скол кромки ступени', 0.08 + step % 2 * 0.06, 0.035, 0.004, centerX - 0.48 + step * 0.08, height - 0.018, right ? near + 0.342 : near - 0.002, cornerDust);
      floor(centerX - 0.73, centerX + 0.73, near, near + 0.34, height);
      if (step % 3 === 0) {
        const postHeight = 0.95 + 1.525 / 18; // tread centre is half a riser below the slope
        b.cylinder('Стойка лестничного ограждения', 0.025, postHeight, railX, height + postHeight / 2, near + 0.17, steel, 10);
        b.box('Опорная пятка ограждения', 0.11, 0.025, 0.11, railX, height + 0.013, near + 0.17, steel);
      }
    }
    const turnZ = lastZ + (right ? 0.08 : -0.08);
    handrail.push(new Vector3(railX, endHeight + 0.95, turnZ));
    if (flight < 3) handrail.push(new Vector3(right ? leftRail : rightRail, endHeight + 0.95, turnZ));
    else {
      handrail.push(new Vector3(railX, endHeight, turnZ));
      b.box('Опорная пятка ограждения', 0.11, 0.025, 0.11, railX, endHeight + 0.013, turnZ, steel);
    }
  }
  railing(handrail);
  b.box('Пол входного коридора', 2.3, 0.14, 1.45, -2.6, -6.17, 4.225, concrete);
  b.box('Потолок входного коридора', 1.95, 0.1, 1.45, -2.775, -3.45, 4.225, plaster);
  // Recess the green corridor ends into the plaster wall at x = -1.79.
  for (const z of [3.48, 4.97]) b.box('Стена входного коридора', 1.95, 2.65, 0.12, -2.775, -4.775, z, lowerPaint);
  floor(-3.9, -1.40, 3.67, 4.78, -6.1);
  b.box('Порог подъезда', 0.55, 0.06, 1.45, -3.75, -6.07, 4.225, concrete);
  b.box('Козырёк над подъездом', 1.55, 0.12, 2.15, -4.1, -3.50, 4.225, steel);
  for (const z of [3.35, 5.1]) b.box('Кронштейн козырька', 0.8, 0.045, 0.045, -3.95, -3.65, z, steel);
  b.roundedBox('Домофон подъезда', 0.06, 0.28, 0.16, 0.012, -3.79, -4.68, 5.06, doorPaint);
  b.box('Панель звонка', 0.012, 0.11, 0.06, -3.827, -4.68, 5.06, b.chrome);
  for (let button = 0; button < 6; button++) b.box('Кнопка домофона', 0.008, 0.017, 0.017, -3.836, -4.73 + Math.floor(button / 2) * 0.032, 5.04 + button % 2 * 0.035, steel);
  b.box('Решётка для обуви перед входом', 0.92, 0.025, 1.08, -4.43, -6.085, 4.225, steel);
  for (let groove = 0; groove < 9; groove++) b.box('Продольная щель придверной решётки', 0.025, 0.003, 1.0, -4.79 + groove * 0.09, -6.069, 4.225, dark);
  b.sign('Номер подъезда', ['ПОДЪЕЗД 2'], 0.75, 0.22, -3.80, -3.69, 4.225, Math.PI / 2, '#535f5d', '#eee9dc', undefined, undefined, true);

  for (const level of [-1.525, -4.575]) {
    for (let section = 0; section < 9; section++) {
      const x = -0.16 + section * 0.13;
      b.roundedBox('Секция радиатора на межэтажной площадке', 0.10, 0.48, 0.15, 0.025, x, level + 0.38, 9.36, exposedConcrete);
    }
    for (const y of [0.17, 0.59]) b.box('Коллектор отопления площадки', 1.30, 0.035, 0.045, 0.36, level + y, 9.38, steel);
    b.cylinder('Стояк отопления площадки', 0.035, 1.12, 1.05, level + 0.56, 9.38, steel, 8);
    b.box('Сервисный вентиль радиатора', 0.12, 0.06, 0.065, 1.05, level + 0.59, 9.34, doorPaint);
  }
  for (const z of [5.32, 6.0]) {
    b.box('Корпус этажного электросчётчика', 0.11, 0.63, 0.47, 2.34, 1.45, z, steel);
    b.box('Окрашенная дверца электросчётчика', 0.025, 0.55, 0.39, 2.273, 1.45, z, doorPaint);
    b.box('Окошко показаний счётчика', 0.008, 0.14, 0.23, 2.255, 1.54, z, dark);
    b.box('Светлая шкала счётчика', 0.009, 0.035, 0.17, 2.249, 1.54, z, plaster);
    b.box('Кабельный ввод в щиток', 0.035, 0.66, 0.035, 2.34, 2.09, z, plaster);
  }
  for (const z of [3.545, 4.899]) b.box('Стальная коробка входной двери', 0.08, 2.31, 0.044, -3.575, -4.945, z, steel);
  b.box('Верхняя перекладина коробки', 0.08, 0.065, 1.39, -3.575, -3.79, 4.215, steel);
  const buildingDoor = new TransformNode('Петля двери подъезда', scene);
  buildingDoor.parent = home;
  buildingDoor.metadata = { interaction: 'building-door', label: 'Открыть дверь подъезда' };
  buildingDoor.position.set(-3.66, -6.1, 3.52);
  b.setGroup(buildingDoor);
  b.roundedBox('Дверь подъезда', 0.09, 2.28, 1.39, 0.018, 0, 1.14, 0.695, doorPaint, false, 'building-door', 'Открыть дверь подъезда');
  b.box('Ручка двери подъезда', 0.10, 0.37, 0.028, -0.075, 1.04, 1.15, b.chrome, false, 'building-door', 'Открыть дверь подъезда');

  // The inside faces +X. Hardware is part of the moving leaf, the intercom stays on the wall.
  const enamel = b.material('Потёртая эмаль входной двери', '#879592', 0.65);
  enamel.albedoTexture = paintedTexture('Следы на эмали двери', '#d6dbd4', '#a2a9a3', '#848e87');
  b.roundedBox('Внутренняя обшивка двери', 0.018, 2.18, 1.28, 0.008, 0.048, 1.145, 0.695, enamel);
  b.roundedBox('Защитная пластина у ручки', 0.016, 0.65, 0.17, 0.007, 0.062, 1.07, 1.205, steel);
  for (const y of [0.88, 1.26]) {
    b.cylinder('Розетка ручки', 0.066, 0.019, 0.079, y, 1.205, b.chrome, 16).rotation.z = Math.PI / 2;
    b.cylinder('Крепление скобы', 0.032, 0.09, 0.126, y, 1.205, b.chrome, 16).rotation.z = Math.PI / 2;
  }
  b.roundedBox('Скоба двери изнутри', 0.039, 0.414, 0.039, 0.018, 0.169, 1.07, 1.205, b.chrome);
  b.cylinder('Накладка скобы', 0.043, 0.265, 0.169, 1.07, 1.205, b.rubber, 16);
  b.box('Нижняя отбойная пластина', 0.012, 0.23, 1.21, 0.063, 0.205, 0.695, steel);
  for (const z of [0.12, 0.69, 1.27]) for (const y of [0.115, 0.295]) {
    b.cylinder('Винт отбойника', 0.016, 0.006, 0.071, y, z, b.chrome, 8).rotation.z = Math.PI / 2;
  }
  for (const y of [0.28, 1.12, 1.96]) b.cylinder('Петля стальной двери', 0.035, 0.15, 0.068, y, 0.063, steel, 12);
  b.roundedBox('Корпус доводчика', 0.095, 0.105, 0.33, 0.012, 0.101, 2.158, 0.345, steel);
  b.cylinder('Ось доводчика', 0.038, 0.07, 0.123, 2.228, 0.242, b.chrome, 12);
  b.box('Рычаг доводчика', 0.028, 0.016, 0.245, 0.123, 2.262, 0.12, steel);
  b.setGroup(car);
  function carSurface(name: string, paths: Vector3[][], surface: typeof ivory, parent = car, interaction?: string) {
    const mesh = MeshBuilder.CreateRibbon(name, { pathArray: paths, sideOrientation: Mesh.DOUBLESIDE }, scene);
    mesh.parent = parent; mesh.material = surface; mesh.receiveShadows = true;
    if (interaction) mesh.metadata = { interaction, label: 'Открыть заднюю дверь такси' };
    return mesh;
  }
  function trim(name: string, points: Vector3[], radius: number, surface: typeof ivory, parent = car, interaction?: string) {
    const mesh = MeshBuilder.CreateTube(name, { path: points, radius, tessellation: 10 }, scene);
    mesh.parent = parent; mesh.material = surface; mesh.receiveShadows = true;
    if (interaction) mesh.metadata = { interaction, label: 'Открыть заднюю дверь такси' };
    return mesh;
  }
  function wheelArchHeight(z: number) {
    let height = 0.35;
    for (const wheelZ of [-1.40, 1.39]) {
      const offset = z - wheelZ;
      if (Math.abs(offset) < 0.36) height = Math.max(height, 0.31 + Math.sqrt(0.36 * 0.36 - offset * offset));
    }
    return height;
  }
  function bodyEnd(name: string, sections: number[][]) {
    const paths: Vector3[][] = [];
    for (let index = 0; index < sections.length - 1; index++) {
      const from = sections[index];
      const to = sections[index + 1];
      for (let step = 0; step < 8; step++) {
        const part = step / 8;
        const z = from[0] + (to[0] - from[0]) * part;
        const width = from[1] + (to[1] - from[1]) * part;
        const top = from[2] + (to[2] - from[2]) * part;
        const bottom = wheelArchHeight(z);
        paths.push([
          new Vector3(-width * 0.97, bottom, z), new Vector3(-width, bottom + 0.04, z),
          new Vector3(-width, top - 0.08, z), new Vector3(-width * 0.92, top, z),
          new Vector3(-width * 0.52, top + 0.027, z), new Vector3(0, top + 0.038, z),
          new Vector3(width * 0.52, top + 0.027, z), new Vector3(width * 0.92, top, z),
          new Vector3(width, top - 0.08, z), new Vector3(width, bottom + 0.04, z), new Vector3(width * 0.97, bottom, z)
        ]);
      }
    }
    carSurface(name, paths, ivory);
  }
  b.roundedBox('Днище такси', 1.64, 0.10, 4.12, 0.045, 0, 0.31, 0, dark);
  bodyEnd('Капот и передние крылья', [[1.02, 0.91, 0.89], [1.43, 0.95, 0.84], [1.95, 0.90, 0.77], [2.24, 0.76, 0.65]]);
  bodyEnd('Багажник и задние крылья', [[-2.24, 0.76, 0.68], [-2.04, 0.90, 0.78], [-1.68, 0.95, 0.86], [-1.43, 0.93, 0.91]]);
  b.roundedBox('Передний бампер такси', 1.72, 0.28, 0.27, 0.10, 0, 0.47, 2.13, ivory);
  b.roundedBox('Задний бампер такси', 1.74, 0.27, 0.25, 0.09, 0, 0.47, -2.13, ivory);
  b.roundedBox('Левая дверь кузова', 0.11, 0.53, 2.42, 0.045, -0.91, 0.64, -0.02, ivory);
  b.roundedBox('Правая передняя дверь', 0.11, 0.53, 1.20, 0.045, 0.91, 0.64, 0.47, ivory);
  const roofPaths = [[-1.16, 0.69, 1.45], [-1.0, 0.73, 1.50], [-0.65, 0.76, 1.53], [0.28, 0.75, 1.53], [0.60, 0.72, 1.50], [0.76, 0.68, 1.45]].map(([z, width, top]) => [
    new Vector3(-width, top - 0.04, z), new Vector3(-width * 0.82, top, z), new Vector3(0, top + 0.025, z), new Vector3(width * 0.82, top, z), new Vector3(width, top - 0.04, z)
  ]);
  carSurface('Плавно изогнутая крыша седана', roofPaths, ivory);
  b.roundedBox('Заднее сиденье такси', 1.5, 0.17, 0.58, 0.075, 0, 0.58, -0.85, fabric, false, 'home-taxi-seat', 'Сесть на заднее сиденье');
  b.roundedBox('Спинка заднего сиденья', 1.5, 0.61, 0.16, 0.07, 0, 0.86, -1.15, fabric, false, 'home-taxi-seat', 'Сесть на заднее сиденье');
  for (const side of [-1, 1]) {
    b.roundedBox('Переднее сиденье ожидающего такси', 0.63, 0.60, 0.2, 0.06, side * 0.43, 0.88, 0.15, fabric);
    b.roundedBox('Подголовник ожидающего такси', 0.29, 0.19, 0.14, 0.06, side * 0.43, 1.24, 0.15, fabric);
    for (const z of [-1.40, 1.39]) {
      const axle = new TransformNode('Ось колеса', scene);
      axle.parent = car;
      axle.position.set(0, 0.31, z);
      wheels.push(axle);
      b.setGroup(axle);
      const tyre = b.cylinder('Шина ожидающего такси', 0.61, 0.23, side * 0.90, 0, 0, b.rubber, 28);
      tyre.rotation.z = Math.PI / 2;
      const hub = b.cylinder('Углубление колеса такси', 0.37, 0.025, side * 1.025, 0, 0, dark, 24);
      hub.rotation.z = Math.PI / 2;
      const rim = MeshBuilder.CreateTorus('Обод литого диска такси', { diameter: 0.365, thickness: 0.025, tessellation: 24 }, scene);
      rim.rotation.z = Math.PI / 2; rim.position.set(side * 1.043, 0, 0); rim.parent = axle; rim.material = b.chrome;
      for (let spoke = 0; spoke < 5; spoke++) {
        const angle = spoke * Math.PI * 2 / 5;
        trim('Спица литого диска', [new Vector3(side * 1.047, 0, 0), new Vector3(side * 1.047, Math.sin(angle) * 0.16, Math.cos(angle) * 0.16)], 0.017, b.chrome, axle);
      }
      b.setGroup(car);
    }
    b.roundedBox('Передняя фара', 0.50, 0.15, 0.06, 0.035, side * 0.60, 0.68, 2.17, headLight);
    b.roundedBox('Уплотнитель фонаря', 0.42, 0.19, 0.05, 0.024, side * 0.65, 0.70, -2.17, b.rubber);
    b.roundedBox('Задний фонарь', 0.40, 0.17, 0.06, 0.03, side * 0.65, 0.70, -2.18, tailLight);
    for (const y of [0.681, 0.702, 0.723]) b.box('Полоса отражателя', 0.31, 0.009, 0.003, side * 0.65, y, -2.211, tailStrip);
    b.roundedBox('Зеркало такси', 0.23, 0.14, 0.25, 0.055, side * 1.02, 1.04, 0.95, ivory);
    carSurface('Наклонное переднее боковое стекло', [
      [new Vector3(side * 0.88, 0.95, -0.09), new Vector3(side * 0.87, 0.95, 1.08)],
      [new Vector3(side * 0.75, 1.47, -0.09), new Vector3(side * 0.69, 1.44, 0.75)]
    ], glass);
    trim('Передняя наклонная стойка кузова', [new Vector3(side * 0.90, 0.92, 1.13), new Vector3(side * 0.70, 1.46, 0.76)], 0.044, ivory);
    trim('Задняя наклонная стойка кузова', [new Vector3(side * 0.90, 0.92, -1.48), new Vector3(side * 0.71, 1.45, -1.15)], 0.065, ivory);
    trim('Центральная стойка кузова', [new Vector3(side * 0.92, 0.91, -0.14), new Vector3(side * 0.76, 1.49, -0.14)], 0.036, dark);
    trim('Кромка переднего бокового окна', [new Vector3(side * 0.88, 0.94, -0.09), new Vector3(side * 0.88, 0.94, 1.08), new Vector3(side * 0.70, 1.45, 0.75), new Vector3(side * 0.75, 1.48, -0.09)], 0.017, dark);
    for (const wheelZ of [-1.4, 1.39]) {
      const arch: Vector3[] = [];
      for (let step = 0; step <= 20; step++) {
        const angle = step * Math.PI / 20;
        arch.push(new Vector3(side * 0.962, 0.31 + Math.sin(angle) * 0.365, wheelZ + Math.cos(angle) * 0.365));
      }
      trim('Кузовная кромка колёсной арки', arch, 0.022, ivory);
    }
    b.roundedBox('Порог кузова под дверями', 0.10, 0.08, 1.98, 0.025, side * 0.88, 0.36, -0.02, dark);
    b.roundedBox('Ручка передней двери', 0.035, 0.035, 0.18, 0.012, side * 0.975, 0.83, 0.10, b.chrome);
  }
  carSurface('Наклонное левое заднее стекло', [
    [new Vector3(-0.89, 0.95, -1.40), new Vector3(-0.89, 0.95, -0.20)],
    [new Vector3(-0.71, 1.44, -1.13), new Vector3(-0.75, 1.48, -0.20)]
  ], glass);
  trim('Окантовка левого заднего окна', [new Vector3(-0.89, 0.95, -1.40), new Vector3(-0.89, 0.95, -0.20), new Vector3(-0.75, 1.48, -0.20), new Vector3(-0.71, 1.44, -1.13), new Vector3(-0.89, 0.95, -1.40)], 0.018, dark);
  carSurface('Изогнутое лобовое стекло', [
    [new Vector3(-0.85, 0.94, 1.14), new Vector3(0, 0.97, 1.19), new Vector3(0.85, 0.94, 1.14)],
    [new Vector3(-0.68, 1.44, 0.76), new Vector3(0, 1.49, 0.78), new Vector3(0.68, 1.44, 0.76)]
  ], glass);
  carSurface('Наклонное заднее стекло седана', [
    [new Vector3(-0.87, 0.95, -1.48), new Vector3(0, 0.98, -1.52), new Vector3(0.87, 0.95, -1.48)],
    [new Vector3(-0.69, 1.44, -1.15), new Vector3(0, 1.48, -1.17), new Vector3(0.69, 1.44, -1.15)]
  ], glass);
  for (const side of [-1, 1]) {
    trim('Дворник на лобовом стекле', [new Vector3(side * 0.18, 0.995, 1.16), new Vector3(side * 0.52, 1.06, 1.11)], 0.009, dark);
  }
  b.roundedBox('Приборная панель ожидающего такси', 1.63, 0.20, 0.38, 0.06, 0, 0.91, 1.04, dark);
  const driverOrigin = new Vector3(-0.43, 0.20, 0.28);
  const driverScale = 0.83;
  addSteeringWheel(scene, car, driverOrigin, driverScale, dark, b.chrome);
  b.roundedBox('Решётка радиатора такси', 0.75, 0.18, 0.03, 0.025, 0, 0.48, 2.19, dark);
  for (const y of [0.425, 0.48, 0.535]) b.box('Хромированная планка радиатора', 0.68, 0.016, 0.025, 0, y, 2.215, b.chrome);
  for (const side of [-1, 1]) {
    b.roundedBox('Нижний воздухозаборник такси', 0.30, 0.10, 0.035, 0.025, side * 0.62, 0.42, 2.225, dark);
    trim('Теневая линия капота такси', [new Vector3(side * 0.62, 0.915, 1.08), new Vector3(side * 0.60, 0.83, 1.74), new Vector3(side * 0.50, 0.76, 2.05)], 0.006, dark);
    trim('Нижняя поясная линия кузова', [new Vector3(side * 0.969, 0.57, -1.02), new Vector3(side * 0.969, 0.57, 0.91)], 0.012, b.chrome);
  }
  b.box('Регистрационный знак такси', 0.48, 0.11, 0.025, 0, 0.48, -2.22, b.white);
  b.roundedBox('Фонарь такси на крыше', 0.42, 0.14, 0.20, 0.045, 0, 1.64, -0.05, b.lamp);
  b.sign('Надпись на фонаре такси', ['ТАКСИ'], 0.36, 0.10, 0, 1.65, -0.154, 0, '#eee4be', '#242d2d', undefined, undefined, true);
  const taxiDoor = new TransformNode('Петля задней пассажирской двери', scene);
  taxiDoor.parent = car;
  taxiDoor.position.set(0.94, 0, -0.15);
  b.setGroup(taxiDoor);
  b.roundedBox('Задняя пассажирская дверь такси', 0.13, 0.53, 1.28, 0.045, 0, 0.64, -0.64, ivory, false, 'home-taxi-door', 'Открыть заднюю дверь такси');
  carSurface('Наклонное стекло задней пассажирской двери', [
    [new Vector3(-0.05, 0.95, -1.25), new Vector3(-0.05, 0.95, -0.05)],
    [new Vector3(-0.23, 1.44, -0.98), new Vector3(-0.19, 1.48, -0.05)]
  ], glass, taxiDoor, 'home-taxi-door');
  trim('Тонкая рамка задней пассажирской двери', [new Vector3(-0.05, 0.94, -1.25), new Vector3(-0.05, 0.94, -0.05), new Vector3(-0.19, 1.49, -0.05), new Vector3(-0.23, 1.45, -0.98), new Vector3(-0.05, 0.94, -1.25)], 0.025, dark, taxiDoor, 'home-taxi-door');
  b.roundedBox('Ручка задней пассажирской двери', 0.055, 0.045, 0.20, 0.015, 0.09, 0.86, -1.02, b.chrome, false, 'home-taxi-door', 'Открыть заднюю дверь такси');
  b.roundedBox('Внутренняя обивка задней двери', 0.025, 0.33, 1.11, 0.015, -0.081, 0.65, -0.64, fabric);
  b.setGroup(null);

  mergeStaticParts(stairwell);
  mergeStaticParts(car);
  const landingMeshes = [...stairwell.getChildMeshes(), ...buildingDoor.getChildMeshes()];
  for (const light of landingLights) light.includedOnlyMeshes = landingMeshes;
  for (const light of scene.lights) {
    if (light.name === 'Фонарь у ожидающего такси') light.includedOnlyMeshes.push(...car.getChildMeshes());
  }
  const ready = driverReady.then(driver => {
    const waitingDriver = driver.clone('Алексей за рулём ожидающего такси', car)!;
    waitingDriver.position.copyFrom(driverOrigin);
    waitingDriver.scaling.setAll(driverScale);
    scene.getLightByName('Фонарь у ожидающего такси')?.includedOnlyMeshes.push(...waitingDriver.getChildMeshes());
    for (const mesh of waitingDriver.getChildMeshes()) {
      mesh.metadata = null;
      mesh.isPickable = false;
    }
  });

  function areaAt(x: number, z: number, footY: number): HomeArea {
    if (footY > -0.5 && z < 3.5) return 'apartment';
    if (footY < -5.7 && x < -3.7) return 'courtyard';
    return 'stairwell';
  }

  function floorHeight(x: number, z: number, currentFootY: number) {
    if (Math.abs(currentFootY) < 0.25 && x >= -3.2 && x <= 3.2 && z >= -3.2 && z <= 3.2) return 0;
    if (apartmentDoorOpen && Math.abs(currentFootY) < 0.25 && x >= 0.98 && x <= 1.92 && z >= 3.2 && z <= 3.65) return 0;
    if (!buildingDoorOpen && x < -3.43 && x > -3.9 && z > 3.4 && z < 5.0 && currentFootY < -5.7) return null;
    if (Math.abs(currentFootY + 6.1) <= 0.25) {
      const courtyardPath = x >= -18.65 && x <= -3.9 && z >= -4 && z <= 5.8;
      const buildingPath = x >= -5.8 && x <= -3.9 && z >= -8 && z <= 12;
      const boardingSpace = x >= -19.45 && x <= -18.4 && z >= -0.5 && z <= 4.8;
      if (courtyardPath || buildingPath || (taxiWaiting && boardingSpace)) return -6.1;
    }
    let nearest: number | null = null;
    let difference = 0.25;
    for (const surface of floors) {
      if (x < surface.left || x > surface.right || z < surface.near || z > surface.far) continue;
      const heightDifference = Math.abs(surface.height - currentFootY);
      if (heightDifference <= difference) { nearest = surface.height; difference = heightDifference; }
    }
    return nearest;
  }

  let landingLightTime = 0;
  let landingLightTarget = landingIntensity - 0.02;

  return {
    ready, car, taxiPose,
    landingMeshes,
    floorHeight,
    areaAt,
    update(snapshot: WorldSnapshot, seconds: number) {
      landingLightTime += Math.min(seconds, 0.1);
      if (landingLightTime >= 5) {
        landingLightTime = 0;
        landingLightTarget = landingIntensity + (landingLightTarget < landingIntensity ? 0.02 : -0.02);
      }
      const entranceLight = landingLights[2];
      const brightnessStep = Math.min(seconds, 0.1) * 0.012;
      entranceLight.intensity += Math.max(-brightnessStep, Math.min(brightnessStep, landingLightTarget - entranceLight.intensity));
      apartmentDoorOpen = snapshot.apartmentDoorOpen;
      buildingDoorOpen = snapshot.buildingDoorOpen;
      taxiWaiting = snapshot.taxiStatus === 'waiting';
      const buildingTarget = buildingDoorOpen ? -1.45 : 0;
      const taxiTarget = snapshot.taxiDoorOpen ? -1.1 : 0;
      const doorStep = Math.min(seconds, 0.1) * 2;
      if (buildingDoor.rotation.y > buildingTarget) buildingDoor.rotation.y = Math.max(buildingTarget, buildingDoor.rotation.y - doorStep);
      if (buildingDoor.rotation.y < buildingTarget) buildingDoor.rotation.y = Math.min(buildingTarget, buildingDoor.rotation.y + doorStep);
      if (taxiDoor.rotation.y > taxiTarget) taxiDoor.rotation.y = Math.max(taxiTarget, taxiDoor.rotation.y - doorStep);
      if (taxiDoor.rotation.y < taxiTarget) taxiDoor.rotation.y = Math.min(taxiTarget, taxiDoor.rotation.y + doorStep);
      // Keep the dispatch wait, then cover the visible street in seven seconds.
      const pose = courtyardPickup(snapshot.taxiArrivalProgress);
      car.setEnabled(snapshot.taxiStatus !== 'uncalled');
      taxiPose.position.x = pose.x;
      taxiPose.position.z = pose.z;
      taxiPose.rotation.y = pose.yaw;
      for (const wheel of wheels) wheel.rotation.x = pose.distance / 0.305;
    }
  };
}
