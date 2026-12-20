import { ease } from './morning-actions.ts';
import { UniversalCamera, Color3, Mesh, MeshBuilder, PBRMaterial, PointLight, Scene, ShadowGenerator, SpotLight, Texture, TransformNode, Vector3 } from '@babylonjs/core';
import type { WorldSnapshot } from './world-contract';

type Obstacle = { left: number; right: number; near: number; far: number };

export function createHomeMorning(scene: Scene, home: TransformNode, camera: UniversalCamera) {
  const rooms = new TransformNode('Ванная и гардеробная квартиры', scene);
  rooms.parent = home;

  function material(name: string, color: string, roughness = 0.85, metallic = 0) {
    const surface = new PBRMaterial(name, scene);
    surface.albedoColor = Color3.FromHexString(color).toLinearSpace();
    surface.roughness = roughness;
    surface.metallic = metallic;
    surface.maxSimultaneousLights = 6;
    return surface;
  }

  function textured(name: string, color: string, source: string, repeat = 1) {
    const surface = material(name, color);
    surface.albedoTexture = new Texture(`/textures/${source}-albedo.jpg`, scene);
    surface.bumpTexture = new Texture(`/textures/${source}-normal.jpg`, scene);
    surface.bumpTexture.gammaSpace = false;
    surface.bumpTexture.level = 0.25;
    for (const texture of [surface.albedoTexture, surface.bumpTexture] as Texture[]) {
      texture.uScale = repeat;
      texture.vScale = repeat;
    }
    return surface;
  }

  function attach(part: Mesh, surface: PBRMaterial, parent = rooms, interaction?: string, label?: string) {
    part.parent = parent;
    part.material = surface;
    part.receiveShadows = true;
    if (interaction) part.metadata = { interaction, label };
    return part;
  }

  function box(name: string, size: number[], position: number[], surface: PBRMaterial, parent = rooms, interaction?: string, label?: string) {
    const part = attach(MeshBuilder.CreateBox(name, { width: size[0], height: size[1], depth: size[2] }, scene), surface, parent, interaction, label);
    part.position.set(position[0], position[1], position[2]);
    return part;
  }

  function sphere(name: string, size: number[], position: number[], surface: PBRMaterial, interaction?: string, label?: string) {
    const part = attach(MeshBuilder.CreateSphere(name, { diameter: 1, segments: 24 }, scene), surface, rooms, interaction, label);
    part.scaling.set(size[0], size[1], size[2]);
    part.position.set(position[0], position[1], position[2]);
    return part;
  }

  function tube(name: string, points: number[][], radius: number, surface: PBRMaterial, parent = rooms, interaction?: string, label?: string) {
    return attach(MeshBuilder.CreateTube(name, { path: points.map(point => Vector3.FromArray(point)), radius, tessellation: 12, cap: Mesh.CAP_ALL }, scene), surface, parent, interaction, label);
  }

  const plaster = textured('Светлая штукатурка новых комнат', '#ecece6', 'wall', 2);
  const wood = textured('Дуб гардеробной', '#eee9dc', 'wood', 1.4);
  const grout = material('Серые швы керамической плитки', '#969d98');
  const tile = material('Светлая матовая плитка ванной', '#ced4ce', 0.72);
  const enamel = material('Белая глазурованная керамика', '#eeeede', 0.22);
  const chrome = material('Хром сантехники', '#9aa5a5', 0.19, 0.95);
  const dark = material('Тёмные щели и резина', '#22282a');
  const doorPaint = material('Белая окрашенная дверь', '#dfdfd4', 0.58);
  const towel = textured('Хлопковое полотенце', '#b8c8c5', 'linen', 3);
  const lightCover = material('Матовый плафон ванной', '#eee9d6', 0.5);

  for (const [near, far] of [[-3.2, -0.25], [0.25, 3.2]]) {
    box('Пол дополнительной комнаты', [3.15, 0.12, far - near], [5.125, -0.06, (near + far) / 2], near < 0 ? grout : wood);
    box('Потолок дополнительной комнаты', [3.27, 0.12, far - near + 0.12], [5.125, 2.96, (near + far) / 2], plaster);
    box('Внешняя стена дополнительной комнаты', [0.14, 3, far - near], [6.7, 1.5, (near + far) / 2], plaster);
    for (const z of [near, far]) {
      box('Поперечная стена дополнительной комнаты', [3.15, 3, 0.14], [5.125, 1.5, z], plaster);
      box('Плинтус дополнительной комнаты', [3.10, 0.10, 0.035], [5.1, 0.05, z + (z === near ? 0.08 : -0.08)], doorPaint);
    }
  }
  for (let row = 0; row < 6; row++) {
    for (let column = 0; column < 6; column++) box('Напольная плитка ванной', [0.511, 0.012, 0.474], [3.82 + column * 0.52, 0.006, -2.944 + row * 0.483], tile);
  }
  for (let row = 0; row < 4; row++) {
    for (let column = 0; column < 6; column++) box('Керамический фартук умывальника', [0.014, 0.296, 0.474], [6.62, 0.15 + row * 0.302, -2.944 + column * 0.483], tile);
  }

  const bathroomDoor = new TransformNode('Петля двери ванной', scene);
  bathroomDoor.parent = rooms;
  bathroomDoor.position.set(3.55, 0, -2.285);
  const wardrobeDoor = new TransformNode('Петля двери гардеробной', scene);
  wardrobeDoor.parent = rooms;
  wardrobeDoor.position.set(3.55, 0, 1.115);
  for (const [door, center, id, label] of [[bathroomDoor, -1.85, 'home-bathroom-door', 'Открыть ванную'], [wardrobeDoor, 1.55, 'home-wardrobe-door', 'Открыть гардеробную']] as const) {
    door.metadata = { interaction: id, label };
    for (const z of [center - 0.465, center + 0.465]) box('Наличник межкомнатной двери', [0.17, 2.26, 0.065], [3.53, 1.13, z], doorPaint);
    box('Верхний наличник двери', [0.17, 0.065, 0.995], [3.53, 2.245, center], doorPaint);
    box('Низкий деревянный порог', [0.50, 0.015, 0.9], [3.48, 0.007, center], wood);
    box('Полотно межкомнатной двери', [0.055, 2.15, 0.87], [0, 1.105, 0.435], doorPaint, door, id, label);
    for (const side of [-1, 1]) {
      box('Филёнка межкомнатной двери', [0.008, 1.72, 0.65], [side * 0.032, 1.15, 0.435], plaster, door, id, label);
      box('Розетка дверной ручки', [0.016, 0.065, 0.065], [side * 0.044, 1.03, 0.745], chrome, door, id, label);
      tube('Рычажная дверная ручка', [[side * 0.046, 1.03, 0.745], [side * 0.10, 1.03, 0.745], [side * 0.10, 1.03, 0.64]], 0.012, chrome, door, id, label);
    }
    for (const y of [0.33, 1.88]) box('Петля дверного полотна', [0.075, 0.07, 0.025], [0, y, 0.015], chrome, door, id, label);
  }

  box('Подвесная тумба умывальника', [0.56, 0.56, 1.10], [6.30, 0.48, -2.10], wood, rooms, 'home-sink', 'Умыться');
  box('Столешница умывальника', [0.70, 0.045, 1.18], [6.23, 0.79, -2.10], enamel, rooms, 'home-sink', 'Умыться');
  box('Теневая щель ящика тумбы', [0.008, 0.012, 1.02], [6.012, 0.48, -2.10], dark);
  tube('Ручка ящика умывальника', [[5.982, 0.65, -2.28], [5.982, 0.65, -1.92]], 0.011, chrome);
  const basin = attach(MeshBuilder.CreateLathe('Керамическая чаша умывальника', { shape: [new Vector3(0.035, 0, 0), new Vector3(0.11, 0.025, 0), new Vector3(0.20, 0.10, 0), new Vector3(0.245, 0.17, 0), new Vector3(0.267, 0.17, 0), new Vector3(0.264, 0.12, 0), new Vector3(0.17, -0.025, 0), new Vector3(0.04, -0.03, 0)], tessellation: 48, sideOrientation: Mesh.DOUBLESIDE }, scene), enamel, rooms, 'home-sink', 'Умыться');
  basin.position.set(6.15, 0.80, -2.10);
  basin.scaling.set(0.9, 1, 1.22);
  sphere('Слив умывальника', [0.065, 0.009, 0.065], [6.15, 0.804, -2.10], chrome);
  tube('Излив смесителя', [[6.49, 0.815, -2.10], [6.49, 1.10, -2.10], [6.44, 1.17, -2.10], [6.21, 1.17, -2.10], [6.16, 1.12, -2.10]], 0.020, chrome, rooms, 'home-sink', 'Умыться');
  box('Рычаг смесителя', [0.12, 0.018, 0.035], [6.43, 1.12, -2.10], chrome, rooms, 'home-sink', 'Умыться');
  sphere('Флакон жидкого мыла', [0.075, 0.16, 0.075], [6.21, 0.90, -2.58], material('Матовое стекло дозатора', '#a5b1a7', 0.45));
  tube('Носик дозатора мыла', [[6.21, 0.985, -2.58], [6.17, 1.015, -2.58], [6.12, 1.015, -2.58]], 0.009, chrome);
  const toothbrushCup = attach(MeshBuilder.CreateCylinder('Стакан для зубных щёток', { height: 0.10, diameter: 0.078, tessellation: 24 }, scene), enamel);
  toothbrushCup.position.set(6.26, 0.865, -1.61);
  for (const z of [-1.63, -1.60]) tube('Зубная щётка', [[6.26, 0.84, z], [6.28, 1.035, z]], 0.006, doorPaint);

  box('Навесной шкафчик', [0.19, 0.89, 1.04], [6.51, 1.84, -2.10], wood);
  for (const side of [-1, 1]) {
    box('Матовая дверца', [0.022, 0.86, 0.504], [6.41, 1.84, -2.10 + side * 0.256], doorPaint);
    const z = -2.10 + side * 0.043;
    tube('Скоба шкафчика', [[6.40,1.50,z],[6.36,1.50,z],[6.36,1.64,z],[6.40,1.64,z]], 0.007, chrome);
  }
  const ceramicProfile = [[0,0],[0.134,0],[0.136,0.025],[0.103,0.14],[0.115,0.21],[0.16,0.26],[0.192,0.35],[0.19,0.399],[0.146,0.399],[0.13,0.32],[0.07,0.25],[0,0.25]];
  const bowl = attach(MeshBuilder.CreateLathe('Фаянсовая чаша с ножкой', {
    shape: ceramicProfile.map(([r,y]) => new Vector3(r,y,0)), tessellation: 48, sideOrientation: Mesh.DOUBLESIDE
  }, scene), enamel);
  bowl.position.set(5.02,0,-2.69);
  bowl.scaling.z = 1.33;
  sphere('Вода в чаше',[0.16,0.008,0.21],[5.02,0.263,-2.69],grout);
  const seat = attach(MeshBuilder.CreateTorus('Овальное сиденье',{diameter:0.328,thickness:0.055,tessellation:48},scene),doorPaint);
  seat.position.set(5.02,0.423,-2.69);
  seat.scaling.set(1,0.55,1.33);
  const lid = attach(MeshBuilder.CreateLathe('Закрытая крышка унитаза', {
    shape: [[0,0],[0.187,0],[0.193,0.004],[0.194,0.012],[0.191,0.018],[0.182,0.022],[0,0.026]]
      .map(([r,y]) => new Vector3(r,y,0)),
    tessellation: 48, sideOrientation: Mesh.DOUBLESIDE
  }, scene), doorPaint);
  lid.position.set(5.02,0.439,-2.68);
  lid.scaling.z = 1.28;
  box('Опора бачка',[0.28,0.39,0.20],[5.02,0.20,-2.97],enamel);
  box('Смывной бачок',[0.39,0.445,0.17],[5.02,0.61,-3.015],enamel);
  box('Крышка бачка',[0.40,0.024,0.18],[5.02,0.843,-3.015],enamel);
  sphere('Кнопка бачка',[0.055,0.012,0.055],[5.02,0.855,-3.015],chrome);
  tube('Петли сиденья',[[4.91,0.425,-2.897],[5.13,0.425,-2.897]],0.013,chrome);
  tube('Полотенцедержатель', [[4.16, 1.25, -0.37], [4.16, 1.25, -0.49], [4.81, 1.25, -0.49], [4.81, 1.25, -0.37]], 0.013, chrome);
  // The top fold lands on the rail first. The loose hem follows and settles.
  const holder = new Vector3(4.485, 0.96, -0.49);
  const rows = [
    [0.18, 0.029], [0.286, 0.025], [0.311, 0.017], [0.316, 0],
    [0.31, -0.018], [0.285, -0.026], [0.20, -0.027],
    [0.09, -0.028], [-0.05, -0.032], [-0.18, -0.035], [-0.31, -0.038],
  ];
  const cloth = rows.map(() => Array.from({ length: 23 }, () => new Vector3()));
  function drape(lift: number, sway: number) {
    rows.forEach(([y, z], row) => {
      const loose = Math.max(0, (0.285 - y) / 0.595);
      cloth[row].forEach((point, column) => {
        const u = column / 11 - 1;
        const folds = Math.sin(9 * u + loose) + 0.45 * Math.sin(17 * u - loose);
        point.set(u * (0.255 - 0.025 * lift) + loose * sway * 0.28,
          y + loose * (0.014 * folds - 0.018 * (1 - u * u)),
          z + folds * (0.003 + 0.011 * loose) + loose * loose * sway + lift * u * u * 0.035);
      });
    });
  }
  drape(0, 0);
  const bathTowel = textured('Полотенце на перекладине', '#909f9e', 'linen', 3);
  const towelMesh = attach(MeshBuilder.CreateRibbon('Мягкое полотенце на держателе', {
    pathArray: cloth, sideOrientation: Mesh.DOUBLESIDE, updatable: true,
  }, scene), bathTowel);
  towelMesh.isPickable = false;
  towelMesh.position.copyFrom(holder);
  let towelMoving = false;
  function dryFace(t: number) {
    if (!t && !towelMoving) return;
    towelMoving = t > 0 && t < 1;
    const lift = ease(t, 0.045, 0.30) * (1 - ease(t, 0.56, 0.82));
    const unhook = ease(t, 0, 0.09) * (1 - ease(t, 0.79, 0.88));
    const stroke = Math.sin((t - 0.30) * Math.PI * 7);
    const settle = ease(t, 0.80, 1);
    const swing = -0.052 * Math.sin(2 * Math.PI * settle) * (1 - settle);
    camera.getViewMatrix(true);
    const face = Vector3.TransformCoordinates(new Vector3(0.038 * stroke, -0.036 + 0.021 * Math.cos(t * 24), 0.19), camera.getWorldMatrix());
    Vector3.LerpToRef(holder, face, lift, towelMesh.position);
    towelMesh.position.y += unhook * (1 - lift) * 0.136;
    towelMesh.position.z -= 0.11 * Math.sin(Math.PI * lift);
    towelMesh.rotation.set(camera.rotation.x * lift, camera.rotation.y * lift, stroke * lift * 0.065);
    drape(lift, swing + 0.062 * Math.sin(Math.PI * lift) * (t < 0.5 ? 1 : -1));
    MeshBuilder.CreateRibbon('', { pathArray: cloth, instance: towelMesh });
  }
  box('Низкий душевой поддон', [0.95, 0.08, 0.91], [6.08, 0.04, -0.81], enamel);
  tube('Душевая стойка', [[6.59, 0.35, -0.76], [6.59, 2.25, -0.76], [6.25, 2.25, -0.76]], 0.014, chrome);
  sphere('Верхняя душевая лейка', [0.22, 0.028, 0.22], [6.23, 2.24, -0.76], chrome);
  const showerGlass = material('Матовое душевое стекло', '#a8beb9', 0.30);
  showerGlass.alpha = 0.18;
  showerGlass.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
  box('Стеклянная перегородка душа', [0.015, 1.98, 0.88], [5.59, 1.09, -0.80], showerGlass);

  box('Верхняя полка гардеробной', [0.68, 0.045, 2.64], [6.24, 2.43, 1.72], wood);
  for (const z of [0.43, 3.02]) box('Боковина гардеробного стеллажа', [0.68, 2.38, 0.045], [6.24, 1.19, z], wood);
  tube('Штанга для плечиков', [[6.15, 2.18, 0.48], [6.15, 2.18, 2.96]], 0.014, chrome);
  const stripCover = material('Рассеиватель под полкой', '#ead4ac');
  box('Подсветка плечиков', [0.045, 0.024, 1.12], [5.91, 2.39, 1.22], stripCover);
  const railLight = new PointLight('Свет на дорожной рубашке', new Vector3(5.81, 2.28, 1.12), scene);
  railLight.parent = rooms;
  railLight.diffuse.set(1, 0.72, 0.45);
  railLight.range = 1.76;
  railLight.radius = 0.20;
  railLight.intensity = 0;
  const travelFabric = textured('Дорожная рубашка', '#53646a', 'linen', 2);
  const fabrics = [travelFabric, textured('Оливковая рубашка', '#78816b', 'linen', 2), textured('Светлая рубашка', '#c2b9a4', 'linen', 2), textured('Серый кардиган', '#858b89', 'fabric', 2)];
  const x = 6.15;
  const shoulderY = (offset: number) => 2.11 - 0.14 * Math.abs(offset) / 0.25;
  const tip = shoulderY(0.25);
  for (let index = 0; index < fabrics.length; index++) {
    const z = 0.74 + index * 0.60;
    const interaction = 'home-clothes';
    const label = 'Одеться в дорогу';
    tube('Деревянные плечики', [[x, tip, z - 0.25], [x, shoulderY(0), z], [x, tip, z + 0.25], [x, tip, z - 0.25]], 0.012, wood);
    // Bend the hook over the rail so its crown rests on the metal.
    tube('Крючок плечиков', [[x, 2.10, z], [x + 0.024, 2.16, z], [x + 0.024, 2.184, z],
      [x + 0.012, 2.199, z], [x - 0.012, 2.199, z], [x - 0.024, 2.184, z], [x - 0.024, 2.166, z]], 0.005, chrome);

    // Drape both sides of the fabric over the same slope as the wooden arms.
    const columns = [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1];
    const folds = [0, 0.009, -0.006, 0.012, 0, 0.008, -0.005, 0.01, 0];
    const panel = (face: number) => [
      [1.18, 0.21, 0.055], [1.51, 0.22, 0.061], [1.89, 0.26, 0.056],
    ].map(([y, width, depth]) => columns.map((side, i) =>
      new Vector3(x + face * (depth + folds[i]), y, z + width * side)));
    const shoulder = (depth: number, lift: number) => columns.map(side => {
      const offset = side * 0.26;
      return new Vector3(x + depth, shoulderY(offset) + lift, z + offset);
    });
    const paths = [...panel(-1), shoulder(-0.041, -0.022), shoulder(0, 0.015),
      shoulder(0.041, -0.022), ...panel(1).reverse()];
    attach(MeshBuilder.CreateRibbon('Ткань висящей одежды', { pathArray: paths, sideOrientation: Mesh.DOUBLESIDE }, scene), fabrics[index], rooms, interaction, label);
    for (const side of [-1, 1]) {
      const edge = side < 0 ? 0 : columns.length - 1;
      const seam = paths.slice(0, 5).map((row, i) => [row[edge], paths[paths.length - 1 - i][edge]]);
      attach(MeshBuilder.CreateRibbon('Боковой шов', { pathArray: seam, sideOrientation: Mesh.DOUBLESIDE }, scene), fabrics[index], rooms, interaction, label);
      const collar = [
        [new Vector3(x, 2.13, z), new Vector3(x, 2.09, z + side * 0.065)],
        [new Vector3(x - 0.047, 2.094, z + side * 0.047), new Vector3(x - 0.056, 2.013, z + side * 0.098)],
        [new Vector3(x - 0.052, 2.027, z), new Vector3(x - 0.058, 1.986, z + side * 0.059)],
      ];
      attach(MeshBuilder.CreateRibbon('Отворот воротника', { pathArray: collar, sideOrientation: Mesh.DOUBLESIDE }, scene), fabrics[index], rooms, interaction, label);
      tube('Свисающий рукав', [[x, tip - 0.045, z + side * 0.215], [x, 1.84, z + side * 0.25],
        [x - 0.02, 1.35, z + side * 0.235]], 0.055, fabrics[index], rooms, interaction, label);
    }
    const front = paths.slice(0, 4).map(row => {
      const center = row[Math.floor(columns.length / 2)];
      return [center.x - 0.002, Math.min(center.y, 2.027), center.z];
    });
    tube('Планка рубашки', front, 0.006, fabrics[index], rooms, interaction, label);
  }
  box('Скамья для переодевания', [1.07, 0.08, 0.46], [4.69, 0.45, 2.79], wood);
  for (const x of [4.25, 5.13]) for (const z of [2.63, 2.95]) box('Ножка скамьи', [0.045, 0.41, 0.045], [x, 0.205, z], chrome);
  const shoeLeather = material('Матовая кожа дорожных ботинок', '#493b31', 0.79);
  for (const z of [2.65, 2.88]) {
    sphere('Дорожный ботинок', [0.30, 0.12, 0.13], [4.60, 0.065, z], shoeLeather, 'home-clothes', 'Одеться в дорогу');
    sphere('Подошва ботинка', [0.31, 0.028, 0.14], [4.59, 0.017, z], dark, 'home-clothes', 'Одеться в дорогу');
    for (const x of [4.58, 4.61, 4.64]) tube('Шнурок ботинка', [[x, 0.122, z - 0.036], [x + 0.008, 0.126, z + 0.036]], 0.002, dark, rooms, 'home-clothes', 'Одеться в дорогу');
  }
  const trousers = box('Сложенные брюки на скамье', [0.30, 0.055, 0.37], [4.98, 0.515, 2.79], travelFabric, rooms, 'home-clothes', 'Одеться в дорогу');
  const sage = material('Шалфейная глазурь', '#547b73', 0.27);
  const paleSage = material('Светлая глазурь', '#73948a', 0.32);
  const brass = material('Матовая латунь', '#bf9561', 0.36, 0.68);
  const linen = textured('Тканый коврик', '#a08061', 'linen', 4);
  const opal = material('Молочное стекло бра', '#ffe4bc');
  opal.emissiveColor.set(1, 0.72, 0.39);
  for (let row = 0; row < 6; row++) {
    for (let col = 0; col < 17; col++) {
      const glaze = (col * 7 + row * 3) % 11 < 4 ? paleSage : sage;
      box('Глазурованный бордюр', [0.018, 0.126, 0.158], [6.605, 1.28 + row * 0.132, -3.03 + col * 0.161], glaze);
    }
  }
  const sconces: PointLight[] = [];
  for (const z of [-2.76, -1.44]) {
    const bulb = new PointLight('Свет бра у раковины', new Vector3(6.38, 1.87, z), scene);
    bulb.parent = rooms;
    bulb.diffuse.set(1, 0.66, 0.36);
    bulb.radius = 0.09;
    bulb.range = 1.65;
    bulb.intensity = 0;
    sconces.push(bulb);
    box('Основание бра', [0.075, 0.13, 0.10], [6.56, 1.87, z], brass);
    sphere('Опаловый шар у шкафчика', [0.14, 0.14, 0.14], [6.48, 1.87, z], opal);
  }
  box('Коврик перед раковиной', [0.69, 0.018, 1.04], [5.47, 0.022, -1.94], linen);
  for (const end of [-1, 1]) {
    for (const offset of [0.40, 0.45]) box('Полоса на коврике', [0.686, 0.002, 0.017], [5.47, 0.032, -1.94 + end * offset], towel);
    for (let i = 0; i < 30; i++) {
      const length = 0.045 + 0.013 * Math.sin(i * 13);
      box('Бахрома', [0.009, 0.005, length], [5.14 + i * 0.022, 0.016, -1.94 + end * (0.517 + length / 2)], linen);
    }
  }
  for (const y of [0.38, 0.65]) {
    box('Фасад ящика', [0.018, 0.254, 1.08], [6.015, y, -2.1], wood, rooms, 'home-sink', 'Умыться');
    box('Латунная ручка', [0.043, 0.018, 0.22], [5.99, y + 0.045, -2.1], brass, rooms, 'home-sink', 'Умыться');
  }
  box('Полка над полотенцем', [0.94, 0.035, 0.22], [4.48, 1.63, -0.44], wood);
  for (let i = 0; i < 3; i++) {
    box('Стопка чистых полотенец', [0.34, 0.063, 0.20], [4.27, 1.68 + i * 0.064, -0.45], i === 1 ? linen : towel);
  }
  sphere('Керамическое кашпо', [0.18, 0.18, 0.18], [4.74, 1.72, -0.45], sage);
  for (let i = 0; i < 12; i++) {
    const angle = i * 2.4;
    const leaf = sphere('Лист над полкой', [0.047, 0.19, 0.024], [4.74 + Math.sin(angle) * 0.06, 1.85 + 0.035 * Math.cos(i), -0.46 + Math.cos(angle) * 0.06], paleSage);
    leaf.rotation.z = -Math.sin(angle) * 0.87;
    leaf.rotation.x = Math.cos(angle) * 0.75;
  }

  box('Полочка для душевых принадлежностей', [0.30, 0.045, 0.60], [6.49, 1.37, -0.77], chrome);
  for (const [z, height, surface] of [[-0.95, 0.21, towel], [-0.75, 0.26, enamel], [-0.56, 0.18, dark]] as const) {
    box('Флакон на душевой полочке', [0.075, height, 0.09], [6.45, 1.40 + height / 2, z], surface);
    box('Крышка флакона', [0.055, 0.03, 0.065], [6.45, 1.415 + height, z], chrome);
  }
  for (const z of [1.15, 2.35]) {
    box('Тканевый короб на верхней полке', [0.54, 0.30, 0.62], [6.24, 2.60, z], towel);
    box('Ручка короба для хранения', [0.018, 0.045, 0.17], [5.962, 2.59, z], dark);
    box('Крышка тканевого короба', [0.56, 0.035, 0.64], [6.24, 2.765, z], doorPaint);
  }
  const covers = [lightCover, material('Плафон гардеробной', '#eee9d6')];
  const lights: SpotLight[] = [];
  for (const z of [-1.72, 1.72]) {
    const fixture = attach(MeshBuilder.CreateCylinder('Потолочный светильник комнаты', { height: 0.07, diameter: 0.40, tessellation: 32 }, scene), covers[lights.length]);
    fixture.position.set(5.05, 2.83, z);
    const bathroom = z < 0;
    const direction = bathroom ? new Vector3(0.43, -1, -0.15) : new Vector3(0.58, -1, 0);
    const light = new SpotLight('Тёплый свет комнаты', new Vector3(5.05, 2.77, z), direction.normalize(), 1.88, 2, scene);
    light.innerAngle = 0.76;
    light.radius = 0.16;
    light.parent = rooms;
    light.diffuse = bathroom ? new Color3(1, 0.80, 0.60) : new Color3(1, 0.69, 0.40);
    light.intensity = 0;
    light.range = 4.3;
    light.renderPriority = 2;
    lights.push(light);
  }

  const staticGroups = new Map<string, Mesh[]>();
  for (const part of rooms.getChildMeshes()) {
    if (!(part instanceof Mesh) || part === towelMesh || part.metadata?.interaction || part.isDescendantOf(bathroomDoor) || part.isDescendantOf(wardrobeDoor)) continue;
    const key = `${part.material!.uniqueId}:${part.metadata?.interaction ?? ''}`;
    const group = staticGroups.get(key) ?? [];
    group.push(part);
    staticGroups.set(key, group);
  }
  for (const parts of staticGroups.values()) {
    const metadata = parts[0].metadata;
    const merged = Mesh.MergeMeshes(parts, true, true);
    if (!merged) continue;
    merged.parent = rooms;
    merged.metadata = metadata;
    merged.receiveShadows = true;
  }
  const water = material('Вода из крана', '#aed4d8', 0.12);
  water.alpha = 0.48;
  water.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
  const stream = tube('Струя воды', [[6.16, 1.12, -2.10], [6.16, 0.81, -2.10]], 0.009, water);
  stream.isPickable = false;
  stream.setEnabled(false);

  water.emissiveColor.set(0.08, 0.15, 0.17);
  const droplets = Array.from({ length: 15 }, () => {
    const drop = sphere('Брызги в раковине', [0.005, 0.009, 0.005], [0, 0, 0], water);
    drop.isPickable = false;
    drop.setEnabled(false);
    return drop;
  });
  let flowSeconds = 0;

  const origin = new Vector3(6, 1.55, 0.74);
  const shirt = new TransformNode('Снять рубашку', scene);
  shirt.parent = rooms;
  shirt.position.copyFrom(origin);
  for (const part of rooms.getChildMeshes()) {
    if (part.metadata?.interaction !== 'home-clothes' || part.material !== travelFabric || part === trousers) continue;
    part.parent = shirt;
    part.position.subtractInPlace(origin);
  }
  function dress(progress: number, dressed: boolean) {
    shirt.setEnabled(!dressed && progress < 1);
    if (!shirt.isEnabled()) return;
    if (!progress) {
      shirt.position.copyFrom(origin);
      shirt.rotation.setAll(0);
      return;
    }
    const take = ease(progress, 0, 0.68);
    const lower = ease(progress, 0.59, 1);
    const target = Vector3.TransformCoordinates(
      new Vector3(0, -0.14 - lower * 1.08, 0.78 - lower * 0.42), camera.getWorldMatrix());
    Vector3.LerpToRef(origin, target, take, shirt.position);
    shirt.position.y += Math.sin(Math.PI * take) * 0.17;
    const turn = camera.rotation.y - Math.PI / 2;
    shirt.rotation.y = Math.atan2(Math.sin(turn), Math.cos(turn)) * take;
  }
  const roomMeshes = rooms.getChildMeshes();
  for (const bulb of [...sconces, railLight]) bulb.includedOnlyMeshes = roomMeshes;
  for (const light of lights) {
    light.includedOnlyMeshes = roomMeshes;
    const shadows = new ShadowGenerator(512, light);
    shadows.usePercentageCloserFiltering = true;
    shadows.filteringQuality = ShadowGenerator.QUALITY_LOW;
    shadows.bias = 0.0005;
    shadows.normalBias = 0.01;
    for (const part of rooms.getChildMeshes()) if (!covers.includes(part.material as PBRMaterial) && part.material !== showerGlass) shadows.addShadowCaster(part);
  }

  const openAngle = 1.48;
  const bathroomPanel: Obstacle = { left: 3.51, right: 3.59, near: -2.285, far: -1.415 };
  const wardrobePanel: Obstacle = { left: 3.51, right: 3.59, near: 1.115, far: 1.985 };
  const obstacles: Obstacle[] = [bathroomPanel, wardrobePanel,
    { left: 5.89, right: 6.67, near: -2.71, far: -1.49 },
    { left: 4.75, right: 5.28, near: -3.11, far: -2.36 },
    { left: 5.57, right: 6.62, near: -1.29, far: -0.34 },
    { left: 5.79, right: 6.64, near: 0.38, far: 3.06 },
    { left: 4.11, right: 5.27, near: 2.52, far: 3.06 }
  ];

  function update(snapshot: WorldSnapshot, seconds: number, washing = false, dressing = 0, drying = 0) {
    dryFace(drying);
    stream.setEnabled(washing);
    flowSeconds = washing ? flowSeconds + seconds : 0;
    droplets.forEach((drop, i) => {
      drop.setEnabled(washing);
      if (!washing) return;
      const age = (flowSeconds * 4.3 + i * 0.618) % 1;
      const radius = 0.057 * age;
      drop.position.set(6.16 + radius * Math.cos(i * 2.4), 0.822 + 0.18 * age * (1 - age), -2.10 + radius * Math.sin(i * 2.4));
    });
    dress(dressing, snapshot.dressed);
    const doors = [[bathroomDoor, bathroomPanel, snapshot.bathroomDoorOpen], [wardrobeDoor, wardrobePanel, snapshot.wardrobeDoorOpen]] as const;
    for (const [i, [door, panel, open]] of doors.entries()) {
      const target = open ? openAngle : 0;
      door.rotation.y += Math.max(-seconds * 2, Math.min(seconds * 2, target - door.rotation.y));
      panel.left = door.position.x - 0.035;
      panel.right = door.position.x + Math.sin(door.rotation.y) * 0.87 + 0.035;
      panel.near = door.position.z - 0.035;
      panel.far = door.position.z + Math.cos(door.rotation.y) * 0.87 + 0.035;

      // The sensor trips partway through opening and resets only at full closure.
      const angle = door.rotation.y;
      const glow = angle >= openAngle * 2 / 3 || (angle > 0 && lights[i].intensity > 0) ? 1 : 0;
      const power = i ? 7.25 : 4;
      lights[i].intensity = power * glow;
      covers[i].emissiveColor.set(0.85 * glow, 0.65 * glow, 0.42 * glow);
      if (!i) {
        opal.emissiveColor.set(glow, 0.72 * glow, 0.39 * glow);
        for (const bulb of sconces) bulb.intensity = 0.525 * glow;
      } else {
        stripCover.emissiveColor.set(glow, 0.68 * glow, 0.36 * glow);
        railLight.intensity = 1.56 * glow;
      }
    }
  }

  function floorHeight(x: number, z: number): 0 | null {
    if (x < 3.15 || x > 6.46) return null;
    if (x < 3.85) {
      if (z > -2.13 && z < -1.57 && bathroomDoor.rotation.y > 0.9) return 0;
      if (z > 1.27 && z < 1.83 && wardrobeDoor.rotation.y > 0.9) return 0;
      return null;
    }
    return z > -2.96 && z < -0.49 || z > 0.49 && z < 2.96 ? 0 : null;
  }

  return { update, floorHeight, obstacles, roomMeshes };
}
