import { roofSection, windowOutline } from './coach-profile.ts';
import { carBounds, jointCenters, jointHalf } from './train-vestibules.ts';
import { Color3, DynamicTexture, Mesh, MeshBuilder, PBRMaterial, Scene, Texture, TransformNode, Vector3, Vector4 } from '@babylonjs/core';

export function addTrainExterior(scene: Scene, train: TransformNode) {
  const exterior = new TransformNode('Наружная конструкция состава', scene);
  exterior.parent = train;
  let batches = new Map<PBRMaterial, Mesh[]>();

  function material(name: string, color: string, roughness: number, metallic: number) {
    const surface = new PBRMaterial(name, scene);
    surface.albedoColor = Color3.FromHexString(color).toLinearSpace();
    surface.roughness = roughness;
    surface.metallic = metallic;
    surface.environmentIntensity = 0.55;
    return surface;
  }

  const roofMetal = material('Матовая оцинкованная крыша', '#929b9c', 0.54, 0.48);
  const bodyMetal = material('Серый металл кузова', '#a9afb0', 0.38, 0.54);
  const seamMetal = material('Соединения наружных панелей', '#727d80', 0.80, 0.22);
  const frameMetal = material('Наружный алюминиевый профиль', '#c0c6c5', 0.29, 0.70);
  const rubber = material('Наружные оконные уплотнения', '#283132', 0.95, 0);
  const runningGear = material('Сталь тележек и тормозной рычажной передачи', '#3c4545', 0.88, 0.35);
  const equipment = material('Кожухи подвагонного оборудования', '#687271', 0.84, 0.25);
  const wornEdges = material('Потёртые кромки подножек', '#a5aaa5', 0.56, 0.50);
  const stripePaint = material('Глубокая эмаль красного пояса', '#8d312b', 0.34, 0.22);
  for (const surface of [bodyMetal, stripePaint]) { surface.clearCoat.isEnabled = true; surface.clearCoat.intensity = 0.52; surface.clearCoat.roughness = 0.18; }
  const brakePaint = material('Окрашенные тормозные краны', '#88463d', 0.84, 0.15);
  const metalRelief = new Texture('/textures/metal-normal.jpg', scene);
  metalRelief.gammaSpace = false;
  metalRelief.level = 0.10;
  const metalRoughness = new Texture('/textures/metal-roughness.jpg', scene);
  metalRoughness.gammaSpace = false;
  for (const surface of [roofMetal, bodyMetal, seamMetal, runningGear, equipment]) {
    surface.bumpTexture = metalRelief;
    surface.metallicTexture = metalRoughness;
    surface.useRoughnessFromMetallicTextureAlpha = false;
    surface.useRoughnessFromMetallicTextureGreen = true;
    surface.useMetallnessFromMetallicTextureBlue = false;
  }
  const stencilTexture = new DynamicTexture('Служебная маркировка кузова', { width: 1024, height: 512 }, scene, false);
  stencilTexture.hasAlpha = true;
  const stencilContext = stencilTexture.getContext() as CanvasRenderingContext2D;
  stencilContext.clearRect(0, 0, 1024, 512);
  stencilContext.fillStyle = '#343d3c';
  stencilContext.textAlign = 'center';
  stencilContext.textBaseline = 'middle';
  stencilContext.font = '600 60px sans-serif';
  ['ВАГОН 07', 'ВАГОН 08', 'ВАГОН 09', 'ЛЕСНОГОРСК — БЕЛОГОРЬЕ', 'БАТАРЕЯ', 'ТОРМОЗ', 'ВЫСОКОЕ НАПРЯЖЕНИЕ', 'ПОДЪЁМ КУЗОВА'].forEach((line, index) => {
    stencilContext.fillText(line, 512, index * 64 + 32, 960);
  });
  stencilTexture.update();
  const stencil = material('Трафареты на металле вагона', '#ffffff', 0.90, 0);
  stencil.albedoTexture = stencilTexture;
  stencil.useAlphaFromAlbedoTexture = true;
  stencil.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;


  function finish(mesh: Mesh, surface: PBRMaterial) {
    mesh.parent = exterior;
    mesh.material = surface;
    mesh.receiveShadows = true;
    mesh.isPickable = false;
    const batch = batches.get(surface) ?? [];
    batch.push(mesh);
    batches.set(surface, batch);
    return mesh;
  }

  function panel(name: string, width: number, height: number, depth: number, x: number, y: number, z: number, surface: PBRMaterial) {
    const faceUV = [new Vector4(0, 0, width, height), new Vector4(0, 0, width, height), new Vector4(0, 0, depth, height), new Vector4(0, 0, depth, height), new Vector4(0, 0, width, depth), new Vector4(0, 0, width, depth)];
    const mesh = MeshBuilder.CreateBox(name, { width, height, depth, faceUV }, scene);
    mesh.position.set(x, y, z);
    return finish(mesh, surface);
  }

  function pipe(name: string, points: number[][], radius: number, surface: PBRMaterial) {
    return finish(MeshBuilder.CreateTube(name, { path: points.map(point => Vector3.FromArray(point)), radius, tessellation: 8, cap: Mesh.CAP_ALL }, scene), surface);
  }

  function label(row: number, side: number, x: number, y: number, z: number, width: number, height: number) {
    const mesh = MeshBuilder.CreatePlane('Трафарет наружного оборудования', { width, height }, scene);
    const v = (7 - row) / 8;
    mesh.setVerticesData('uv', [0, v, 1, v, 1, v + 1 / 8, 0, v + 1 / 8]);
    mesh.position.set(side * x, y, z);
    mesh.rotation.y = side * Math.PI / 2;
    return finish(mesh, stencil);
  }

  function windowFrame(side: number, z: number) {
    const path = windowOutline(side, z, side < 0 && Math.abs(z - 0.7) < 0.01);
    finish(MeshBuilder.CreateTube('Наружный оконный профиль', { path, radius: 0.027, tessellation: 10 }, scene), frameMetal);
    const sealPath = path.map(point => new Vector3(side * 1.869, 1.45 + (point.y - 1.45) * 0.95, z + (point.z - z) * 0.97));
    finish(MeshBuilder.CreateTube('Уплотнение наружного окна', { path: sealPath, radius: 0.011, tessellation: 8 }, scene), rubber);
  }

  function corrugatedBand(side: number, near: number, far: number, bottom: number, top: number, ridges: number) {
    const nearProfile: Vector3[] = [];
    for (let step = 0; step <= ridges * 8; step++) {
      const height = bottom + (top - bottom) * step / (ridges * 8);
      const bulge = Math.sin(step * Math.PI / 8) ** 2 * 0.026;
      nearProfile.push(new Vector3(side * (1.847 + bulge), height, near));
    }
    const farProfile = nearProfile.map(point => new Vector3(point.x, point.y, far));
    finish(MeshBuilder.CreateRibbon('Плавное рифление металлического борта', { pathArray: [nearProfile, farProfile], sideOrientation: Mesh.DOUBLESIDE }, scene), bodyMetal);
  }
  for (const wall of train.getChildMeshes().filter(mesh => mesh.name === 'Простенок между оконными проёмами')) {
    const bounds = wall.getBoundingInfo().boundingBox.extendSize;
    panel('Наружная обшивка оконного простенка', 0.022, bounds.y * 2, bounds.z * 2, Math.sign(wall.position.x) * 1.842, wall.position.y, wall.position.z, bodyMetal);
  }
  for (const start of [-12, 12, 36]) {
    const { near, far } = carBounds(start);
    const center = (near + far) / 2;
    finish(MeshBuilder.CreateRibbon('Скруглённая крыша вагона', { pathArray: [roofSection(near), roofSection(far)], sideOrientation: Mesh.DOUBLESIDE }, scene), roofMetal);
    for (const end of [near, far]) {
      const arch = roofSection(end);
      const base = arch.map(point => new Vector3(point.x, 2.63, point.z));
      finish(MeshBuilder.CreateRibbon('Торцевая панель крыши', { pathArray: [base, arch], sideOrientation: Mesh.DOUBLESIDE }, scene), bodyMetal);
      finish(MeshBuilder.CreateTube('Торцевой кант крыши', { path: roofSection(end, 0.009), radius: 0.025, tessellation: 10 }, scene), seamMetal);
    }
    for (let distance = 4; distance < 23; distance += 4) {
      finish(MeshBuilder.CreateTube('Поперечный стык кровли', { path: roofSection(start + distance, 0.004), radius: 0.008, tessellation: 6 }, scene), seamMetal);
    }
    for (const side of [-1, 1]) {
      const sections = start === -12 && side === 1 ? [[near, -11.25], [-10.15, far]] : [[near, far]];
      for (const [sectionNear, sectionFar] of sections) {
        const length = sectionFar - sectionNear;
        const sectionCenter = (sectionNear + sectionFar) / 2;
        panel('Нижняя обшивка кузова', 0.025, 0.35, length, side * 1.842, 0.18, sectionCenter, bodyMetal);
        panel('Металлический пояс под окнами', 0.025, 0.18, length, side * 1.842, 0.70, sectionCenter, bodyMetal);
        const tallWindow = start === -12 && side === -1;
        const upperSections = tallWindow ? [[near, -0.175], [1.575, far]] : [[sectionNear, sectionFar]];
        for (const [from, to] of upperSections) {
          panel('Верхняя наружная панель вагона', 0.025, 0.58, to - from, side * 1.842, 2.345, (from + to) / 2, bodyMetal);
          corrugatedBand(side, from, to, 2.15, 2.57, 4);
        }
        if (tallWindow) panel('Перемычка высокого окна', 0.025, 0.19, 1.75, -1.842, 2.54, 0.7, bodyMetal);
        panel('Эмалированный красный пояс вагона', 0.024, 0.20, length, side * 1.853, 0.50, sectionCenter, stripePaint);
        corrugatedBand(side, sectionNear, sectionFar, 0.04, 0.33, 3);
        corrugatedBand(side, sectionNear, sectionFar, 0.63, 0.79, 2);
      }
      panel('Водоотвод под краем крыши', 0.045, 0.045, far - near, side * 1.815, 2.635, center, seamMetal);
      for (const z of [near + 0.09, far - 0.09]) pipe('Концевой слив крышного желоба', [[side * 1.815, 2.64, z], [side * 1.88, 2.59, z], [side * 1.89, 2.38, z]], 0.026, seamMetal);
      const waterInlet = MeshBuilder.CreateCylinder('Фланец заправки воды под кузовом', { diameter: 0.12, height: 0.025, tessellation: 16 }, scene);
      waterInlet.position.set(side * 1.875, 0.27, start + 2.3);
      waterInlet.rotation.z = Math.PI / 2;
      finish(waterInlet, frameMetal);
      const waterCap = MeshBuilder.CreateCylinder('Закрытая крышка заправочного патрубка', { diameter: 0.075, height: 0.04, tessellation: 12 }, scene);
      waterCap.position.set(side * 1.901, 0.27, start + 2.3);
      waterCap.rotation.z = Math.PI / 2;
      finish(waterCap, equipment);
      for (let distance = 2.5; distance < 23; distance += 3.4) {
        panel('Нижний стык обшивки', 0.008, 0.34, 0.012, side * 1.859, 0.18, start + distance, seamMetal);
        panel('Подоконный стык обшивки', 0.008, 0.17, 0.012, side * 1.859, 0.70, start + distance, seamMetal);
      }
    }
    for (const bogieZ of [start + 3.55, start + 20.45]) {
      panel('Поперечина рамы тележки', 2.95, 0.18, 0.18, 0, -0.38, bogieZ, runningGear);
      for (const side of [-1, 1]) {
        panel('Боковая балка тележки', 0.16, 0.19, 2.1, side * 1.53, -0.40, bogieZ, runningGear);
        panel('Опорная чашка рессорного подвешивания', 0.23, 0.06, 0.58, side * 1.53, -0.65, bogieZ, runningGear);
        for (const springZ of [bogieZ - 0.19, bogieZ + 0.19]) {
          const spring: number[][] = [];
          for (let step = 0; step <= 48; step++) {
            const angle = step * Math.PI / 4;
            spring.push([side * 1.56 + Math.cos(angle) * 0.085, -0.62 + step * 0.005, springZ + Math.sin(angle) * 0.085]);
          }
          pipe('Пружина подвешивания тележки', spring, 0.017, runningGear);
        }
        for (const axleZ of [bogieZ - 0.55, bogieZ + 0.55]) {
          panel('Букса существующей колёсной пары', 0.13, 0.23, 0.27, side * 1.57, -0.62, axleZ, equipment);
          panel('Крышка буксы', 0.014, 0.19, 0.23, side * 1.644, -0.62, axleZ, runningGear);
          for (const y of [-0.68, -0.56]) for (const offset of [-0.075, 0.075]) panel('Болт буксовой крышки', 0.015, 0.022, 0.022, side * 1.657, y, axleZ + offset, wornEdges);
          panel('Колодка тормоза', 0.14, 0.19, 0.09, side * 1.41, -0.64, axleZ + 0.42, runningGear);
        }
        pipe('Шток гасителя колебаний', [[side * 1.62, -0.59, bogieZ - 0.37], [side * 1.62, -0.25, bogieZ + 0.10]], 0.027, wornEdges);
        pipe('Корпус гасителя колебаний', [[side * 1.62, -0.56, bogieZ - 0.33], [side * 1.62, -0.38, bogieZ - 0.08]], 0.049, runningGear);
      }
      for (const axleZ of [bogieZ - 0.55, bogieZ + 0.55]) pipe('Ось существующей колёсной пары', [[-1.52, -0.39, axleZ], [1.52, -0.39, axleZ]], 0.075, runningGear);
      pipe('Тяга тормозной передачи', [[-1.20, -0.69, bogieZ + 0.96], [1.20, -0.69, bogieZ + 0.96]], 0.035, runningGear);
    }
    for (const side of [-1, 1]) {
      for (const [distance, length, row] of [[8.2, 2.5, 4], [14.6, 1.7, 6]]) {
        const z = start + distance;
        panel('Подвесной электрический ящик', 0.83, 0.43, length, side * 1.02, -0.49, z, equipment);
        panel('Отдельная крышка подвагонного ящика', 0.025, 0.34, length - 0.12, side * 1.45, -0.49, z, seamMetal);
        for (const offset of [-length / 2 + 0.19, length / 2 - 0.19]) {
          panel('Лента подвески подвагонного ящика', 0.90, 0.06, 0.07, side * 1.02, -0.32, z + offset, runningGear);
          panel('Замок крышки подвагонного ящика', 0.035, 0.10, 0.045, side * 1.48, -0.48, z + offset, wornEdges);
        }
        for (let slit = 0; slit < 5; slit++) panel('Вентиляционная щель электрического ящика', 0.01, 0.012, length * 0.42, side * 1.468, -0.60 + slit * 0.04, z, rubber);
        label(row, side, 1.48, -0.36, z, length * 0.64, 0.075);
      }
      pipe('Продольная тормозная магистраль', [[side * 0.48, -0.38, near], [side * 0.48, -0.38, far]], 0.035, runningGear);
      for (const z of [start + 6, start + 17.5]) {
        panel('Усиление места подъёма кузова', 0.055, 0.27, 0.42, side * 1.865, 0.18, z, seamMetal);
        panel('Опорная пята домкрата', 0.24, 0.055, 0.34, side * 1.87, 0.04, z, runningGear);
        label(7, side, 1.9, 0.21, z, 0.36, 0.065);
      }
      for (const z of [near + 0.21, far - 0.21]) {
        if (start === -12 && side === 1 && z < -10) continue;
        pipe('Наружный поручень у тамбура', [[side * 1.86, 0.52, z], [side * 1.96, 0.64, z], [side * 1.96, 1.65, z], [side * 1.86, 1.77, z]], 0.024, frameMetal);
      }
      label((start + 12) / 24, side, 1.87, 2.36, start + 2.15, 0.80, 0.16);
      label(3, side, 1.871, 0.20, start + 11.8, 2.65, 0.16);
      for (const distance of [6.7, 12.4, 18.1]) panel('Тонкая потёртость нижнего канта', 0.004, 0.018, 0.32, side * 1.859, 0.025, start + distance, wornEdges);
    }
    for (const distance of [5.5, 18.5]) {
      const z = start + distance;
      panel('Крышный вентиляционный короб', 0.88, 0.16, 1.10, 0, 3.07, z, roofMetal);
      panel('Козырёк вентиляционного короба', 0.94, 0.035, 1.16, 0, 3.165, z, bodyMetal);
      for (const side of [-1, 1]) {
        panel('Тень внутри вентиляционной решётки', 0.009, 0.09, 0.86, side * 0.445, 3.085, z, rubber);
        for (const height of [3.06, 3.09, 3.12]) panel('Ламель вентиляционной решётки', 0.025, 0.012, 0.88, side * 0.45, height, z, seamMetal);
      }
    }
  }
  for (const glass of train.getChildMeshes().filter(mesh => mesh.name === 'Стекло')) windowFrame(Math.sign(glass.position.x), glass.position.z);
  for (const z of jointCenters) {
    for (let fold = 0; fold < Math.round(2 * jointHalf / 0.08); fold++) {
      const foldZ = z - jointHalf + 0.04 + fold * 0.08;
      pipe('Наружная гофра межвагонного перехода', [[0.57, 0.02, foldZ], [0.57, 2.28, foldZ], [0.67, 2.38, foldZ], [1.61, 2.38, foldZ], [1.71, 2.28, foldZ], [1.71, 0.02, foldZ]], 0.045, rubber);
    }
    panel('Тень над межвагонным переходом', 1.15, 0.08, 2 * jointHalf, 1.14, 2.38, z, rubber);
    panel('Продольный корпус автосцепки', 0.24, 0.20, 2 * jointHalf + 0.2, 0, -0.45, z, runningGear);
    panel('Замковая головка автосцепки', 0.43, 0.24, 0.18, 0, -0.45, z, equipment);
    for (const side of [-1, 1]) {
      pipe('Межвагонный тормозной рукав', [[side * 0.55, -0.38, z - jointHalf], [side * 0.55, -0.74, z - 0.10], [side * 0.55, -0.75, z + 0.10], [side * 0.55, -0.38, z + jointHalf]], 0.036, rubber);
      panel('Соединительная головка рукава', 0.09, 0.075, 0.12, side * 0.55, -0.73, z, equipment);
      panel('Рукоятка концевого крана', 0.14, 0.035, 0.035, side * 0.55, -0.32, z - jointHalf, brakePaint);
    }
  }
  for (const z of [-11.33, -10.07]) {
    pipe('Поручень реального входного проёма', [[1.86, 0.36, z], [2.00, 0.47, z], [2.00, 1.58, z], [1.86, 1.69, z]], 0.025, frameMetal);
    panel('Крепление входного поручня', 0.04, 0.12, 0.10, 1.87, 0.38, z, seamMetal);
    panel('Верхнее крепление входного поручня', 0.04, 0.12, 0.10, 1.87, 1.68, z, seamMetal);
  }
  panel('Усиленный нижний лоток входа', 0.35, 0.07, 1.02, 1.88, -0.40, -10.7, runningGear);
  panel('Наружная нижняя ступень вагона', 0.38, 0.055, 0.95, 2.03, -0.68, -10.7, equipment);
  for (const x of [1.93, 2.03, 2.13]) panel('Нескользящая насечка ступени', 0.014, 0.007, 0.86, x, -0.648, -10.7, wornEdges);
  const cabGlass = material('Тонированное стекло кабины', '#18303a', 0.12, 0.35);
  const headlight = material('Фары локомотива', '#fff1cf', 0.26, 0);
  headlight.emissiveColor.set(3, 2.4, 1.5);
  const tailLight = material('Хвостовые огни', '#bb1d11', 0.3, 0);
  tailLight.emissiveColor.set(1.6, 0.024, 0.012);

  function disc(name: string, diameter: number, thickness: number, x: number, y: number, z: number, surface: PBRMaterial, axle = false) {
    const mesh = MeshBuilder.CreateCylinder(name, { diameter, height: thickness, tessellation: 24 }, scene);
    mesh.position.set(x, y, z);
    if (axle) mesh.rotation.z = Math.PI / 2;
    else mesh.rotation.x = Math.PI / 2;
    finish(mesh, surface);
  }

  function locomotive() {
    // Cross sections follow the rake of the windscreen and bevel the roof and skirt.
    const section = (z: number, width: number, rake: number) => [
      [-width + 0.21, -0.27, z], [-width, 0.06, z], [-width, 1.33, z],
      [-width + 0.12, 2.71, z + rake], [-width + 0.36, 3.04, z + rake],
      [width - 0.36, 3.04, z + rake], [width - 0.12, 2.71, z + rake],
      [width, 1.33, z], [width, 0.06, z], [width - 0.21, -0.27, z]
    ].map(point => Vector3.FromArray(point));
    const nose = section(-29.2, 1.43, 0.67);
    const rear = section(-12.65, 1.70, 0);
    const shell = [nose, section(-28.1, 1.70, 0), rear];
    finish(MeshBuilder.CreateRibbon('Кузов электровоза', { pathArray: shell, closePath: true, sideOrientation: Mesh.DOUBLESIDE }, scene), bodyMetal);
    for (const profile of [nose, rear]) {
      const center = Vector3.Center(profile[0], profile[5]);
      finish(MeshBuilder.CreateRibbon('Торец электровоза', { pathArray: [profile, profile.map(() => center)], closePath: true, sideOrientation: Mesh.DOUBLESIDE }, scene), stripePaint);
    }
    panel('Путеочиститель', 2.75, 0.37, 0.23, 0, -0.46, -29.13, runningGear);
    panel('Автосцепка', 0.32, 0.24, 0.68, 0, -0.26, -29.35, equipment);
    panel('Сцепка с первым вагоном', 0.34, 0.21, 1.14, 0, -0.32, -12.22, runningGear);
    panel('Подрамник электровоза', 2.84, 0.25, 15.2, 0, -0.32, -20.4, runningGear);
    panel('Колпак прожектора', 0.54, 0.30, 0.72, 0, 3.08, -28.25, seamMetal);
    disc('Прожектор', 0.22, 0.05, 0, 3.1, -28.63, headlight);
    for (const side of [-1, 1]) {
      const x = side * 0.60;
      panel('Уплотнение лобового стекла', 1.17, 1.20, 0.065, x, 2.01, -28.90, rubber).rotation.x = 0.452;
      panel('Лобовое стекло машиниста', 1.10, 1.12, 0.038, x, 2.03, -28.95, cabGlass).rotation.x = 0.452;
      pipe('Стеклоочиститель', [[x, 1.44, -29.29], [x + side * 0.21, 1.75, -29.15], [x - side * 0.33, 1.87, -29.10]], 0.018, rubber);
      for (const offset of [0, 0.28]) {
        disc('Ободок фары', 0.24, 0.08, side * (0.85 + offset), 0.49, -29.22, rubber);
        disc('Фара', 0.17, 0.02, side * (0.85 + offset), 0.49, -29.27, headlight);
      }
      panel('Полоса эмали', 0.035, 0.40, 15.45, side * 1.704, 0.68, -20.38, stripePaint);
      panel('Окно кабины сбоку', 0.04, 0.89, 1.34, side * 1.656, 2.01, -27.35, cabGlass).rotation.z = side * 0.087;
      panel('Дверь машиниста', 0.04, 2.20, 0.86, side * 1.71, 1.11, -25.98, seamMetal);
      panel('Стекло двери', 0.04, 0.60, 0.54, side * 1.74, 1.75, -25.98, cabGlass);
      for (const z of [-26.52, -25.44]) pipe('Поручень кабины', [[side * 1.69, 0.05, z], [side * 1.8, 0.14, z], [side * 1.8, 1.26, z], [side * 1.69, 1.31, z]], 0.025, frameMetal);
      for (const y of [-0.48, -0.23, 0.02]) panel('Подножка', 0.31, 0.04, 0.82, side * 1.63, y, -25.98, equipment);
      for (const z of [-23.8, -21, -18.2, -15.4]) {
        panel('Забор воздуха', 0.04, 0.94, 2.32, side * 1.66, 2.02, z, rubber).rotation.z = side * 0.087;
        for (let i = 0; i < 10; i++) panel('Жалюзи охлаждения', 0.065, 0.045, 2.25, side * (1.72 - i * 0.008), 1.62 + i * 0.09, z, equipment);
      }
      for (const truck of [-25.4, -15.65]) {
        panel('Рама тележки локомотива', 0.22, 0.26, 4.1, side * 1.46, -0.48, truck, runningGear);
        for (const z of [truck - 1.44, truck, truck + 1.44]) {
          disc('Бандаж', 1.05, 0.17, side * 0.78, -0.22, z, runningGear, true);
          disc('Букса', 0.31, 0.20, side * 1.52, -0.48, z, equipment, true);
        }
      }
      pipe('Тормозной рукав', [[side * 0.48, -0.16, -12.65], [side * 0.48, -0.60, -12.29], [side * 0.48, -0.15, -11.85]], 0.04, rubber);
    }
    // A low louvred engine grille keeps the roof clear beneath the catenary.
    panel('Решётка охлаждения на крыше', 1.65, 0.09, 4.65, 0, 3.06, -19, rubber);
    for (let i = 0; i < 20; i++) {
      panel('Планка решётки', 1.57, 0.045, 0.085, 0, 3.12, -21.15 + i * 0.225, equipment);
    }
  }

  // Batch the engine separately so passing trains can reuse its geometry.
  const coachBatches = batches;
  batches = new Map();
  locomotive();
  const engine = new TransformNode('Головной электровоз', scene);
  engine.parent = exterior;
  for (const [surface, meshes] of batches) {
    const merged = Mesh.MergeMeshes(meshes, true, true)!;
    merged.name = `Электровоз · ${surface.name}`;
    merged.parent = engine;
    merged.isPickable = false;
    merged.receiveShadows = true;
  }
  batches = coachBatches;
  // Cap the timber interiors with sheet steel. Keep the gangway on the corridor side.
  for (const z of [-11.91, ...jointCenters.flatMap(z => [z - jointHalf + 0.071, z + jointHalf - 0.071])]) {
    panel('Торцевая обшивка', 2.45, 2.65, 0.035, -0.60, 1.32, z, bodyMetal);
    panel('Стойка перехода', 0.20, 2.65, 0.035, 1.725, 1.32, z, bodyMetal);
    panel('Наддверная обшивка', 1, 0.39, 0.035, 1.125, 2.45, z, bodyMetal);
    if (z < 0) panel('Дверь к локомотиву', 1, 2.25, 0.035, 1.125, 1.125, z, seamMetal);
  }
  for (const side of [-1, 1]) {
    panel('Стойка хвостового окна', 1.46, 0.76, 0.04, side * 1.09, 1.53, 59.94, bodyMetal);
    disc('Корпус хвостового фонаря', 0.25, 0.09, side * 1.56, 1.16, 59.99, rubber);
    disc('Хвостовой фонарь', 0.17, 0.025, side * 1.56, 1.16, 60.05, tailLight);
    pipe('Поручень на торце', [[side * 1.55, 0.1, 59.96], [side * 1.55, 0.17, 60.06], [side * 1.55, 0.72, 60.06], [side * 1.55, 0.79, 59.96]], 0.023, frameMetal);
  }
  panel('Верх хвостового вагона', 3.64, 0.73, 0.04, 0, 2.275, 59.94, bodyMetal);
  panel('Низ хвостового вагона', 3.64, 1.15, 0.04, 0, 0.575, 59.94, bodyMetal);
  panel('Красный пояс на торце', 3.64, 0.20, 0.024, 0, 0.50, 59.97, stripePaint);
  panel('Хвостовая автосцепка', 0.30, 0.23, 0.78, 0, -0.29, 60.05, runningGear);
  for (const [surface, meshes] of batches) {
    const merged = Mesh.MergeMeshes(meshes, true, true);
    if (!merged) continue;
    merged.name = `Наружный вагон · ${surface.name}`;
    merged.parent = exterior;
    merged.receiveShadows = true;
    merged.isPickable = false;
  }

  return engine;
}
