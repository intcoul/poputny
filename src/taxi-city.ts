import { Color3, DynamicTexture, Mesh, MeshBuilder, PBRMaterial, Scene, SpotLight, StandardMaterial, Texture, TransformNode, Vector3 } from '@babylonjs/core';
import { shoreBay, shoreApproach, shoreOriginZ, bayApproach, taxiRideSeconds, cityJoin, joinSeconds, leavingBay, stationOrigin, taxiBay } from './taxi-parking';
import { addCityDistance } from './city-distance';
import { addCityLandmarks } from './city-landmarks';

type DriveStage = { kind: 'drive' | 'left' | 'right'; duration: number; targets: Vector3[]; brake?: boolean };
type StopStage = { kind: 'red'; duration: number };
type RouteStage = DriveStage | StopStage;

type RoundedBox = (name: string, size: number[], position: number[], surface: PBRMaterial, parent: TransformNode, radius?: number) => Mesh;

export function createTaxiCity(scene: Scene, parent: TransformNode, taxi: TransformNode, roundedBox: RoundedBox) {
  const city = new TransformNode('Город по пути на вокзал', scene);
  city.parent = parent;
  const streets = new TransformNode('Статические улицы и кварталы', scene);
  streets.parent = city;

  function material(name: string, color: string, roughness = 0.85) {
    const surface = new PBRMaterial(name, scene);
    surface.albedoColor = Color3.FromHexString(color).toLinearSpace();
    surface.metallic = 0;
    surface.roughness = roughness;
    return surface;
  }
  function textured(name: string, textureName: string, repeatU: number, repeatV: number, tint = '#ffffff') {
    const surface = material(name, tint);
    surface.albedoTexture = new Texture(`/textures/${textureName}-albedo.jpg`, scene);
    surface.bumpTexture = new Texture(`/textures/${textureName}-normal.jpg`, scene);
    surface.bumpTexture.level = 0.22;
    for (const texture of [surface.albedoTexture, surface.bumpTexture] as Texture[]) {
      texture.uScale = repeatU;
      texture.vScale = repeatV;
      texture.anisotropicFilteringLevel = 8;
    }
    return surface;
  }
  function box(name: string, size: number[], position: number[], surface: PBRMaterial | StandardMaterial, group = streets) {
    const mesh = MeshBuilder.CreateBox(name, { width: size[0], height: size[1], depth: size[2] }, scene);
    mesh.position.set(position[0], position[1], position[2]);
    mesh.material = surface;
    mesh.parent = group;
    mesh.isPickable = false;
    mesh.receiveShadows = true;
    return mesh;
  }
  function cylinder(name: string, diameter: number, height: number, position: number[], surface: PBRMaterial, group = streets) {
    const mesh = MeshBuilder.CreateCylinder(name, { diameter, height, tessellation: 12 }, scene);
    mesh.position.set(position[0], position[1], position[2]);
    mesh.material = surface;
    mesh.parent = group;
    mesh.isPickable = false;
    return mesh;
  }

  const asphaltNorth = textured('Асфальт продольных улиц', 'asphalt', 110, 3.5, '#c3cacb');
  const asphaltWest = textured('Асфальт поперечной улицы', 'asphalt', 3.5, 120, '#c3cacb');
  const paving = textured('Тротуарная плитка', 'paving', 100, 1.5, '#d2d4cd');
  for (const asphalt of [asphaltNorth, asphaltWest]) {
    asphalt.roughness = 0.32;
    asphalt.maxSimultaneousLights = 6;
    asphalt.metallicTexture = new Texture('/textures/asphalt-roughness.jpg', scene);
    asphalt.useRoughnessFromMetallicTextureAlpha = false;
    asphalt.useRoughnessFromMetallicTextureGreen = true;
    asphalt.useMetallnessFromMetallicTextureBlue = false;
    asphalt.clearCoat.isEnabled = true;
    asphalt.clearCoat.intensity = 0.52;
    asphalt.clearCoat.roughness = 0.20;
    const roughness = asphalt.metallicTexture as Texture;
    roughness.uScale = (asphalt.albedoTexture as Texture).uScale;
    roughness.vScale = (asphalt.albedoTexture as Texture).vScale;
  }
  const grass = textured('Городские газоны', 'ground', 150, 100, '#a8b29d');
  const concrete = textured('Городской камень', 'wall', 3, 3, '#bfc4bf');
  const white = material('Разметка и оконные рамы', '#d7d7ce');
  const black = material('Тёмный пластик и шины', '#1b2225');
  const metal = material('Оцинкованные детали', '#69777c', 0.35);
  metal.metallic = 0.7;
  const windowGlass = material('Окна городских зданий', '#20323b', 0.25);
  windowGlass.metallic = 0.15;
  const facades = [textured('Штукатурка молочная', 'wall', 5, 4, '#c3c5bb'), textured('Штукатурка зелёная', 'wall', 5, 4, '#a5b4ab'), textured('Городской кирпич', 'brick', 6, 4, '#b5ada3')];
  for (const facade of facades) facade.emissiveColor.set(0.014, 0.019, 0.023);
  const warmWindow = material('Редкие ночные окна', '#b2a075');
  warmWindow.emissiveColor = new Color3(0.28, 0.21, 0.10);
  const quietWindows = [0, 1].map(index => {
    const surface = warmWindow.clone(`Отдельное ночное окно ${index + 1}`)!;
    return { surface, level: 1, target: 1, remaining: 7 + index * 11, changing: false };
  });
  scene.onBeforeRenderObservable.add(() => {
    if (!city.isEnabled()) return;
    const seconds = Math.min(scene.getEngine().getDeltaTime() / 1000, 0.1);
    for (const window of quietWindows) {
      window.remaining -= seconds;
      if (window.remaining <= 0) {
        window.changing = !window.changing;
        window.target = window.changing ? 0.82 : 1;
        window.remaining = window.changing ? 13 : 21;
      }
      window.level += Math.max(-seconds * 0.025, Math.min(seconds * 0.025, window.target - window.level));
      window.surface.emissiveColor.set(0.28 * window.level, 0.21 * window.level, 0.10 * window.level);
    }
  });
  // Leave the rail corridor beside the approach exposed below street level.
  box('Земля под первой улицей', [311, 0.15, 305], [-107.5, -0.26, -2.5], grass);
  box('Западнее путей', [128, 0.15, 665], [-406, -0.26, 177.5], grass);
  box('Восточнее путей', [443, 0.15, 360], [-41.5, -0.26, 330], grass);
  const coastVerge = box('Газон вместо путей у побережья', [79, 0.15, 665], [-302.5, -0.26, 177.5], grass, city);
  // The railway terrain streams in late during the taxi ride. Keep a lower
  // floor beneath it so the gap between the neighbourhoods never opens onto sky.
  box('Грунт ниже железнодорожной насыпи', [79, 0.15, 665], [-302.5, -1.30, 177.5], grass);
  box('Подпорная стенка западного квартала', [0.22, 1.12, 665], [-342, -0.74, 177.5], concrete);
  box('Подпорная стенка вдоль привокзальной улицы', [0.22, 1.27, 665], [-263, -0.68, 177.5], concrete);
  for (let z = 230; z <= 510; z += 4) {
    box('Стойка ограждения у путей', [0.08, 0.96, 0.08], [-263, 0.42, z], metal);
  }
  for (const y of [0.36, 0.88]) box('Ограждение у путей', [0.06, 0.06, 280], [-263, y, 370], metal);
  box('Первая улица', [10.5, 0.08, 306.5], [-1.75, -0.16, 88.25], asphaltNorth);
  box('Поперечная улица', [338, 0.08, 10.5], [-94, -0.15, 236.25], asphaltWest);
  box('Улица к вокзалу', [8.5, 0.08, 93], [-258.75, -0.16, 253.5], asphaltNorth);
  // The car takes a wide right turn across the inside corner of the two streets.
  // Continue the asphalt around the turn, flush with the longitudinal street.
  const insideCorner = { x: -254.5, z: 241.5 };
  const cornerRadius = 16;
  const cornerEdge = Array.from({ length: 13 }, (_, index) => {
    const angle = index * Math.PI / 24;
    return new Vector3(
      insideCorner.x + cornerRadius * (1 - Math.cos(angle)),
      -0.12,
      insideCorner.z + cornerRadius * (1 - Math.sin(angle))
    );
  });
  const corner = MeshBuilder.CreateRibbon('Скругление перекрёстка к вокзалу', {
    pathArray: [cornerEdge.map(point => new Vector3(point.x, point.y, insideCorner.z - 0.01)), cornerEdge],
    sideOrientation: Mesh.DOUBLESIDE
  }, scene);
  corner.material = asphaltWest;
  corner.parent = streets;
  corner.isPickable = false;
  corner.receiveShadows = true;
  box('Дорога вдоль путей', [8.5, 0.08, 152], [-258.75, -0.16, 376], asphaltNorth);
  const coastStreet = box('Продолжение улицы у побережья', [8.5, 0.08, 58], [-258.75, -0.16, 481], asphaltNorth, city);
  for (const road of [{ x: -1.75, start: -60, end: 220 }, { x: -259.75, start: 255, end: 510 }]) {
    for (const side of [-1, 1]) {
      if (road.x === -259.75 && side < 0) continue;
      const entrances = road.x === -1.75 ? side < 0 ? [[18.8, 23.2]] : [[96.8, 101.2], [202, 218]] : [];
      const segments: number[][] = [];
      let start = road.start;
      for (const [near, far] of entrances) { segments.push([start, near]); start = far; }
      segments.push([start, road.end]);
      for (const [start, end] of segments) {
        box('Тротуар вдоль улицы', [3.6, 0.18, end - start], [road.x + side * 7.2, -0.02, (start + end) / 2], paving);
        box('Бордюр вдоль улицы', [0.16, 0.24, end - start], [road.x + side * 5.34, -0.01, (start + end) / 2], concrete);
      }
    }
    for (let z = road.start; z < road.end; z += 8) box('Прерывистая осевая линия', [0.10, 0.005, 3.5], [road.x, -0.114, z], white);
  }
  for (const [start, end] of [[-236, -18], [16, 70]]) {
    for (const side of [-1, 1]) {
      box('Поперечный тротуар', [end - start, 0.18, 3.6], [(start + end) / 2, -0.02, 236.25 + side * 7.2], concrete);
      box('Поперечный бордюр', [end - start, 0.24, 0.16], [(start + end) / 2, -0.01, 236.25 + side * 5.34], concrete);
    }
    for (let x = start; x < end; x += 8) box('Поперечная осевая линия', [3.5, 0.005, 0.1], [x, -0.104, 236.25], white);
  }
  box('Стоп-линия у первого светофора', [3.4, 0.007, 0.32], [0, -0.11, 219], white);
  box('Стоп-линия перед переходом', [0.32, 0.007, 3.4], [-241, -0.10, 238], white);
  for (let stripe = 0; stripe < 10; stripe++) {
    box('Зебра первого перекрёстка', [0.55, 0.007, 3.1], [-6.2 + stripe, -0.10, 224], white);
    box('Зебра пешеходного перехода', [3.1, 0.007, 0.55], [-245, -0.10, 231.5 + stripe], white);
  }

  const treeImage = new Texture('/textures/tree-billboard.png', scene);
  treeImage.hasAlpha = true;
  const treeColor = treeImage.clone();
  treeColor.level = 0.55;
  const leaves = new StandardMaterial('Листва вдоль маршрута', scene);
  leaves.emissiveTexture = treeColor;
  leaves.emissiveColor = Color3.Black();
  leaves.diffuseColor = Color3.Black();
  leaves.opacityTexture = treeImage;
  leaves.transparencyMode = 1;
  leaves.alphaCutOff = 0.5;
  leaves.disableLighting = true;
  leaves.backFaceCulling = false;
  function tree(x: number, z: number, height = 7) {
    const trunk = cylinder('Объёмный ствол уличного дерева', 0.23, height * 0.57, [x, height * 0.285, z], facades[2]);
    trunk.rotation.z = (x % 3 - 1) * 0.025;
    for (const rotation of [0, Math.PI / 2]) {
      const mesh = MeshBuilder.CreatePlane('Уличное дерево', { width: height, height }, scene);
      mesh.position.set(x, height / 2, z);
      mesh.rotation.y = rotation;
      mesh.material = leaves;
      mesh.parent = streets;
      mesh.isPickable = false;
    }
  }
  const shopTexture = new DynamicTexture('Закрытые ночные магазины', { width: 768, height: 512 }, scene, false);
  const shopContext = shopTexture.getContext() as CanvasRenderingContext2D;
  shopContext.fillStyle = '#243533';
  shopContext.fillRect(0, 0, 768, 512);
  shopContext.textAlign = 'center';
  shopContext.textBaseline = 'middle';
  shopContext.font = '58px sans-serif';
  shopContext.fillStyle = '#d8c4a1';
  ['ХЛЕБ', 'ЦВЕТЫ', 'КНИГИ', 'АЗС · ЗАКРЫТО'].forEach((name, row) => shopContext.fillText(name, 384, row * 128 + 64));
  shopTexture.update();
  const shopSigns = new StandardMaterial('Вывески спящих магазинов', scene);
  shopSigns.diffuseTexture = shopTexture;
  shopSigns.emissiveTexture = shopTexture;
  shopSigns.emissiveColor = new Color3(0.12, 0.10, 0.075);
  shopSigns.specularColor = Color3.Black();
  const addressTexture = new DynamicTexture('Эмалированные номера городских домов', { width: 512, height: 256 }, scene, false);
  const addressContext = addressTexture.getContext() as CanvasRenderingContext2D;
  addressContext.fillStyle = '#253b46'; addressContext.fillRect(0, 0, 512, 256);
  addressContext.fillStyle = '#e4e3d4'; addressContext.font = '36px sans-serif'; addressContext.textAlign = 'center'; addressContext.textBaseline = 'middle';
  for (let number = 1; number <= 32; number++) addressContext.fillText(String(number), (number - 1) % 8 * 64 + 32, Math.floor((number - 1) / 8) * 64 + 32);
  addressTexture.update();
  const addresses = new StandardMaterial('Таблички адресов', scene);
  addresses.diffuseTexture = addressTexture; addresses.specularColor = Color3.Black();
  function building(x: number, z: number, rotation: number, index: number) {
    const group = new TransformNode('Жилой дом вдоль маршрута', scene);
    group.parent = streets;
    group.position.set(x, 0, z);
    group.rotation.y = rotation;
    const floors = 3 + index % 4 + (index % 11 === 0 ? 2 : 0);
    group.scaling.x = 0.92 + index % 5 * 0.045;
    const height = floors * 2.9;
    const facade = facades[index % facades.length];
    const hasShop = [3, 11, 19, 44, 53, 61].includes(index);
    box('Фасад жилого дома', [18, height, 9], [0, height / 2, 0], facade, group);
    box('Цоколь дома', [18.1, 0.6, 9.1], [0, 0.3, 0], concrete, group);
    box('Карниз крыши', [18.4, 0.2, 9.4], [0, height, 0], concrete, group);
    box('Внутренняя кровля за парапетом', [17.7, 0.12, 8.7], [0, height + 0.08, 0], metal, group);
    if (index % 7 === 2) {
      for (const side of [-1, 1]) {
        const roof = box('Скат крыши старого квартала', [18.8, 0.18, 5.3], [0, height + 1.0, side * 2.2], metal, group);
        roof.rotation.x = -side * 0.39;
      }
      for (const x of [-6, 5]) box('Дымовая труба над старой крышей', [0.8, 2.2, 0.8], [x, height + 1.4, 0], facade, group);
    }
    if (index % 4 === 0) {
      for (const x of [-8.8, -5.4, 5.4, 8.8]) box('Кирпичная лопатка фасада', [0.32, height, 0.22], [x, height / 2, -4.56], facade, group);
      for (let floor = 1; floor < floors; floor++) box('Каменный пояс старого дома', [18.2, 0.16, 0.25], [0, floor * 2.9, -4.57], concrete, group);
    } else if (index % 4 === 1) {
      for (const x of [-5.4, -1.8, 1.8, 5.4]) box('Вертикальный шов панелей', [0.026, height - 0.6, 0.018], [x, height / 2 + 0.3, -4.515], black, group);
      for (let floor = 1; floor < floors; floor++) box('Горизонтальный шов панелей', [17.9, 0.025, 0.018], [0, floor * 2.9 + 0.1, -4.515], black, group);
    } else if (index % 4 === 3) {
      box('Лестничная надстройка на крыше', [3.2, 1.4, 3], [-4, height + 0.7, 1.2], facade, group);
      box('Кровля лестничной надстройки', [3.5, 0.14, 3.3], [-4, height + 1.48, 1.2], metal, group);
    }
    for (let floor = 0; floor < floors; floor++) {
      for (let column = 0; column < 5; column++) {
        if (floor === 0 && column === 2) continue;
        if (hasShop && floor === 0 && column > 2) continue;
        const windowX = -7.2 + column * 3.6;
        const windowY = 1.7 + floor * 2.9;
        box('Оконная рама', [1.5, 1.55, 0.06], [windowX, windowY, -4.55], white, group);
        const quietWindow = floor === 2 && column === 3 ? index === 2 ? quietWindows[0] : index === 21 ? quietWindows[1] : null : null;
        const lit = !!quietWindow || (floor * 3 + column + index) % 17 === 0;
        box('Стекло окна', [1.34, 1.4, 0.06], [windowX, windowY, -4.60], quietWindow ? quietWindow.surface : lit ? warmWindow : windowGlass, group);
        box('Переплёт окна', [0.045, 1.4, 0.08], [windowX + 0.16, windowY, -4.64], white, group);
        box('Наружный отлив окна', [1.58, 0.05, 0.25], [windowX, windowY - 0.78, -4.65], metal, group);
        if (lit) for (const side of [-1, 1]) box('Край занавески за тёплым окном', [0.22, 1.31, 0.018], [windowX + side * 0.53, windowY, -4.642], concrete, group);
        if (floor > 0 && column % 3 === 1) {
          box('Плита балкона', [2.1, 0.14, 0.9], [windowX, windowY - 0.9, -4.9], concrete, group);
          box('Ограждение балкона', [2, 0.7, 0.07], [windowX, windowY - 0.48, -5.3], facade, group);
          box('Поручень балкона', [2.02, 0.045, 0.06], [windowX, windowY - 0.09, -5.3], metal, group);
          for (const side of [-1, 1]) box('Боковое ограждение балкона', [0.07, 0.7, 0.75], [windowX + side * 0.96, windowY - 0.48, -4.9], metal, group);
          if (index % 4 === 2) {
            box('Остекление балкона', [1.88, 1.15, 0.035], [windowX, windowY + 0.50, -5.3], windowGlass, group);
            for (const offset of [-0.92, 0, 0.92]) box('Рама застеклённого балкона', [0.045, 1.19, 0.05], [windowX + offset, windowY + 0.50, -5.33], white, group);
          }
        }
      }
    }
    if (hasShop) {
      box('Рамка закрытой витрины', [5.5, 2.5, 0.12], [5.1, 1.3, -4.65], white, group);
      box('Опущенная магазинная роллета', [5.3, 2.3, 0.08], [5.1, 1.3, -4.73], metal, group);
      for (let row = 0; row < 13; row++) box('Рёбра магазинной роллеты', [5.3, 0.025, 0.025], [5.1, 0.25 + row * 0.17, -4.79], black, group);
      box('Карниз над вывеской', [5.7, 0.12, 0.44], [5.1, 3.04, -4.75], concrete, group);
      const signRow = 3 - index % 3;
      const sign = MeshBuilder.CreatePlane('Вывеска закрытого магазина', { width: 5.4, height: 0.54 }, scene);
      sign.setVerticesData('uv', [0, signRow / 4, 1, signRow / 4, 1, (signRow + 1) / 4, 0, (signRow + 1) / 4]);
      sign.parent = group;
      sign.position.set(5.1, 2.72, -4.82);
      sign.material = shopSigns;
      sign.isPickable = false;
    }
    box('Входная дверь подъезда', [1.2, 2.1, 0.08], [0, 1.1, -4.65], windowGlass, group);
    box('Козырёк подъезда', [2, 0.12, 1.3], [0, 2.35, -4.98], concrete, group);
    box('Ступень подъезда', [1.7, 0.16, 0.9], [0, 0.08, -4.93], concrete, group);
    box('Ручка подъездной двери', [0.035, 0.3, 0.07], [0.43, 1.08, -4.73], metal, group);
    box('Домофон у входа', [0.15, 0.26, 0.06], [0.83, 1.4, -4.58], metal, group);
    box('Клавиши домофона', [0.09, 0.12, 0.018], [0.83, 1.39, -4.62], black, group);
    box('Тёплый плафон у двери', [0.32, 0.10, 0.10], [0, 2.22, -4.67], warmWindow, group);
    for (const ventX of [-6, 6]) {
      box('Продух в цоколе', [0.64, 0.30, 0.025], [ventX, 0.31, -4.57], black, group);
      for (let bar = 0; bar < 5; bar++) box('Решётка цокольного продуха', [0.035, 0.3, 0.03], [ventX - 0.26 + bar * 0.13, 0.31, -4.60], metal, group);
    }
    const address = MeshBuilder.CreatePlane('Номер дома у входа', { width: 0.34, height: 0.22 }, scene);
    const addressColumn = index % 8; const addressRow = 3 - Math.floor(index % 32 / 8);
    address.setVerticesData('uv', [addressColumn / 8, addressRow / 4, (addressColumn + 1) / 8, addressRow / 4, (addressColumn + 1) / 8, (addressRow + 1) / 4, addressColumn / 8, (addressRow + 1) / 4]);
    address.parent = group; address.material = addresses; address.position.set(0.95, 1.93, -4.63); address.isPickable = false;
    for (const pipeX of [-8.7, 8.7]) cylinder('Водосточная труба', 0.075, height, [pipeX, height / 2, -4.62], metal, group);
  }
  let houseIndex = 0;
  for (const side of [-1, 1]) {
    for (let z = -18; z < 196; z += 26) {
      building(-1.75 + side * 16, z, side * Math.PI / 2, houseIndex++);
      tree(-1.75 + side * 9.4, z + 10, 6.4 + houseIndex % 3);
    }
    for (let x = -44; x > -225; x -= 28) {
      if (x > -65 || x < -195) building(x, 236.25 + side * 16, side === 1 ? 0 : Math.PI, houseIndex);
      houseIndex++;
      tree(x + 10, 236.25 + side * 9.4, 7.1);
    }
    for (let z = 282; z < 500; z += 28) {
      building(side < 0 ? -355 : -243.75, z, side * Math.PI / 2, houseIndex++);
      tree(side < 0 ? -348 : -250.35, z + 11, 7.5);
    }
    for (let z = -30; z < 206; z += 42) {
      building(-1.75 + side * 40, z, side * Math.PI / 2, houseIndex++);
      tree(-1.75 + side * 28, z + 17, 8.5);
    }
    for (let x = -40; x > -225; x -= 42) {
      building(x, 236.25 + side * 42, side === 1 ? 0 : Math.PI, houseIndex++);
      tree(x + 17, 236.25 + side * 29, 8.5);
    }
    for (let z = 294; z < 490; z += 42) {
      building(side < 0 ? -379 : -219.75, z, side * Math.PI / 2, houseIndex++);
      tree(side < 0 ? -367 : -231.75, z + 17, 8.5);
    }
  }
  for (const x of [-21.75, -1.75, 18.25]) {
    building(x, 261, 0, houseIndex++);
    tree(x + 8, 248.5, 7.8);
  }
  for (const [x, z, rotation] of [[87, 236.25, Math.PI / 2], [-355, 236.25, -Math.PI / 2]]) {
    building(x, z, rotation, houseIndex++);
  }
  for (const [roadX, side, z] of [[-1.75, -1, 21], [-1.75, 1, 99]]) {
    box('Проезд между домами во двор', [20, 0.04, 4.4], [roadX + side * 14, -0.14, z], asphaltWest);
    for (const edge of [-1, 1]) {
      box('Край дворового проезда', [16, 0.13, 0.12], [roadX + side * 16, -0.035, z + edge * 2.28], concrete);
      box('Столб ворот внутреннего двора', [0.28, 1.35, 0.28], [roadX + side * 23, 0.675, z + edge * 2.4], metal);
    }
    box('Закрытые ворота двора', [0.10, 0.10, 4.5], [roadX + side * 23, 0.9, z], metal);
    for (let bar = 0; bar < 11; bar++) box('Прут ворот двора', [0.06, 1.10, 0.055], [roadX + side * 23, 0.62, z - 2.1 + bar * 0.42], metal);
  }
  for (const [x, z] of [[6.7, 220], [-250.3, 247], [-10.3, 178]]) {
    box('Шкаф уличной электрики', [0.62, 1.05, 0.36], [x, 0.56, z], metal);
    box('Основание электрического шкафа', [0.72, 0.10, 0.46], [x, 0.03, z], concrete);
    box('Крышка электрического шкафа', [0.69, 0.08, 0.42], [x, 1.12, z], metal);
    for (let vent = 0; vent < 5; vent++) box('Щели вентиляции шкафа', [0.32, 0.025, 0.018], [x, 0.7 + vent * 0.055, z - 0.19], black);
    box('Замок шкафа', [0.035, 0.07, 0.025], [x + 0.19, 0.48, z - 0.2], black);
  }
  for (const [x, start, end] of [[-7.3, 206, 219], [-253.9, 270, 286]]) {
    for (let z = start; z <= end; z += 2.5) box('Стойка дорожного ограждения', [0.09, 0.88, 0.09], [x, 0.44, z], metal);
    for (const y of [0.37, 0.82]) box('Поручень дорожного ограждения', [0.06, 0.07, end - start], [x, y, (start + end) / 2], metal);
  }
  box('Тротуар напротив первого поворота', [60, 0.18, 3.6], [-1.75, -0.02, 243.45], paving);
  box('Бордюр напротив первого поворота', [60, 0.24, 0.16], [-1.75, -0.01, 241.59], concrete);
  for (const [x, z] of [[-20, 219], [18, 219], [-240, 260], [-348, 216], [64, 224], [64, 250], [-348, 224], [-348, 250]]) tree(x, z, 8.8);
  for (const [x, z, rotation] of [[-10, 67, Math.PI / 2], [6.8, 143, -Math.PI / 2], [-118, 245, 0], [-205, 227.5, Math.PI], [-251, 366, -Math.PI / 2]]) {
    const bench = new TransformNode('Скамейка на тротуаре', scene);
    bench.parent = streets;
    bench.position.set(x, 0, z);
    bench.rotation.y = rotation;
    for (const legX of [-0.62, 0.62]) box('Опора скамейки', [0.12, 0.40, 0.48], [legX, 0.28, 0], metal, bench);
    for (const slatZ of [-0.18, 0, 0.18]) box('Доска сиденья', [1.65, 0.07, 0.14], [0, 0.50, slatZ], facades[2], bench);
    box('Спинка скамейки', [1.65, 0.35, 0.08], [0, 0.73, 0.23], facades[2], bench);
    box('Уличная урна', [0.38, 0.64, 0.38], [1.14, 0.39, 0], metal, bench);
    box('Отверстие урны', [0.29, 0.015, 0.29], [1.14, 0.72, 0], black, bench);
  }
  for (const [x, z] of [[-2.7, 62], [-1.2, 167], [-83, 236], [-194, 237], [-259, 329], [-258.5, 456]]) {
    const roadY = z > 230 && z < 242 ? -0.104 : -0.114;
    cylinder('Обод дорожного люка', 0.78, 0.008, [x, roadY + 0.005, z], metal);
    cylinder('Чугунная крышка люка', 0.69, 0.009, [x, roadY + 0.010, z], black);
    for (const offset of [-0.20, -0.10, 0, 0.10, 0.20]) box('Рёбра дорожного люка', [0.46, 0.004, 0.012], [x, roadY + 0.017, z + offset], metal);
  }
  for (const [x, z] of [[-10.4, 115], [7.0, 51], [-348, 398]]) {
    for (let step = 0; step < 3; step++) box('Ступень к приподнятому дворовому проходу', [1.6, 0.15, 0.42], [x, 0.15 + step * 0.15, z + step * 0.40], concrete);
    box('Подпорный край приподнятого прохода', [1.8, 0.48, 1.5], [x, 0.24, z + 1.3], concrete);
    for (const side of [-1, 1]) {
      box('Стойка перил дворовых ступеней', [0.045, 1.1, 0.045], [x + side * 0.76, 0.68, z], metal);
      box('Стойка верхних перил', [0.045, 0.95, 0.045], [x + side * 0.76, 0.97, z + 1.1], metal);
      const rail = box('Наклонный поручень дворовых ступеней', [0.045, 0.045, 1.25], [x + side * 0.76, 1.29, z + 0.55], metal);
      rail.rotation.x = -0.32;
    }
  }
  for (const [x, z, rotation] of [[-10.5, 145, Math.PI / 2], [8.0, 69, -Math.PI / 2], [-105, 226.5, Math.PI], [-184, 246.5, 0], [-348, 424, Math.PI / 2]]) {
    const garden = new TransformNode('Небольшой сад у городского тротуара', scene);
    garden.parent = streets; garden.position.set(x, 0, z); garden.rotation.y = rotation;
    box('Каменный бортик палисадника', [6.6, 0.30, 1.8], [0, 0.12, 0], concrete, garden);
    box('Земля в палисаднике', [6.34, 0.08, 1.54], [0, 0.29, 0], grass, garden);
    for (let shrub = 0; shrub < 7; shrub++) {
      const bush = MeshBuilder.CreateSphere('Разросшийся куст вдоль ограды', { diameter: 1, segments: 5 }, scene);
      bush.position.set(-2.6 + shrub * 0.85, 0.64 + shrub % 3 * 0.12, shrub % 2 * 0.35 - 0.15);
      bush.scaling.set(1.15, 0.7 + shrub % 3 * 0.16, 1.1); bush.parent = garden; bush.material = grass; bush.isPickable = false;
    }
  }
  for (const [centerX, centerZ, rotation] of [[-47, 226.8, 0], [-137, 246.2, Math.PI], [7.3, 171, Math.PI / 2]]) {
    const lights = new TransformNode('Гирлянда вдоль спящего квартала', scene);
    lights.parent = streets; lights.position.set(centerX, 0, centerZ); lights.rotation.y = rotation;
    const path: Vector3[] = [];
    for (let bulb = 0; bulb <= 16; bulb++) {
      const x = bulb - 8;
      const y = 3.8 - Math.min(bulb, 16 - bulb) * 0.065;
      path.push(new Vector3(x, y, 0));
      if (bulb > 0 && bulb < 16) {
        const globe = MeshBuilder.CreateSphere('Тёплая лампа на уличной гирлянде', { diameter: 0.11, segments: 5 }, scene);
        globe.parent = lights; globe.position.set(x, y - 0.06, 0); globe.material = warmWindow; globe.isPickable = false;
      }
    }
    const cable = MeshBuilder.CreateTube('Провод над тротуаром', { path, radius: 0.012, tessellation: 6 }, scene);
    cable.parent = lights; cable.material = black; cable.isPickable = false;
    for (const x of [-8, 8]) cylinder('Опора уличной гирлянды', 0.07, 3.8, [x, 1.9, 0], metal, lights);
  }
  for (const [x, z, rotation] of [[-9.1, 88, -Math.PI / 2], [-251.1, 405, Math.PI / 2]]) {
    const shelter = new TransformNode('Пустой остановочный павильон', scene);
    shelter.parent = streets; shelter.position.set(x, 0.10, z); shelter.rotation.y = rotation;
    box('Крыша остановочного павильона', [3.85, 0.16, 1.65], [0, 2.44, 0], metal, shelter);
    box('Световая полоса под крышей остановки', [3.30, 0.035, 0.10], [0, 2.34, 0.43], warmWindow, shelter);
    for (const post of [-1.72, 0, 1.72]) box('Стойка остановочного павильона', [0.075, 2.32, 0.075], [post, 1.16, 0.58], metal, shelter);
    box('Тёмное защитное стекло остановки', [3.35, 1.71, 0.035], [0, 1.29, 0.60], windowGlass, shelter);
    for (const y of [0.47, 2.13]) box('Поперечный профиль остановки', [3.55, 0.055, 0.065], [0, y, 0.57], metal, shelter);
    box('Сиденье пустой остановки', [2.55, 0.08, 0.38], [0, 0.48, 0.31], facades[2], shelter);
    for (const leg of [-0.96, 0.96]) box('Опора сиденья остановки', [0.09, 0.43, 0.26], [leg, 0.215, 0.31], metal, shelter);
    for (const y of [0.65, 0.79]) box('Доска спинки остановочного сиденья', [2.55, 0.11, 0.035], [0, y, 0.49], facades[2], shelter);
  }
  const gasStation = new TransformNode('Закрытая ночная АЗС', scene);
  gasStation.parent = city;
  box('Въезд и площадка АЗС', [26.5, 0.06, 16], [16.75, -0.14, 210], asphaltNorth, gasStation);
  box('Навес ночной АЗС', [13, 0.27, 10], [19, 4.1, 211], white, gasStation);
  box('Нижний край навеса', [13.15, 0.10, 10.15], [19, 3.94, 211], facades[2], gasStation);
  const canopyLight = material('Тёплые лампы пустого навеса', '#e8cc9b');
  canopyLight.emissiveColor = new Color3(1.1, 0.70, 0.30);
  for (const x of [15.5, 22.5]) {
    box('Колонна навеса', [0.30, 3.9, 0.30], [x, 1.95, 212], metal, gasStation);
    box('Подиум заправочной колонки', [1.9, 0.18, 2.2], [x, 0, 210], concrete, gasStation);
    box('Выключенная топливная колонка', [0.82, 1.5, 0.55], [x, 0.84, 210], white, gasStation);
    box('Погасший дисплей колонки', [0.55, 0.30, 0.025], [x, 1.28, 209.71], black, gasStation);
    box('Лампа под навесом', [1.2, 0.035, 0.40], [x, 3.86, 210], canopyLight, gasStation);
    const hose = MeshBuilder.CreateTube('Шланг на закрытой колонке', { path: [new Vector3(x + 0.45, 1.35, 210), new Vector3(x + 0.68, 0.64, 210), new Vector3(x + 0.58, 0.25, 210), new Vector3(x + 0.47, 0.75, 210)], radius: 0.035, tessellation: 8 }, scene);
    hose.parent = gasStation; hose.material = black; hose.isPickable = false;
  }
  box('Закрытая касса АЗС', [4.2, 2.8, 6], [27.4, 1.3, 211], facades[0], gasStation);
  box('Роллета кассы АЗС', [0.06, 1.75, 2.8], [25.26, 1.2, 211], metal, gasStation);
  const fuelSign = MeshBuilder.CreatePlane('АЗС закрыта до утра', { width: 8, height: 0.53 }, scene);
  fuelSign.parent = gasStation; fuelSign.position.set(19, 4.12, 205.84); fuelSign.material = shopSigns; fuelSign.isPickable = false;
  fuelSign.setVerticesData('uv', [0, 0, 1, 0, 1, 0.25, 0, 0.25]);
  const forecourtLight = new SpotLight('Свет пустого навеса АЗС', new Vector3(19, 3.78, 210), new Vector3(0, -1, 0), 2.75, 1, scene);
  forecourtLight.parent = city;
  forecourtLight.diffuse = new Color3(1, 0.77, 0.47);
  forecourtLight.intensity = 12;
  forecourtLight.range = 14;
  forecourtLight.radius = 0.8;
  for (const [x, z, rotation] of [[3.25, 96, 0], [3.25, 188, 0], [-111, 241.2, Math.PI / 2], [-255.0, 383, 0]]) {
    const drain = new TransformNode('Ливневый сток у бордюра', scene);
    drain.parent = streets; drain.position.set(x, -0.108, z); drain.rotation.y = rotation;
    box('Рамка ливневого стока', [0.34, 0.014, 0.62], [0, 0, 0], metal, drain);
    for (let slot = 0; slot < 6; slot++) box('Щель ливневого стока', [0.27, 0.003, 0.045], [0, 0.009, -0.25 + slot * 0.1], black, drain);
  }
  const carColors = [material('Серебристые автомобили', '#8d989d', 0.3), material('Тёмные автомобили', '#36444c', 0.3), material('Красный автомобиль', '#794743', 0.35)];
  const headlamp = material('Белый свет фар городских машин', '#eff1df', 0.22);
  headlamp.emissiveColor.set(2.0, 1.85, 1.45);
  const tailLamp = material('Тёплые задние огни городских машин', '#a42e21', 0.30);
  tailLamp.emissiveColor.set(0.65, 0.045, 0.018);
  function car(name: string, color: PBRMaterial, moving = false) {
    const group = new TransformNode(name, scene);
    group.parent = city;
    color.clearCoat.isEnabled = true;
    color.clearCoat.intensity = 0.65;
    color.clearCoat.roughness = 0.16;
    const bodySections = [[-2.12, 0.73, 0.61], [-1.75, 0.87, 0.72], [-1.10, 0.90, 0.78], [0.75, 0.89, 0.78], [1.6, 0.85, 0.69], [2.12, 0.74, 0.57]];
    const bodyPaths: Vector3[][] = [];
    for (let section = 0; section < bodySections.length - 1; section++) {
      const from = bodySections[section];
      const to = bodySections[section + 1];
      for (let part = 0; part <= 8; part++) {
        const ratio = part / 8;
        const z = from[0] + (to[0] - from[0]) * ratio;
        const width = from[1] + (to[1] - from[1]) * ratio;
        const top = from[2] + (to[2] - from[2]) * ratio;
        let bottom = 0.26;
        for (const wheelZ of [-1.26, 1.26]) {
          const offset = Math.abs(z - wheelZ);
          if (offset < 0.34) bottom = Math.max(bottom, 0.19 + Math.sqrt(0.34 ** 2 - offset ** 2));
        }
        bodyPaths.push([new Vector3(-width, bottom, z), new Vector3(-width, top - 0.08, z), new Vector3(-width * 0.88, top, z), new Vector3(0, top + 0.025, z), new Vector3(width * 0.88, top, z), new Vector3(width, top - 0.08, z), new Vector3(width, bottom, z)]);
      }
    }
    const body = MeshBuilder.CreateRibbon('Формованный кузов городского седана', { pathArray: bodyPaths, sideOrientation: Mesh.DOUBLESIDE }, scene);
    body.parent = group; body.material = color;
    const cabinPaths = [[-1.16, 0.77, 0.89], [-0.66, 0.71, 1.34], [0.42, 0.70, 1.35], [1.05, 0.78, 0.88]].map(([z, width, height]) => [new Vector3(-width, 0.79, z), new Vector3(-width, height - 0.04, z), new Vector3(0, height + 0.025, z), new Vector3(width, height - 0.04, z), new Vector3(width, 0.79, z)]);
    const cabin = MeshBuilder.CreateRibbon('Наклонные стёкла городского седана', { pathArray: cabinPaths, sideOrientation: Mesh.DOUBLESIDE }, scene);
    cabin.parent = group; cabin.material = windowGlass;
    roundedBox('Изогнутая крыша городского седана', [1.43, 0.09, 1.12], [0, 1.36, -0.12], color, group, 0.04);
    for (const side of [-1, 1]) {
      for (const [bottomZ, topZ] of [[-1.16, -0.66], [1.05, 0.42], [-0.1, -0.1]]) {
        const pillar = MeshBuilder.CreateTube('Наклонная стойка городского автомобиля', { path: [new Vector3(side * 0.79, 0.80, bottomZ), new Vector3(side * 0.70, 1.32, topZ)], radius: 0.033, tessellation: 8 }, scene);
        pillar.parent = group; pillar.material = color;
      }
      roundedBox('Наружное зеркало городского седана', [0.20, 0.12, 0.23], [side * 0.96, 0.95, 0.68], color, group, 0.05);
      for (const z of [-1.26, 1.26]) {
        const wheel = cylinder('Колесо автомобиля', 0.61, 0.18, [side * 0.88, 0.19, z], black, group);
        wheel.rotation.z = Math.PI / 2;
        const hub = cylinder('Литой диск городского седана', 0.34, 0.025, [side * 0.982, 0.19, z], metal, group);
        hub.rotation.z = Math.PI / 2;
      }
      roundedBox('Наклонный блок передней фары', [0.38, 0.14, 0.055], [side * 0.53, 0.57, 2.105], moving ? headlamp : windowGlass, group, 0.025);
      roundedBox('Красный блок заднего фонаря', [0.35, 0.14, 0.055], [side * 0.53, 0.59, -2.13], moving ? tailLamp : carColors[2], group, 0.025);
    }
    roundedBox('Нижняя решётка радиатора седана', [0.64, 0.16, 0.045], [0, 0.41, 2.13], black, group, 0.025);
    box('Номер городского автомобиля', [0.43, 0.09, 0.025], [0, 0.43, -2.14], white, group);
    if (moving) {
      const light = new SpotLight('Ближний свет движущегося автомобиля', new Vector3(0, 0.62, 2.15), new Vector3(0, -0.12, 1), 0.88, 1.8, scene);
      light.parent = group;
      light.diffuse.set(1, 0.93, 0.76);
      light.intensity = 14;
      light.range = 29;
      light.renderPriority = 1;
    }
    const carBatches = new Map<number, Mesh[]>();
    for (const mesh of group.getChildMeshes() as Mesh[]) {
      const batch = carBatches.get(mesh.material!.uniqueId) ?? [];
      batch.push(mesh);
      carBatches.set(mesh.material!.uniqueId, batch);
    }
    for (const meshes of carBatches.values()) {
      const merged = Mesh.MergeMeshes(meshes, true, true);
      if (merged) { merged.parent = group; merged.isPickable = false; merged.receiveShadows = true; }
    }
    return group;
  }
  for (const [x, z, rotation] of [[3.1, 48, 0], [-6.3, 112, Math.PI], [-88, 240.6, -Math.PI / 2], [-168, 231.8, Math.PI / 2], [-255.1, 329, 0], [-261.9, 449, Math.PI]]) {
    const parked = car('Припаркованный автомобиль', carColors[houseIndex++ % 3]);
    parked.parent = streets;
    parked.position.set(x, 0, z);
    parked.rotation.y = rotation;
  }
  const crossingCar = car('Редкий автомобиль на перекрёстке', carColors[0], true);
  const oncoming = car('Встречный автомобиль', carColors[1], true);
  oncoming.position.set(-3.5, 0, 173);
  oncoming.rotation.y = Math.PI;

  const reflectionTexture = new DynamicTexture('Размытое отражение на мокром асфальте', { width: 128, height: 128 }, scene, false);
  const reflectionContext = reflectionTexture.getContext() as CanvasRenderingContext2D;
  const reflectionGradient = reflectionContext.createRadialGradient(64, 64, 2, 64, 64, 64);
  reflectionGradient.addColorStop(0, 'rgba(255,255,255,0.55)');
  reflectionGradient.addColorStop(0.45, 'rgba(255,255,255,0.18)');
  reflectionGradient.addColorStop(1, 'rgba(255,255,255,0)');
  reflectionContext.fillStyle = reflectionGradient;
  reflectionContext.fillRect(0, 0, 128, 128);
  for (let y = 7; y < 128; y += 11) reflectionContext.clearRect(0, y, 128, 1);
  reflectionTexture.hasAlpha = true;
  reflectionTexture.update();
  const red = material('Красный сигнал', '#8a1111', 0.4);
  red.emissiveColor = new Color3(1.4, 0.025, 0.005);
  const amber = material('Жёлтый сигнал', '#a85e0c', 0.4);
  amber.emissiveColor = new Color3(1.3, 0.45, 0.005);
  const green = material('Зелёный сигнал', '#08734c', 0.4);
  green.emissiveColor = new Color3(0.01, 0.85, 0.35);
  const unlit = material('Неактивный сигнал', '#13221e', 0.6);
  function signal(x: number, z: number, rotation: number) {
    const group = new TransformNode('Светофор', scene);
    group.parent = city;
    group.position.set(x, 0, z);
    group.rotation.y = rotation;
    cylinder('Стойка светофора', 0.1, 3.6, [0, 1.8, 0], metal, group);
    box('Корпус светофора', [0.34, 0.94, 0.24], [0, 3.1, 0], black, group);
    const lamps = [3.38, 3.1, 2.82].map(y => {
      const lamp = cylinder('Линза светофора', 0.21, 0.03, [0, y, -0.135], unlit, group);
      lamp.rotation.x = Math.PI / 2;
      box('Козырёк сигнала', [0.27, 0.035, 0.26], [0, y + 0.13, -0.18], black, group);
      return lamp;
    });
    const reflection = new StandardMaterial('Цвет светофора в мокрой дороге', scene);
    reflection.disableLighting = true;
    reflection.opacityTexture = reflectionTexture;
    reflection.alpha = 0.85;
    reflection.diffuseColor = Color3.Black();
    reflection.specularColor = Color3.Black();
    const wetSignal = MeshBuilder.CreatePlane('Отражение светофора', { width: 1.5, height: 6.0 }, scene);
    wetSignal.parent = group; wetSignal.position.set(-0.7, -0.103, -2.8); wetSignal.rotation.x = Math.PI / 2; wetSignal.material = reflection; wetSignal.isPickable = false;
    return (state: 'red' | 'amber' | 'green') => {
      lamps[0].material = state === 'red' ? red : unlit;
      lamps[1].material = state === 'amber' ? amber : unlit;
      lamps[2].material = state === 'green' ? green : unlit;
      reflection.emissiveColor.set(state === 'red' ? 0.60 : state === 'amber' ? 0.45 : 0.035, state === 'red' ? 0.026 : state === 'amber' ? 0.22 : 0.29, state === 'green' ? 0.13 : 0.008);
    };
  }
  const firstLight = signal(4.15, 220.5, 0);
  const crossingLight = signal(-15, 230, Math.PI / 2);
  const secondLight = signal(-242.5, 243.3, -Math.PI / 2);
  const secondCrossingLight = signal(-247, 229.8, Math.PI);
  const backdrop = addCityDistance(scene, city);
  addCityLandmarks(scene, city);

  for (const group of [streets, gasStation]) {
    const batches = new Map<number, Mesh[]>();
    for (const mesh of group.getChildMeshes() as Mesh[]) {
      const batch = batches.get(mesh.material!.uniqueId) ?? [];
      batch.push(mesh);
      batches.set(mesh.material!.uniqueId, batch);
    }
    for (const batch of batches.values()) {
      const merged = Mesh.MergeMeshes(batch, true, true);
      if (merged) { merged.parent = group; merged.isPickable = false; merged.receiveShadows = true; }
    }
  }
  forecourtLight.includedOnlyMeshes = gasStation.getChildMeshes();
  const headlightSurfaces = streets.getChildMeshes().filter(mesh => [asphaltNorth, asphaltWest, paving, concrete, white].includes(mesh.material as PBRMaterial));
  for (const light of scene.lights) if (light.name === 'Ближний свет движущегося автомобиля') light.includedOnlyMeshes = headlightSurfaces;

  const point = (x: number, z: number) => new Vector3(x, 0, z);
  const stages: RouteStage[] = [
    { kind: 'drive', duration: 24, targets: [point(0, 216)], brake: true },
    { kind: 'red', duration: 8 },
    { kind: 'left', duration: 6, targets: [point(0, 224), point(-2, 231), point(-7, 236), point(-14, 238)] },
    { kind: 'drive', duration: 28, targets: [point(-238, 238)], brake: true },
    { kind: 'red', duration: 8 },
    { kind: 'right', duration: 6, targets: [point(-246, 238), point(-252, 240), point(-256, 246), point(-258, 252), point(-258, 258)] },
    { kind: 'drive', duration: 36, targets: [point(-258, 546)] },
    { kind: 'drive', duration: 4, targets: [point(-258, 558)], brake: true }
  ];
  // Keep the route cursor separate from the car while it manoeuvres in the station bay.
  const vehicle = { position: Vector3.Zero(), rotation: Vector3.Zero() };
  let routeDistance = 0;
  let roadSpeed = 0;
  let routeTime = 0;
  let stageIndex = 0;
  let stageTime = 0;
  let targetIndex = 0;
  let stageSpeed = 0;
  let currentSpeed = 0;
  let lastSignalState = '';

  function prepareStage() {
    stageTime = 0;
    targetIndex = 0;
    const stage = stages[stageIndex];
    if (!stage || !('targets' in stage)) return;
    let length = 0;
    let previous = vehicle.position;
    for (const target of stage.targets) { length += Vector3.Distance(previous, target); previous = target; }
    stageSpeed = length / (stage.duration - (stage.brake ? Math.min(4, stage.duration) / 2 : 0));
  }
  function reset() {
    routeTime = 0;
    routeDistance = 0;
    currentSpeed = 0;
    stageIndex = 0;
    vehicle.position.set(0, 0, 0);
    vehicle.rotation.y = 0;
    crossingCar.position.set(-32, 0, 234.5);
    crossingCar.rotation.y = Math.PI / 2;
    crossingCar.setEnabled(false);
    oncoming.position.set(-3.5, 0, 173);
    oncoming.setEnabled(true);
    prepareStage();
  }
  function moveVehicle(distance: number, seconds: number, stage: DriveStage) {
    while (distance > 0.00001 && targetIndex < stage.targets.length) {
      const direction = stage.targets[targetIndex].subtract(vehicle.position);
      const remaining = direction.length();
      if (remaining < 0.00001) { targetIndex++; continue; }
      const heading = Math.atan2(direction.x, direction.z);
      const difference = Math.atan2(Math.sin(heading - vehicle.rotation.y), Math.cos(heading - vehicle.rotation.y));
      vehicle.rotation.y += Math.max(-seconds * 0.85, Math.min(seconds * 0.85, difference));
      const travel = Math.min(distance, remaining);
      vehicle.position.addInPlace(direction.scale(travel / remaining));
      routeDistance += travel;
      distance -= travel;
      if (travel >= remaining) targetIndex++;
    }
  }
  function updateSignals() {
    let first: 'red' | 'amber' | 'green' = 'green';
    if (stageIndex === 0 && stageTime >= 17) first = stageTime < 20 ? 'amber' : 'red';
    if (stageIndex === 1) first = 'red';
    let second: 'red' | 'amber' | 'green' = 'green';
    if (stageIndex === 3 && stageTime >= 21) second = stageTime < 24 ? 'amber' : 'red';
    if (stageIndex === 4) second = 'red';
    const key = `${first}:${second}:${stageIndex === 1}:${stageIndex === 4}`;
    if (key === lastSignalState) return;
    firstLight(first);
    crossingLight(stageIndex === 1 ? 'green' : 'red');
    secondLight(second);
    secondCrossingLight(stageIndex === 4 ? 'green' : 'red');
    lastSignalState = key;
  }
  reset();
  updateSignals();
  return {
    city,
    setCoastStreet(enabled: boolean) {
      coastVerge.setEnabled(enabled);
      coastStreet.setEnabled(enabled);
      backdrop.setCoastal(enabled);
    },
    headlightSurfaces: [...headlightSurfaces, coastStreet],
    ready: Promise.resolve(),
    speedKmh() { return Math.round(roadSpeed * 3.6); },
    status() {
      if (stageIndex >= stages.length) return 'ПРИЕХАЛИ';
      const kind = stages[stageIndex].kind;
      if (kind === 'red') return 'Красный свет';
      if (kind === 'left') return 'Поворот налево';
      if (kind === 'right') return 'Поворот направо';
      return stageIndex >= 6 ? 'Подъезжаем к вокзалу' : 'Едем по городу';
    },
    update(progress: number, goingToBeach: boolean) {
      const elapsed = progress * taxiRideSeconds;
      if (goingToBeach && elapsed < joinSeconds) {
        const pose = leavingBay(elapsed);
        taxi.position.set(cityJoin.x - pose.x, 0, cityJoin.z - pose.z);
        taxi.rotation.y = pose.yaw + Math.PI;
        roadSpeed = pose.speed;
        return pose.distance;
      }
      const rate = goingToBeach ? 120 / (taxiRideSeconds - joinSeconds) : 1;
      // Ease into the first 20 seconds, catching up before the existing braking phase.
      // The second ride already accelerates on its way out of the station bay.
      const start = Math.min(1, elapsed / 20);
      const startDelay = elapsed * (1 - start) ** 6;
      const startRate = 1 - (1 - start) ** 5 * (1 - 7 * start);
      const expectedTime = goingToBeach ? (elapsed - joinSeconds) * rate : elapsed - startDelay;
      if (expectedTime < routeTime - 0.001) reset();
      let remainingTime = expectedTime - routeTime;
      while (remainingTime > 0.00001 && stageIndex < stages.length) {
        const stage = stages[stageIndex];
        const seconds = Math.min(0.1, remainingTime, stage.duration - stageTime);
        if (stage.kind === 'red') {
          currentSpeed = 0;
        } else if ('targets' in stage) {
          const brakingTime = stage.brake ? Math.min(4, stage.duration) : 0;
          const speedBefore = brakingTime ? Math.min(1, (stage.duration - stageTime) / brakingTime) : 1;
          const speedAfter = brakingTime ? Math.min(1, (stage.duration - stageTime - seconds) / brakingTime) : 1;
          currentSpeed = stageSpeed * speedAfter;
          moveVehicle(stageSpeed * seconds * (speedBefore + speedAfter) / 2, seconds, stage);
        }
        if (stageIndex >= 1) {
          crossingCar.position.x += seconds * 6;
          crossingCar.setEnabled(crossingCar.position.x < 70);
        }
        oncoming.position.z -= seconds * 6;
        oncoming.setEnabled(oncoming.position.z > -65);
        stageTime += seconds;
        routeTime += seconds;
        remainingTime -= seconds;
        if (stageTime >= stage.duration - 0.00001) {
          if ('targets' in stage) vehicle.position.copyFrom(stage.targets[stage.targets.length - 1]);
          stageIndex++;
          prepareStage();
        }
      }
      if (expectedTime >= 120) { vehicle.position.set(-258, 0, 558); vehicle.rotation.y = 0; currentSpeed = 0; }
      updateSignals();
      taxi.position.copyFrom(vehicle.position);
      taxi.rotation.y = vehicle.rotation.y;
      roadSpeed = currentSpeed * (goingToBeach ? rate : startRate);
      if (goingToBeach && stageIndex >= 6) {
        // Lengthen the last straight without moving the city or changing the trip duration.
        const t = Math.max(0, Math.min(1, (vehicle.position.z - 258) / 300));
        const extra = shoreOriginZ + shoreBay.z - 558;
        const offset = extra * t * t * (3 - 2 * t);
        taxi.position.z += offset;
        const parking = shoreApproach(taxi.position.z - shoreOriginZ);
        taxi.position.x += parking.x;
        taxi.rotation.y += parking.yaw;
        roadSpeed *= (1 + extra * 6 * t * (1 - t) / 300) / Math.cos(parking.yaw);
        return routeDistance + offset + leavingBay(joinSeconds).distance;
      }
      if (!goingToBeach && stageIndex >= 6 && vehicle.position.z > stationOrigin.z - 66) {
        const start = stationOrigin.z - 66;
        const t = (vehicle.position.z - start) / (558 - start);
        // Blend into the shorter approach without a position or velocity jump.
        const trim = 558 - stationOrigin.z - taxiBay.z;
        const pose = bayApproach(vehicle.position.z - stationOrigin.z - trim * t * t * (3 - 2 * t));
        taxi.position.set(stationOrigin.x + pose.x, 0, stationOrigin.z + pose.z);
        taxi.rotation.y = pose.yaw;
        roadSpeed *= (1 - trim * 6 * t * (1 - t) / (558 - start)) / Math.cos(pose.yaw);
      }
      return routeDistance + (goingToBeach ? leavingBay(joinSeconds).distance : 0);
    }
  };
}
