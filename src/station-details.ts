import { railBallast } from './rail-ballast.ts';
import { mainPlatformSections } from './station-walk';
import { Color3, DynamicTexture, Mesh, MeshBuilder, PBRMaterial, PointLight, Scene, Texture, TransformNode, Vector3, Vector4 } from '@babylonjs/core';

export function addStationDetails(scene: Scene, station: TransformNode) {
  const details = new TransformNode('Архитектурные детали вокзала', scene);
  details.parent = station;
  let currentGroup = details;
  const meshesByMaterial = new Map<string, { parent: TransformNode; surface: PBRMaterial; meshes: Mesh[] }>();
  const stationGroups = new Map<string, TransformNode>();
  const lowCanopy = new TransformNode('Навес малой станции', scene);
  lowCanopy.parent = station;
  const vaultedCanopy = new TransformNode('Большой станционный дебаркадер', scene);
  vaultedCanopy.parent = station;

  function material(name: string, color: string, roughness: number, metallic = 0) {
    const surface = new PBRMaterial(name, scene);
    surface.albedoColor = Color3.FromHexString(color).toLinearSpace();
    surface.roughness = roughness;
    surface.metallic = metallic;
    surface.maxSimultaneousLights = 6;
    return surface;
  }

  function finish(mesh: Mesh, surface: PBRMaterial) {
    mesh.parent = currentGroup;
    mesh.material = surface;
    mesh.receiveShadows = true;
    mesh.isPickable = false;
    const key = `${currentGroup.uniqueId}:${surface.uniqueId}`;
    let batch = meshesByMaterial.get(key);
    if (!batch) {
      batch = { parent: currentGroup, surface, meshes: [] };
      meshesByMaterial.set(key, batch);
    }
    batch.meshes.push(mesh);
    return mesh;
  }

  function box(name: string, width: number, height: number, depth: number, x: number, y: number, z: number, surface: PBRMaterial) {
    const faceUV = [
      new Vector4(0, 0, width, height), new Vector4(0, 0, width, height),
      new Vector4(0, 0, depth, height), new Vector4(0, 0, depth, height),
      new Vector4(0, 0, width, depth), new Vector4(0, 0, width, depth)
    ];
    const mesh = MeshBuilder.CreateBox(name, { width, height, depth, faceUV }, scene);
    mesh.position.set(x, y, z);
    return finish(mesh, surface);
  }

  function pipe(name: string, points: number[][], radius: number, surface: PBRMaterial) {
    const path = points.map(point => new Vector3(point[0], point[1], point[2]));
    return finish(MeshBuilder.CreateTube(name, { path, radius, tessellation: 10, cap: Mesh.CAP_ALL }, scene), surface);
  }

  const plaster = material('Минеральная штукатурка вокзала', '#d2cbbb', 1);
  plaster.albedoTexture = new Texture('/textures/wall-albedo.jpg', scene);
  plaster.bumpTexture = new Texture('/textures/wall-normal.jpg', scene);
  plaster.bumpTexture.gammaSpace = false;
  plaster.bumpTexture.level = 0.2;
  plaster.emissiveColor.set(0.009, 0.012, 0.014);
  const stone = material('Светлый камень наличников', '#b9b8ad', 0.88);
  const paintedSteel = material('Сталь каркаса навеса', '#56605e', 0.6, 0.3);
  const galvanized = material('Оцинкованные водостоки', '#9caaa7', 0.47, 0.85);
  const windowFrame = material('Крашеные оконные рамы', '#c5c8c1', 0.43, 0.1);
  const window = material('Стекло тёмных станционных окон', '#17282e', 0.18);
  window.clearCoat.isEnabled = true;
  window.clearCoat.intensity = 1;
  window.clearCoat.roughness = 0.1;
  const door = material('Окрашенные станционные двери', '#34504d', 0.56, 0.2);
  const dark = material('Швы и углубления', '#242d2b', 0.9);
  const paving = material('Бетонная плитка перрона', '#8f9490', 0.82);
  paving.bumpTexture = plaster.bumpTexture;
  const platformPaving = material('Тёмная влажная плитка платформы', '#a3aaa4', 0.34);
  platformPaving.albedoTexture = new Texture('/textures/paving-albedo.jpg', scene);
  platformPaving.bumpTexture = new Texture('/textures/paving-normal.jpg', scene);
  platformPaving.bumpTexture.level = 0.28;
  platformPaving.metallicTexture = new Texture('/textures/paving-roughness.jpg', scene);
  platformPaving.useRoughnessFromMetallicTextureAlpha = false;
  platformPaving.useRoughnessFromMetallicTextureGreen = true;
  platformPaving.useMetallnessFromMetallicTextureBlue = false;
  platformPaving.clearCoat.isEnabled = true;
  platformPaving.clearCoat.intensity = 0.58;
  platformPaving.clearCoat.roughness = 0.23;
  for (const map of [platformPaving.albedoTexture, platformPaving.bumpTexture, platformPaving.metallicTexture] as Texture[]) {
    map.uScale = 5.25; map.vScale = 39; map.anisotropicFilteringLevel = 8;
  }
  for (const [left, right, near, far] of mainPlatformSections(3.15, 13.65, -12, 66)) {
    const surface = MeshBuilder.CreateGround('Мощение под станционным навесом', { width: right - left, height: far - near }, scene);
    surface.position.set((left + right) / 2, 0.040, (near + far) / 2);
    const xyz = surface.getVerticesData('position')!;
    const uv: number[] = [];
    for (let i = 0; i < xyz.length; i += 3) {
      uv.push((xyz[i] + surface.position.x - 3.15) / 10.5, (xyz[i + 2] + surface.position.z + 12) / 78);
    }
    surface.setVerticesData('uv', uv);
    finish(surface, platformPaving);
  }

  box('Штукатурная поверхность фасада', 0.045, 5.98, 33.96, 14.055, 3, -4, plaster);
  box('Верхний карниз вокзала', 0.30, 0.18, 34.3, 13.99, 5.91, -4, stone);
  box('Теневая линия карниза', 0.16, 0.035, 34.15, 14.01, 5.75, -4, dark);
  box('Плоская кровля вокзала', 7.35, 0.12, 34.35, 17.6, 6.06, -4, galvanized);
  box('Отлив цоколя', 0.20, 0.055, 34.1, 13.98, 1.22, -4, stone);
  for (const z of [-20.8, 12.8]) {
    box('Каменный угол фасада', 0.20, 5.75, 0.38, 13.98, 2.9, z, stone);
    for (let y = 0.43; y < 5.7; y += 0.52) box('Шов углового камня', 0.006, 0.012, 0.36, 13.877, y, z, dark);
    pipe('Водосточная труба вокзала', [[13.76, 5.88, z - 0.35], [13.68, 5.58, z - 0.35], [13.68, 0.35, z - 0.35], [13.67, 0.15, z - 0.35]], 0.06, galvanized);
    for (const y of [0.7, 2.6, 4.6]) box('Крепление водостока', 0.19, 0.04, 0.16, 13.76, y, z - 0.35, paintedSteel);
  }

  for (const z of [-17, -10, -3, 4, 11]) {
    box('Глубина оконного проёма', 0.014, 2.48, 1.58, 13.875, 2.8, z, window);
    for (const side of [-1, 1]) {
      box('Боковой наличник окна', 0.17, 2.94, 0.12, 13.85, 2.8, z + side * 0.98, stone);
      box('Тонкий оконный импост', 0.07, 2.5, 0.035, 13.80, 2.8, z + side * 0.41, windowFrame);
    }
    box('Оконная фрамуга', 0.08, 0.065, 1.65, 13.80, 3.57, z, windowFrame);
    box('Нижний оконный переплёт', 0.08, 0.045, 1.65, 13.80, 2.43, z, windowFrame);
    box('Каменный подоконник', 0.38, 0.12, 2.19, 13.82, 1.38, z, stone);
    box('Верхняя оконная перемычка', 0.22, 0.14, 2.17, 13.85, 4.26, z, stone);
    box('Водоотлив окна', 0.27, 0.023, 1.87, 13.76, 1.46, z, galvanized);
    box('Ручка оконной створки', 0.05, 0.12, 0.022, 13.75, 2.64, z + 0.07, galvanized);
  }

  box('Рама служебной двери', 0.21, 2.96, 2.13, 13.88, 1.51, -13.5, stone);
  box('Створки служебной двери', 0.05, 2.78, 1.91, 13.75, 1.44, -13.5, door);
  box('Стык дверных створок', 0.012, 2.75, 0.017, 13.72, 1.44, -13.5, dark);
  for (const side of [-1, 1]) {
    box('Стекло служебной двери', 0.015, 1.12, 0.72, 13.715, 1.99, -13.5 + side * 0.47, window);
    box('Защитная панель двери', 0.016, 0.35, 0.83, 13.713, 0.34, -13.5 + side * 0.47, galvanized);
    pipe('Ручка служебной двери', [[13.70, 1.12, -13.5 + side * 0.14], [13.64, 1.16, -13.5 + side * 0.14], [13.64, 1.43, -13.5 + side * 0.14], [13.70, 1.47, -13.5 + side * 0.14]], 0.012, galvanized);
  }
  box('Козырёк над служебным входом', 0.98, 0.09, 2.45, 13.60, 3.19, -13.5, paintedSteel);
  for (const z of [-14.5, -12.5]) pipe('Подкос дверного козырька', [[13.91, 2.83, z], [13.18, 3.14, z]], 0.026, paintedSteel);

  const noticeTexture = new DynamicTexture('Табличка служебного входа', { width: 512, height: 128 }, scene, false);
  const noticeContext = noticeTexture.getContext();
  noticeContext.fillStyle = '#24413f';
  noticeContext.fillRect(0, 0, 512, 128);
  noticeContext.strokeStyle = '#a4b4aa';
  noticeContext.lineWidth = 3;
  noticeContext.strokeRect(8, 8, 496, 112);
  noticeContext.font = '500 34px sans-serif';
  noticeContext.fillStyle = '#e2e5db';
  const noticeText = 'СЛУЖЕБНЫЙ ВХОД';
  noticeContext.fillText(noticeText, (512 - noticeContext.measureText(noticeText).width) / 2, 76);
  noticeTexture.update();
  const noticeMaterial = material('Эмаль служебной таблички', '#ffffff', 0.73);
  noticeMaterial.albedoTexture = noticeTexture;
  const notice = MeshBuilder.CreatePlane('Служебный вход', { width: 1.31, height: 0.33 }, scene);
  notice.position.set(13.70, 2.81, -13.5);
  notice.rotation.y = Math.PI / 2;
  finish(notice, noticeMaterial);

  currentGroup = lowCanopy;
  for (const mesh of station.getChildMeshes(true)) {
    if (['Крыша навеса', 'Швы кровли', 'Колонна навеса', 'Поперечная балка навеса'].includes(mesh.name)) finish(mesh as Mesh, mesh.material as PBRMaterial);
  }
  for (const z of [-4, 9, 22, 35, 48, 61]) {
    box('Опорная плита колонны', 0.32, 0.045, 0.32, 8.1, 0.065, z, paintedSteel);
    box('Воротник колонны навеса', 0.21, 0.12, 0.21, 8.1, 3.28, z, galvanized);
    for (const side of [-1, 1]) {
      pipe('Подкос поперечной балки', [[8.1, 3.05, z], [8.1 + side * 2.2, 3.87, z]], 0.046, paintedSteel);
      box('Фланец подкоса', 0.23, 0.025, 0.27, 8.1 + side * 2.2, 3.88, z, galvanized);
    }
    box('Корпус светильника навеса', 1.17, 0.10, 0.28, 6.2, 3.90, z, paintedSteel);
    for (const x of [5.76, 6.64]) box('Скоба плафона', 0.025, 0.06, 0.25, x, 3.83, z, galvanized);
    pipe('Кабель к светильнику', [[8.1, 3.91, z], [6.2, 3.91, z]], 0.012, dark);
    box('Крышка обслуживания опоры', 0.014, 0.29, 0.12, 8.011, 0.78, z, galvanized);
    for (const y of [0.66, 0.90]) box('Винт крышки опоры', 0.018, 0.012, 0.012, 8.000, y, z, dark);
  }
  for (const x of [3.0, 5.2, 8.1, 10.7, 12.2]) box('Продольный прогон навеса', 0.065, 0.09, 77.8, x, 4.01, 27, paintedSteel);
  for (const z of [-4, 9, 22, 35, 48]) {
    pipe('Диагональная связь навеса', [[5.2, 3.93, z], [10.7, 3.93, z + 13]], 0.022, paintedSteel);
    pipe('Обратная связь навеса', [[10.7, 3.93, z], [5.2, 3.93, z + 13]], 0.022, paintedSteel);
  }
  for (const x of [2.62, 12.58]) {
    box('Жёлоб кровли перрона', 0.18, 0.13, 78.1, x, 4.08, 27, galvanized);
    box('Внутренняя тень жёлоба', 0.13, 0.008, 78.0, x, 4.15, 27, dark);
  }
  for (const z of [-4, 35, 61]) {
    pipe('Отвод воды с крыши навеса', [[12.58, 4.03, z], [12.58, 3.89, z], [8.24, 3.83, z], [8.24, 0.16, z], [8.37, 0.09, z]], 0.042, galvanized);
    for (const y of [0.6, 2.4, 3.5]) box('Хомут трубы навеса', 0.23, 0.035, 0.12, 8.15, y, z, paintedSteel);
    box('Углубление дождеприёмника', 0.46, 0.008, 0.38, 8.42, 0.048, z, dark);
    for (const side of [-1, 1]) {
      box('Рама решётки дождеприёмника', 0.50, 0.014, 0.025, 8.42, 0.058, z + side * 0.20, galvanized);
      box('Боковая рама дождеприёмника', 0.025, 0.014, 0.38, 8.42 + side * 0.24, 0.058, z, galvanized);
    }
    for (let bar = 0; bar < 9; bar++) box('Перемычка дренажной решётки', 0.018, 0.014, 0.38, 8.22 + bar * 0.05, 0.058, z, galvanized);
  }

  currentGroup = vaultedCanopy;
  const shedRoof = material('Тёмная фальцевая кровля дебаркадера', '#48534e', 0.64, 0.40);
  shedRoof.bumpTexture = new Texture('/textures/metal-normal.jpg', scene);
  shedRoof.bumpTexture.level = 0.09;
  const shedGlass = material('Ночное остекление верхнего фонаря', '#52665f', 0.25, 0.08);
  shedGlass.alpha = 0.32;
  shedGlass.backFaceCulling = false;
  paintedSteel.emissiveColor.set(0.008, 0.010, 0.009);
  const archBases: { x: number; z: number }[] = [];
  function shedArch(z: number, inset: number) {
    const points: number[][] = [];
    for (let section = 0; section <= 20; section++) {
      const angle = section * Math.PI / 20;
      points.push([-2.4 - Math.cos(angle) * (10.5 - inset), 6.3 + Math.sin(angle) * (5.0 - inset), z]);
    }
    return points;
  }
  for (const z of [-12, -4, 9, 22, 35, 48, 61, 66]) {
    const outer = shedArch(z, 0);
    const inner = shedArch(z, 0.42);
    pipe('Верхний пояс арочной фермы', outer, 0.075, paintedSteel);
    pipe('Нижний пояс арочной фермы', inner, 0.065, paintedSteel);
    for (let section = 0; section < 20; section++) {
      pipe('Диагональ арочной фермы', [outer[section], inner[section + 1]], 0.031, galvanized);
      pipe('Вертикаль арочной фермы', [outer[section], inner[section]], 0.025, paintedSteel);
    }
    if (z !== -12 && z !== 66) {
      for (const x of [-12.9, 8.1]) {
        archBases.push({ x, z });
        box('Каменная база высокой опоры', 0.48, 0.46, 0.48, x, 0.23, z, stone);
        box('Стенка двутавровой опоры', 0.10, 5.6, 0.30, x, 3.25, z, paintedSteel);
        for (const side of [-1, 1]) box('Полка двутавровой опоры', 0.34, 5.6, 0.045, x, 3.25, z + side * 0.15, paintedSteel);
        box('Опорная капитель арки', 0.65, 0.18, 0.56, x, 6.15, z, galvanized);
      }
      pipe('Подкос у края дебаркадера', [[8.1, 4.7, z], [6.7, 7.48, z]], 0.072, paintedSteel);
      pipe('Подкос над наружным краем платформы', [[8.1, 4.8, z], [12.7, 5.9, z]], 0.065, paintedSteel);
      box('Балка бокового ската платформы', 5.2, 0.20, 0.18, 10.65, 6.13, z, paintedSteel).rotation.z = -0.07;
    }
  }
  const roofNear = shedArch(-12, 0.03).map(point => Vector3.FromArray(point));
  const roofFar = shedArch(66, 0.03).map(point => Vector3.FromArray(point));
  for (const [near, far, surface] of [[0, 8, shedRoof], [8, 12, shedGlass], [12, 20, shedRoof]] as [number, number, PBRMaterial][]) {
    finish(MeshBuilder.CreateRibbon('Протяжённая оболочка дебаркадера', { pathArray: [roofNear.slice(near, far + 1), roofFar.slice(near, far + 1)], sideOrientation: Mesh.DOUBLESIDE }, scene), surface);
  }
  for (const section of [1, 3, 5, 7, 8, 9, 10, 11, 12, 13, 15, 17, 19]) {
    pipe('Продольная связь свода', [roofNear[section].asArray(), roofFar[section].asArray()], 0.035, galvanized);
  }
  for (const z of [-12, 9, 35, 61]) {
    const left = shedArch(z, 0.16);
    const right = shedArch(Math.min(z + 13, 66), 0.16);
    for (const section of [3, 7, 12, 16]) pipe('Продольный диагональный раскос кровли', [left[section], right[section + 1]], 0.024, paintedSteel);
  }
  box('Наклонная кровля над станционными лавочками', 5.4, 0.13, 78, 10.7, 6.12, 27, shedRoof).rotation.z = -0.07;
  for (const z of [-4, 9, 22, 35, 48, 61]) {
    pipe('Подвес станционного плафона', [[6.2, 7.2, z], [6.2, 3.98, z]], 0.018, paintedSteel);
    box('Корпус подвесного плафона дебаркадера', 1.23, 0.14, 0.34, 6.2, 3.94, z, paintedSteel);
  }
  currentGroup = details;
  for (let z = -21.4; z < 11.8; z += 0.62) {
    box('Плитка вдоль фасада', 1.16, 0.018, 0.608, 13.0, 0.047, z, paving);
  }
  for (let z = -25; z < 70; z += 0.62) {
    for (const x of [2.30, 2.65]) box('Краевая плитка платформы', 0.33, 0.018, 0.605, x, 0.047, z, stone);
  }
  box('Бордюр мощения у фасада', 0.09, 0.025, 33.9, 12.37, 0.046, -4.8, stone);
  for (const z of [-11.8, 2, 26, 43, 57]) {
    for (const x of [9.38, 11.02]) {
      const direction = z === -11.8 ? -1 : 1;
      pipe('Подлокотник станционной лавочки', [[x, 0.50, z - direction * 0.19], [x, 0.71, z - direction * 0.19], [x, 0.74, z + direction * 0.18], [x, 0.61, z + direction * 0.21]], 0.025, paintedSteel);
    }
    for (const offset of [-0.08, 0.08]) box('Зазор между досками сиденья', 1.76, 0.004, 0.009, 10.2, 0.512, z + offset, dark);
    for (const y of [0.67, 0.82]) box('Зазор между досками спинки', 1.76, 0.009, 0.004, 10.2, y, z + (z === -11.8 ? -0.208 : 0.208), dark);
    const opening = MeshBuilder.CreateCylinder('Открытая горловина урны', { diameter: 0.375, height: 0.008, tessellation: 20 }, scene);
    opening.position.set(11.7, 0.653, z);
    finish(opening, dark);
    const rim = MeshBuilder.CreateTorus('Кромка станционной урны', { diameter: 0.414, thickness: 0.022, tessellation: 20 }, scene);
    rim.position.set(11.7, 0.66, z);
    finish(rim, galvanized);
  }

  const paper = material('Кремовая бумага объявлений', '#d6ccb5', 0.95);
  for (const z of [9, 48]) {
    pipe('Крепление станционного громкоговорителя', [[8.1, 3.10, z], [8.30, 3.10, z], [8.30, 3.02, z]], 0.022, paintedSteel);
    box('Корпус станционного громкоговорителя', 0.17, 0.20, 0.20, 8.30, 3.02, z, paintedSteel);
    for (const side of [-1, 1]) {
      const horn = MeshBuilder.CreateCylinder('Раструб станционного громкоговорителя', { diameterTop: 0.12, diameterBottom: 0.30, height: 0.24, tessellation: 16 }, scene);
      horn.position.set(8.30, 3.02, z + side * 0.18);
      horn.rotation.x = -side * Math.PI / 2;
      finish(horn, galvanized);
      const mouth = MeshBuilder.CreateCylinder('Тёмная глубина звукового раструба', { diameter: 0.265, height: 0.006, tessellation: 16 }, scene);
      mouth.position.set(8.30, 3.02, z + side * 0.303);
      mouth.rotation.x = -side * Math.PI / 2;
      finish(mouth, dark);
    }
    pipe('Провод громкоговорителя по опоре', [[8.16, 3.10, z], [8.16, 3.76, z]], 0.008, dark);
  }
  for (const z of [22, 48]) {
    box('Рамка технического люка в мощении', 0.80, 0.012, 1.12, 12.65, 0.054, z, galvanized);
    box('Крышка технического люка перрона', 0.72, 0.009, 1.04, 12.65, 0.064, z, paintedSteel);
    box('Утопленная ручка технического люка', 0.13, 0.004, 0.025, 12.65, 0.071, z + 0.36, dark);
  }
  const wood = material('Рейки ночного вокзала', '#8b7252', 0.86);
  const warmGlass = material('Матовое стекло малых ламп', '#eed5a5', 0.6);
  warmGlass.emissiveColor.set(0.45, 0.30, 0.12);
  const roofCover = material('Матовая кровля станционных зданий', '#626d66', 0.86);
  pipe('Кронштейн фонаря фасада', [[13.8, 3.6, -7], [12.7, 3.6, -7]], 0.04, paintedSteel);
  box('Матовый плафон фонаря фасада', 0.50, 0.12, 0.32, 12.7, 3.53, -7, warmGlass);
  const riverWater = material('Тёмная вода у Речной', '#263a34', 0.24);
  riverWater.environmentIntensity = 0.05;

  function plaque(name: string, lines: string[], width: number, height: number, x: number, y: number, z: number, rotation = Math.PI / 2) {
    const texture = new DynamicTexture(name, { width: 512, height: 256 }, scene, false);
    const context = texture.getContext() as unknown as CanvasRenderingContext2D;
    context.fillStyle = '#ded4bc';
    context.fillRect(0, 0, 512, 256);
    context.fillStyle = '#39423b';
    context.textAlign = 'center';
    lines.forEach((line, index) => {
      context.font = `${Math.min(35, 455 / line.length * 1.6)}px Arial`;
      context.fillText(line, 256, 256 * (index + 0.7) / lines.length);
    });
    texture.update();
    const surface = material(name, '#ffffff', 0.88);
    surface.albedoTexture = texture;
    const mesh = MeshBuilder.CreatePlane(name, { width, height }, scene);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotation;
    return finish(mesh, surface);
  }

  box('Тёмная ниша закрытой кассы', 0.05, 1.35, 1.60, 13.25, 1.76, -20.2, dark);
  for (const z of [-21.04, -19.36]) box('Боковой профиль кассового окна', 0.11, 1.46, 0.06, 13.18, 1.76, z, windowFrame);
  for (const y of [1.03, 2.49]) box('Обвязка кассового окна', 0.11, 0.06, 1.74, 13.18, y, -20.2, windowFrame);
  for (let slat = 0; slat < 17; slat++) box('Ребро закрытой кассовой шторы', 0.035, 0.064, 1.57, 13.18, 1.17 + slat * 0.074, -20.2, galvanized);
  box('Кассовый подоконник', 0.43, 0.07, 1.84, 13.07, 1.04, -20.2, stone);
  pipe('Ручка кассовой шторы', [[13.14, 1.18, -20.31], [13.09, 1.18, -20.31], [13.09, 1.18, -20.09], [13.14, 1.18, -20.09]], 0.009, galvanized);
  plaque('Часы работы кассы', ['КАССА', 'ОТКРЫВАЕТСЯ В 07:00'], 1.20, 0.35, 13.10, 2.76, -20.2);
  box('Рамка информационного стенда', 0.10, 1.10, 1.55, 2.88, 1.78, -20, windowFrame);
  box('Пробковая подложка стенда', 0.014, 1.0, 1.45, 2.94, 1.78, -20, wood);
  plaque('Объявление на стенде', ['ЗАЛ ОЖИДАНИЯ', 'ОТКРЫТ КРУГЛОСУТОЧНО'], 0.80, 0.68, 2.96, 1.80, -20, -Math.PI / 2);
  for (const z of [-20.55, -19.45]) {
    box('Небольшой лист на стенде', 0.012, 0.35, 0.22, 2.957, 1.53, z, paper);
    box('Кнопка крепления объявления', 0.019, 0.014, 0.014, 2.966, 1.68, z, galvanized);
  }
  for (const x of [3.35, 12.75]) {
    const side = x < 7.5 ? 1 : -1;
    for (const z of [-18.46, -17.25, -16.04]) {
      pipe('Подлокотник скамьи вестибюля', [[x - side * 0.20, 0.60, z], [x - side * 0.20, 0.77, z], [x + side * 0.22, 0.77, z], [x + side * 0.22, 0.55, z]], 0.019, galvanized);
    }
    for (const z of [-18.08, -17.25, -16.42]) box('Разделительный шов сиденья', 0.48, 0.004, 0.012, x, 0.557, z, dark);
  }
  const hallPlan = new DynamicTexture('Схема входного зала', { width: 1024, height: 768 }, scene, false);
  const plan = hallPlan.getContext();
  plan.fillStyle = '#ddd8c5'; plan.fillRect(0, 0, 1024, 768);
  plan.fillStyle = '#354c46'; plan.font = 'bold 46px Arial'; plan.fillText('СХЕМА ВОКЗАЛА', 275, 66);
  plan.lineWidth = 12; plan.strokeStyle = '#67736b'; plan.strokeRect(100, 155, 824, 440);
  plan.font = '29px Arial'; plan.fillText('К ПЛАТФОРМЕ', 390, 130); plan.fillText('ВХОД С УЛИЦЫ', 380, 650);
  plan.fillStyle = '#9b9b8b'; plan.fillRect(100, 380, 280, 14); plan.fillRect(620, 380, 304, 14);
  plan.fillRect(690, 415, 70, 88); plan.fillRect(130, 215, 70, 100); plan.fillRect(820, 215, 70, 100);
  plan.fillStyle = '#354c46'; plan.font = '25px Arial'; plan.fillText('ДОСМОТР', 650, 540); plan.fillText('КАССА', 730, 350);
  plan.strokeStyle = '#4f805c'; plan.lineWidth = 14; plan.beginPath(); plan.moveTo(510, 590); plan.lineTo(510, 190); plan.stroke();
  plan.beginPath(); plan.moveTo(470, 230); plan.lineTo(510, 190); plan.lineTo(550, 230); plan.stroke();
  plan.fillStyle = '#884f3e'; plan.beginPath(); plan.arc(510, 565, 15, 0, Math.PI * 2); plan.fill();
  plan.font = '23px Arial'; plan.fillText('ВЫ ЗДЕСЬ', 550, 580);
  hallPlan.update();
  const planSurface = material('Печатная схема в раме', '#ffffff', 0.92);
  planSurface.albedoTexture = hallPlan;
  box('Рама схемы зала', 0.08, 0.92, 1.24, 2.87, 1.83, -26.0, windowFrame);
  const planMesh = MeshBuilder.CreatePlane('Схема вокзала у входа', { width: 1.17, height: 0.86 }, scene);
  planMesh.position.set(2.922, 1.83, -26.0); planMesh.rotation.y = -Math.PI / 2;
  finish(planMesh, planSurface);

  box('Сложенная газета на скамье', 0.32, 0.018, 0.24, 3.35, 0.565, -17.9, paper);
  for (let line = 0; line < 6; line++) box('Колонки газетной страницы', 0.23, 0.001, 0.005, 3.35, 0.576, -17.98 + line * 0.026, dark);

  const yardBallast = railBallast(scene, 'Щебень соседних станционных путей', 1.75, 80);
  const railSteel = material('Шлифованная головка станционного рельса', '#84918d', 0.24, 0.85);
  {
    const track = -28.5, start = -70, end = 110;
    const near = [new Vector3(track - 2.0, -1.3, start), new Vector3(track - 1.45, -0.91, start), new Vector3(track + 1.45, -0.91, start), new Vector3(track + 2.0, -1.3, start)];
    const far = near.map(point => new Vector3(point.x, point.y, end));
    finish(MeshBuilder.CreateRibbon('Профиль щебёночной насыпи соседнего пути', { pathArray: [near, far], sideOrientation: Mesh.DOUBLESIDE }, scene), yardBallast);
    for (const side of [-1, 1]) {
      box('Основание станционного рельса', 0.15, 0.025, end - start, track + side * 0.78, -0.87, (end + start) / 2, paintedSteel);
      box('Шейка станционного рельса', 0.024, 0.10, end - start, track + side * 0.78, -0.82, (end + start) / 2, paintedSteel);
      box('Светлая головка станционного рельса', 0.07, 0.03, end - start, track + side * 0.78, -0.755, (end + start) / 2, railSteel);
    }
    for (let z = -39 - 1.3 * Math.floor((-39 - start) / 1.3); z < end; z += 1.3) box('Бетонная шпала соседнего пути', 2.45, 0.12, 0.23, track, -0.91, z, paving);
    pipe('Контактный провод соседнего пути', [[track, 5.80, start], [track, 5.80, end]], 0.012, dark);
    for (const z of [-38, 20, 83]) pipe('Подвес провода соседнего пути', [[track, 7.08, z], [track, 5.8, z]], 0.013, galvanized);
  }
  for (const z of [-38, 83]) {
    for (const x of [-32, 13.9]) {
      box('Бетонная опора контактного портала', 0.30, 7.45, 0.30, x, 3.05, z, stone);
      box('Основание контактной опоры', 0.75, 0.90, 0.75, x, -0.50, z, paving);
    }
    for (const y of [6.7, 7.5]) pipe('Пояс контактного портала', [[-32, y, z], [13.9, y, z]], 0.075, paintedSteel);
    for (let x = -32; x < 13; x += 2) {
      pipe('Диагональ контактного портала', [[x, 6.7, z], [Math.min(x + 2, 13.9), 7.5, z]], 0.038, galvanized);
      pipe('Стойка контактного портала', [[x, 6.7, z], [x, 7.5, z]], 0.031, paintedSteel);
    }
    for (const track of [-28.5, -16.5, -4.5, 0]) {
      box('Траверса подвески контактного провода', 2.1, 0.10, 0.10, track, 6.55, z, paintedSteel);
      pipe('Изолятор контактной подвески', [[track, 7.5, z], [track, 6.66, z]], 0.067, dark);
    }
  }
  for (const stationName of ['Лесногорск', 'Речная', 'Тихий Бор', 'Степная', 'Белогорье']) {
    currentGroup = new TransformNode(`Приметы станции ${stationName}`, scene);
    currentGroup.parent = details;
    currentGroup.setEnabled(false);
    stationGroups.set(stationName, currentGroup);
    if (stationName === 'Лесногорск') {
      for (const side of [-1, 1]) {
        const roof = box('Скат высокой крыши городского вокзала', 4.2, 0.20, 34.8, 17.6 + side * 1.8, 6.85, -4, roofCover);
        roof.rotation.z = -side * 0.35;
      }
      for (const z of [-12, 1]) {
        box('Квадратный ризалит старого вокзала', 0.55, 1.45, 4.7, 13.86, 6.40, z, plaster);
        box('Каменная корона ризалита', 0.74, 0.18, 5.15, 13.77, 7.18, z, stone);
        for (const offset of [-1.45, 0, 1.45]) box('Верхнее окно старого вокзала', 0.04, 0.80, 0.72, 13.55, 6.48, z + offset, warmGlass);
      }

      box('Башенка старого городского вокзала', 3.6, 8.5, 4.2, 16.2, 4.25, 8.4, plaster);
      box('Карниз башенки', 4.05, 0.24, 4.6, 16.2, 8.55, 8.4, roofCover);
      for (const z of [6.8, 10.0]) {
        box('Каменная пилястра башенки', 0.24, 8.1, 0.24, 14.31, 4.10, z, stone);
        box('Узкое окно верхнего этажа', 0.03, 1.5, 0.7, 14.37, 7.0, z, warmGlass);
      }
      box('Старое кирпичное депо за вокзалом', 8.4, 4.4, 15, 26, 2.2, 38, plaster);
      for (const z of [33, 38, 43]) {
        box('Высокие ворота старого депо', 0.05, 3.4, 3.2, 21.77, 1.8, z, door);
        box('Фрамуга старого депо', 0.06, 0.65, 2.8, 21.73, 3.52, z, warmGlass);
        box('Карниз секции старого депо', 8.9, 0.18, 4.8, 26, 4.49, z, roofCover);
      }
      box('Кирпичная труба котельной', 1.15, 11.5, 1.15, 29, 5.75, 47, stone);
      box('Венец трубы котельной', 1.42, 0.25, 1.42, 29, 11.55, 47, dark);
      for (const z of [26, 50]) {
        box('Шкаф железнодорожной связи', 0.8, 1.8, 1.4, 15.6, 0.9, z, galvanized);
      }
      plaque('Памятная табличка вокзала', ['ЛЕСНОГОРСК', 'ВОКЗАЛ · 1954'], 1.0, 0.48, 13.68, 2.1, 5);
    } else if (stationName === 'Речная') {
      for (const z of [-4, 9, 22, 35, 48, 61]) {
        box('Молочная поперечная балка речного навеса', 8.4, 0.22, 0.20, 7.5, 3.76, z, windowFrame);
        box('Световая линия речного навеса', 3.5, 0.04, 0.10, 6.8, 3.62, z, warmGlass);
      }
      box('Ступенчатый объём речного вокзала', 6.2, 2.3, 12, 17.5, 7.15, -10, plaster);
      box('Плоский карниз речного вокзала', 6.7, 0.20, 12.5, 17.5, 8.39, -10, stone);
      box('Лента верхних окон речного вокзала', 0.05, 1.40, 11.3, 14.36, 7.25, -10, window);
      for (let z = -15; z <= -5; z += 2) {
        box('Свет за окном речного вокзала', 0.04, 1.22, 1.62, 14.32, 7.25, z, z % 4 === 1 ? warmGlass : window);
        box('Стойка верхнего остекления', 0.13, 1.5, 0.08, 14.29, 7.25, z + 0.88, windowFrame);
      }
      box('Широкий козырёк речного вокзала', 1.4, 0.18, 33.9, 13.45, 4.65, -4, stone);
      for (const z of [-18, -4, 10]) box('Белая горизонтальная полоса фасада', 0.08, 0.12, 10, 13.77, 1.16, z, stone);
      for (const z of [20, 35, 50]) {
        pipe('Фонарь на набережной', [[17.1, 0, z], [17.1, 4.3, z], [16.5, 4.3, z]], 0.055, paintedSteel);
        box('Плафон речного фонаря', 0.42, 0.14, 0.32, 16.45, 4.27, z, warmGlass);
      }
      box('Вода за оградой речной станции', 32, 0.05, 43, 32, -0.62, 36, riverWater);
      box('Каменный край набережной', 2.8, 0.60, 45, 15.3, -0.22, 36, roofCover);
      for (const z of [27, 38, 48]) {
        pipe('Чугунный причальный столб', [[16.0, -0.2, z], [16.0, 0.62, z]], 0.12, paintedSteel);
        pipe('Причальная перекладина', [[15.65, 0.46, z], [16.35, 0.46, z]], 0.075, paintedSteel);
      }
      box('Закрытый лодочный сарай', 5.0, 3.1, 8, 22, 0.95, 50, wood);
      box('Крыша лодочного сарая', 5.5, 0.20, 8.5, 22, 2.60, 50, roofCover);
      for (const z of [30, 34, 38, 42]) {
        pipe('Стойка ограды к реке', [[14.1, 0, z], [14.1, 1.10, z]], 0.045, paintedSteel);
      }
      for (const y of [0.52, 1.02]) pipe('Поручни ограды набережной', [[14.1, y, 30], [14.1, y, 42]], 0.035, galvanized);
      box('Настил причала', 10, 0.20, 2.5, 21, -0.12, 28, wood);
      for (const x of [17, 20, 23, 26]) {
        for (const z of [26.9, 29.1]) pipe('Сваи причала в воде', [[x, -1.1, z], [x, 0.85, z]], 0.11, wood);
      }
      box('Малый речной склад', 4.2, 2.5, 5.8, 21, 0.65, 18.8, wood);
      for (const side of [-1, 1]) {
        const roof = box('Скат крыши речного склада', 2.55, 0.17, 6.3, 21 + side * 1.05, 2.28, 18.8, roofCover);
        roof.rotation.z = -side * 0.36;
      }
      for (const z of [17.4, 20.2, 47.6, 50, 52.4]) {
        const x = z < 25 ? 18.86 : 19.46;
        box('Дощатые ворота лодочного сарая', 0.05, 2.0, 1.7, x, 0.65, z, door);
        pipe('Диагональ ворот лодочного сарая', [[x - 0.035, -0.15, z - 0.7], [x - 0.035, 1.45, z + 0.7]], 0.035, wood);
      }
      box('Дальний берег реки', 9, 1.1, 58, 49, -0.2, 35, roofCover);
      for (const [z, height] of [[16, 3.3], [34, 2.6], [49, 4.1]]) {
        box('Дом на дальнем берегу', 5.4, height, 7, 49, height / 2, z, dark);
        box('Кровля дальнего берега', 5.8, 0.18, 7.4, 49, height + 0.10, z, roofCover);
        for (const offset of [-1.8, 1.8]) box('Окно за рекой', 0.035, 0.7, 0.8, 46.28, 1.7, z + offset, warmGlass);
      }
      plaque('Направление к набережной', ['РЕЧНАЯ', 'НАБЕРЕЖНАЯ → 350 М'], 1.4, 0.44, 13.94, 1.8, 34);
    } else if (stationName === 'Тихий Бор') {
      for (const z of [-4, 9, 22, 35, 48, 61]) {
        box('Деревянная обшивка колонны лесной станции', 0.26, 3.66, 0.26, 8.1, 1.83, z, wood);
        box('Открытая деревянная балка навеса', 8.5, 0.27, 0.24, 7.5, 3.71, z, wood);
        for (const side of [-1, 1]) pipe('Широкий деревянный подкос лесного навеса', [[8.1, 2.75, z], [8.1 + side * 1.55, 3.61, z]], 0.075, wood);
      }
      for (const side of [-1, 1]) {
        const roof = box('Высокий скат деревянного вокзала', 5.1, 0.20, 35.4, 17.5 + side * 2.05, 7.10, -4, roofCover);
        roof.rotation.z = -side * 0.48;
      }
      for (const z of [-18, -10, -2, 6, 12]) {
        pipe('Деревянный подкос длинного свеса', [[13.78, 4.6, z], [12.91, 5.9, z]], 0.09, wood);
        box('Резная кромка свеса лесной станции', 0.16, 0.23, 6.6, 12.95, 5.95, z, wood);
      }
      for (const [x, z, height] of [[23, -24, 13], [27, -14, 16], [24, -3, 12], [29, 9, 18], [34, 18, 14], [40, -17, 19], [44, 2, 20]]) {
        pipe('Высокий ствол леса над крышей вокзала', [[x, 0, z], [x + 0.15, height * 0.85, z]], 0.20, wood);
        for (let tier = 0; tier < 4; tier++) {
          const crown = MeshBuilder.CreateCylinder('Сосновый лес вокруг полустанка', { diameterTop: 0.2, diameterBottom: 6.2 - tier, height: height * 0.34, tessellation: 8 }, scene);
          crown.position.set(x, height * 0.43 + tier * height * 0.15, z); finish(crown, door);
        }
      }
      for (const center of [-13.5, -6.5, 0.5, 7.5]) {
        for (let board = 0; board < 8; board++) box('Деревянная обшивка лесного вокзала', 0.06, 5.45, 0.39, 13.82, 2.88, center - 1.43 + board * 0.41, wood);
        for (const y of [1.20, 4.30]) box('Обвязка деревянного фасада', 0.11, 0.16, 3.44, 13.77, y, center, wood);
      }
      box('Деревянный павильон лесной станции', 4.8, 3.1, 10, 16.6, 1.55, 34, wood);
      for (let row = 0; row < 12; row++) box('Венец бревенчатой стены павильона', 0.14, 0.21, 10.2, 14.13, 0.15 + row * 0.25, 34, wood);
      for (const z of [31.5, 36.5]) {
        box('Резной наличник лесного павильона', 0.12, 1.45, 1.6, 14.00, 1.75, z, windowFrame);
        box('Тёплое окно лесного павильона', 0.02, 1.14, 1.29, 13.93, 1.75, z, warmGlass);
      }
      for (const side of [-1, 1]) {
        const roof = box('Скат лесного павильона', 2.8, 0.18, 10.8, 16.6 + side * 1.2, 3.65, 34, roofCover);
        roof.rotation.z = -side * 0.4;
      }
      for (const [x, z, height] of [[18, 27, 6], [22, 35, 7.5], [18.5, 43, 6.8]]) {
        pipe('Ствол сосны за станционной оградой', [[x, 0, z], [x, height * 0.85, z]], 0.13, wood);
        for (let layer = 0; layer < 3; layer++) {
          const crown = MeshBuilder.CreateCylinder('Ярус сосновой кроны', { diameterTop: 0.08, diameterBottom: 3.7 - layer * 0.8, height: 2.9, tessellation: 10 }, scene);
          crown.position.set(x, height - 2.4 + layer * 0.85, z);
          finish(crown, door);
        }
      }
      for (const start of [21, 40]) {
        for (let z = start; z <= start + 12; z += 0.55) box('Штакетник лесной станции', 0.08, 1.15, 0.17, 14.5, 0.57, z, wood);
        for (const y of [0.34, 0.82]) box('Поперечина деревянной ограды', 0.10, 0.09, 12.4, 14.55, y, start + 6, wood);
        for (const z of [start, start + 6, start + 12]) box('Столб ограды', 0.20, 1.35, 0.20, 14.5, 0.68, z, roofCover);
      }
      for (const [x, z, height] of [[24, 21, 8], [29, 29, 10], [25, 42, 8.5], [20, 49, 6], [31, 50, 10], [26, 57, 7]]) {
        pipe('Ствол ели за полустанком', [[x, 0, z], [x, height - 1, z]], 0.13, wood);
        for (let tier = 0; tier < 4; tier++) {
          const crown = MeshBuilder.CreateCylinder('Еловая лапа за полустанком', { diameterTop: 0.05, diameterBottom: 4.8 - tier * 0.9, height: height * 0.36, tessellation: 8 }, scene);
          crown.position.set(x, height * 0.32 + tier * height * 0.18, z);
          finish(crown, door);

        }
      }
      box('Поленница у лесного полустанка', 2.4, 1.2, 4.2, 18, 0.6, 46, wood);
      box('Козырёк поленницы', 2.8, 0.18, 4.6, 18, 1.34, 46, roofCover);
      for (const z of [44.4, 45.2, 46, 46.8, 47.6]) pipe('Торцы дров в поленнице', [[16.78, 0.3, z], [16.78, 0.9, z]], 0.12, stone);
      plaque('Лесная табличка', ['ТИХИЙ БОР', 'СОСНОВАЯ АЛЛЕЯ'], 1.2, 0.4, 13.9, 1.6, 34);
    } else if (stationName === 'Степная') {
      for (const z of [-4, 9, 22, 35, 48, 61]) {
        box('Побелённое основание степной опоры', 0.27, 1.35, 0.27, 8.1, 0.675, z, stone);
        box('Широкая тёмная балка степного навеса', 7.9, 0.19, 0.22, 7.5, 3.72, z, roofCover);
      }
      box('Длинный плоский парапет степного вокзала', 0.45, 0.65, 35.2, 14.0, 6.27, -4, stone);
      for (const z of [-18, -11, -4, 3, 10]) {
        box('Простая пилястра степного вокзала', 0.25, 4.7, 0.46, 13.78, 2.9, z, plaster);
        box('Наклонный солнцезащитный козырёк', 0.75, 0.10, 3.1, 13.50, 4.65, z + 1.2, roofCover).rotation.z = 0.10;
      }
      for (const [z, height] of [[-20, 10], [-13, 12], [-6, 10]]) {
        const silo = MeshBuilder.CreateCylinder('Силос старого элеватора за станцией', { diameter: 5.5, height, tessellation: 20 }, scene);
        silo.position.set(30, height / 2, z); finish(silo, stone);
        const cap = MeshBuilder.CreateCylinder('Коническая крыша силоса', { diameterTop: 0.7, diameterBottom: 5.8, height: 1.6, tessellation: 20 }, scene);
        cap.position.set(30, height + 0.8, z); finish(cap, roofCover);
        box('Вертикальная лестница элеватора', 0.08, height, 0.42, 27.19, height / 2, z, galvanized);
      }
      box('Переход элеватора над силосами', 2.6, 1.1, 20, 30, 12.4, -13, roofCover);

      for (const side of [-1, 1]) {
        for (const zSide of [-1, 1]) {
          pipe('Опора водонапорной башни', [[18 + side * 1.3, 0, 45 + zSide * 1.3], [18 + side * 0.75, 7.3, 45 + zSide * 0.75]], 0.10, paintedSteel);
          pipe('Раскос водонапорной башни', [[18 + side * 1.25, 0.5, 45 + zSide * 1.25], [18 - side * 0.75, 6.8, 45 + zSide * 0.75]], 0.055, galvanized);
        }
      }
      const tank = MeshBuilder.CreateCylinder('Резервуар степной станции', { diameter: 3.3, height: 2.4, tessellation: 20 }, scene);
      tank.position.set(18, 7.9, 45);
      finish(tank, paintedSteel);

      for (const z of [29, 32, 35, 38, 41]) {
        box('Стойка ветрозащитной стенки', 0.09, 2.4, 0.09, 14.1, 1.2, z, paintedSteel);
      }
      for (const z of [30.5, 33.5, 36.5, 39.5]) {
        box('Нижняя панель защиты от ветра', 0.06, 0.80, 2.92, 14.1, 0.45, z, wood);
        box('Верхняя панель защиты от ветра', 0.035, 1.20, 2.92, 14.1, 1.52, z, window);
        box('Верхняя обвязка ветрозащиты', 0.10, 0.08, 3.05, 14.1, 2.35, z, galvanized);
      }
      box('Насосная под водонапорной башней', 3.8, 2.2, 5.5, 19, 1.1, 52, stone);
      box('Крыша насосной', 4.2, 0.18, 5.9, 19, 2.32, 52, roofCover);
      box('Дверь насосной', 0.03, 1.8, 0.85, 17.08, 0.91, 52, door);
      pipe('Водопровод к резервуару', [[19, 0.5, 49.2], [19, 0.5, 45], [19, 7.2, 45]], 0.13, galvanized);
      box('Путейский сарай в степи', 6, 2.8, 12, 23, 1.4, 22, wood);
      for (const side of [-1, 1]) {
        const roof = box('Скат путейского сарая', 3.4, 0.16, 12.5, 23 + side * 1.5, 3.20, 22, roofCover);
        roof.rotation.z = -side * 0.28;
      }
      for (const z of [18, 22, 26]) box('Окна путейского хозяйства', 0.03, 0.7, 1.0, 19.98, 1.65, z, warmGlass);
      for (let row = 0; row < 4; row++) {
        for (let beam = 0; beam < 6 - row; beam++) box('Сложенные запасные шпалы', 2.8, 0.20, 0.26, 18.5, 0.13 + row * 0.23, 60 + beam * 0.34 + row * 0.17, dark);
      }
      for (const z of [18, 32, 46, 60]) {
        pipe('Телеграфный столб степной станции', [[33, 0, z], [33, 7.1, z]], 0.11, wood);
        box('Траверса телеграфного столба', 2.5, 0.12, 0.12, 33, 6.55, z, wood);
      }
      for (const x of [32.1, 33.9]) pipe('Провода вдоль степной станции', [[x, 6.65, 18], [x, 6.25, 25], [x, 6.65, 32], [x, 6.25, 39], [x, 6.65, 46], [x, 6.25, 53], [x, 6.65, 60]], 0.012, dark);
      plaque('Табличка степной станции', ['СТЕПНАЯ', 'ЗАЛ ОЖИДАНИЯ ←'], 1.2, 0.4, 14.02, 1.5, 34);
    } else {
      for (const x of [4.4, 10.5]) {
        box('Сплошная линия освещения городского навеса', 0.09, 0.04, 70, x, x < 8 ? 7.40 : 5.92, 26, warmGlass);
        box('Алюминиевый короб городского навеса', 0.16, 0.14, 70, x, x < 8 ? 7.49 : 6.01, 26, galvanized);
        if (x < 8) for (const z of [-4, 9, 22, 35, 48, 61]) pipe('Подвес световой линии дебаркадера', [[x, 10.05, z], [x, 7.55, z]], 0.014, paintedSteel);
      }
      box('Современный верхний зал конечной станции', 7.2, 2.9, 31.4, 17.65, 7.52, -4, window);
      box('Тонкий вынос городской кровли', 9.1, 0.20, 33.6, 17.0, 9.05, -4, galvanized);
      for (let z = -19; z <= 11; z += 3) {
        box('Вертикальный профиль городского зала', 0.18, 2.95, 0.10, 13.98, 7.52, z, windowFrame);
        box('Свет за стёклами верхнего зала', 0.035, 2.55, 2.6, 13.99, 7.52, z + 1.4, z % 2 ? window : warmGlass);
      }
      box('Световая полоса под городской кровлей', 0.08, 0.05, 32.6, 12.73, 8.94, -4, warmGlass);
      for (const z of [-38, -32]) box('Тонкая опора городского навеса', 0.10, 3.1, 0.10, 12, 1.55, z, galvanized);
      box('Городской навес у выхода', 3.6, 0.16, 7.3, 12.2, 3.13, -35, paintedSteel);
      box('Световая линия городского навеса', 0.08, 0.025, 6.6, 11.05, 3.02, -35, warmGlass);
      for (const [x, z, height, width] of [[34, 29, 21, 9], [45, 46, 32, 11], [33, 61, 17, 10], [54, 12, 27, 9], [43, -46, 24, 10]]) {
        box('Высотный силуэт Белогорья', width, height, 11, x, height / 2, z, dark);
        box('Кровля высотного дома', width + 0.3, 0.20, 11.3, x, height + 0.12, z, roofCover);
        for (let floor = 1; floor < height / 2.7; floor++) {
          for (let column = 0; column < 4; column++) {
            if ((floor + column * 2 + z) % 4 === 0) continue;
            box('Ночные окна Белогорья', 0.03, 1.15, 1.2, x - width / 2 - 0.02, floor * 2.7, z - 3.7 + column * 2.4, warmGlass);
          }
        }
      }
      box('Низкое багажное отделение конечной', 7.4, 3.2, 17, 18.5, 1.6, 39, plaster);
      box('Крыша багажного отделения', 7.8, 0.20, 17.4, 18.5, 3.32, 39, roofCover);
      for (const z of [33, 39, 45]) {
        box('Закрытые ворота багажного отделения', 0.04, 2.6, 3.4, 14.78, 1.35, z, galvanized);
        box('Ночной плафон багажного отделения', 0.06, 0.12, 1.7, 14.71, 2.9, z, warmGlass);
      }
    }
  }

  for (const { parent, surface, meshes } of meshesByMaterial.values()) {
    if (meshes.length < 2) continue;
    const merged = Mesh.MergeMeshes(meshes, true, true, undefined, false, false);
    if (!merged) continue;
    merged.name = `Вокзал · ${surface.name}`;
    merged.parent = parent;
    merged.receiveShadows = true;
    merged.isPickable = false;
  }
  const platformFacadeLight = new PointLight('Свет вдоль станционного фасада', new Vector3(12.7, 3.48, -7), scene);
  platformFacadeLight.parent = details;
  platformFacadeLight.diffuse.set(1, 0.81, 0.57);
  platformFacadeLight.intensity = 11;
  platformFacadeLight.range = 28;
  platformFacadeLight.renderPriority = 2;
  platformFacadeLight.includedOnlyMeshes = details.getChildMeshes();
  return {
    root: details, yardBallast,
    blocksArchBase(x: number, z: number) {
      const clearance = 0.48 / 2 + 0.17;
      return vaultedCanopy.isEnabled() && archBases.some(base =>
        Math.abs(x - base.x) < clearance && Math.abs(z - base.z) < clearance);
    },
    obstacles: [{ left: 12.85, right: 13.30, near: -21.13, far: -19.27 }],
    update(stationName: string) {
      const largeStation = stationName === 'Лесногорск' || stationName === 'Белогорье';
      vaultedCanopy.setEnabled(largeStation);
      lowCanopy.setEnabled(!largeStation);
      for (const [name, group] of stationGroups) group.setEnabled(name === stationName);
      const colors: Record<string, [string, string]> = {
        'Лесногорск': ['#a58b76', '#bcb5a3'],
        'Речная': ['#a3b7ad', '#c8c6b8'],
        'Тихий Бор': ['#8f7b60', '#b0a38a'],
        'Степная': ['#c3b88f', '#a9a58f'],
        'Белогорье': ['#bcc4c0', '#cbd0cb']
      };
      const palette = colors[stationName] ?? colors['Лесногорск'];
      plaster.albedoColor = Color3.FromHexString(palette[0]).toLinearSpace();
      stone.albedoColor = Color3.FromHexString(palette[1]).toLinearSpace();
    }
  };
}
