import { Color3, Mesh, MeshBuilder, PBRMaterial, PointLight, Quaternion, Scene, Texture, TransformNode, Vector3, VertexData } from '@babylonjs/core';
import { routeSceneryScale } from './route.ts';

const ROUTE_Z = Math.round(86600 * routeSceneryScale);

export function createFutureLandmark(scene: Scene, parent: TransformNode, heightAt: (x: number, absoluteZ: number) => number) {
  const root = new TransformNode('Горная оранжерея над долиной', scene);
  root.parent = parent;
  root.metadata = { routeZ: ROUTE_Z, uniqueLandmark: true };
  const batches = new Map<PBRMaterial, Mesh[]>();

  function material(name: string, color: string, roughness: number, metallic = 0) {
    const surface = new PBRMaterial(name, scene);
    surface.albedoColor = Color3.FromHexString(color).toLinearSpace();
    surface.roughness = roughness;
    surface.metallic = metallic;
    surface.maxSimultaneousLights = 2;
    surface.environmentIntensity = 0.35;
    return surface;
  }

  const concrete = material('Оранжерея · минеральные светлые опоры', '#9caaa1', 0.78);
  const frame = material('Оранжерея · бронзированный несущий каркас', '#626d66', 0.40, 0.55);
  const deck = material('Оранжерея · тёмные террасы', '#47574d', 0.76);
  const soil = material('Оранжерея · посадочный грунт', '#303e2e', 0.98);
  const leaves = material('Оранжерея · листва и раздельные силуэты кустов', '#d5d9c7', 0.98);
  const vegetationAtlas = new Texture('/textures/vegetation-atlas.png', scene);
  vegetationAtlas.hasAlpha = true;
  vegetationAtlas.anisotropicFilteringLevel = 4;
  vegetationAtlas.wrapU = Texture.CLAMP_ADDRESSMODE;
  vegetationAtlas.wrapV = Texture.CLAMP_ADDRESSMODE;
  leaves.albedoTexture = vegetationAtlas;
  leaves.useAlphaFromAlbedoTexture = true;
  leaves.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHATEST;
  leaves.alphaCutOff = 0.45;
  leaves.backFaceCulling = false;
  leaves.twoSidedLighting = true;
  const bark = material('Оранжерея · стволы деревьев', '#6a624c', 0.92);
  bark.albedoTexture = new Texture('/textures/vegetation-bark-albedo.jpg', scene);
  const glass = material('Оранжерея · приглушённое бирюзовое стекло', '#45675f', 0.19, 0.12);
  glass.alpha = 0.22;
  glass.backFaceCulling = false;
  glass.emissiveColor.set(0.012, 0.032, 0.025);
  glass.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
  const amber = material('Оранжерея · янтарные линии террас', '#ffd899', 0.48);
  amber.emissiveColor.set(0.95, 0.46, 0.12);
  const turquoise = material('Оранжерея · тихие бирюзовые линии', '#78b3a8', 0.48);
  turquoise.emissiveColor.set(0.12, 0.43, 0.35);
  concrete.emissiveColor.set(0.009, 0.012, 0.010);
  const metalNormal = new Texture('/textures/metal-normal.jpg', scene);
  metalNormal.gammaSpace = false;
  metalNormal.level = 0.08;
  frame.bumpTexture = metalNormal;

  function add(mesh: Mesh, surface: PBRMaterial) {
    mesh.parent = root;
    mesh.material = surface;
    mesh.isPickable = false;
    mesh.receiveShadows = true;
    const meshes = batches.get(surface) ?? [];
    meshes.push(mesh);
    batches.set(surface, meshes);
    return mesh;
  }

  function tube(name: string, path: Vector3[], radius: number, surface = frame) {
    return add(MeshBuilder.CreateTube(name, { path, radius, tessellation: 8, cap: Mesh.CAP_ALL }, scene), surface);
  }

  function beam(name: string, start: Vector3, end: Vector3, radius: number, surface = frame) {
    const direction = end.subtract(start);
    const mesh = MeshBuilder.CreateCylinder(name, { diameter: radius * 2, height: direction.length(), tessellation: 10 }, scene);
    mesh.position.copyFrom(start.add(end).scale(0.5));
    mesh.rotationQuaternion = Quaternion.FromUnitVectorsToRef(Vector3.Up(), direction.normalize(), new Quaternion());
    return add(mesh, surface);
  }

  function ellipse(x: number, y: number, z: number, radiusX: number, radiusZ: number, segments = 64) {
    return Array.from({ length: segments + 1 }, (_, index) => {
      const angle = index / segments * Math.PI * 2;
      return new Vector3(x + Math.cos(angle) * radiusX, y, z + Math.sin(angle) * radiusZ);
    });
  }

  const plantCards = new Map<number, VertexData>();
  for (const [tile, leftPixel, bottomPixel, rightPixel, topPixel] of [
    [0, 33, 29, 479, 496], [1, 70, 118, 462, 399], [2, 94, 113, 421, 397],
    [6, 125, 65, 410, 434], [7, 64, 103, 393, 450], [8, 47, 139, 481, 393]
  ]) {
    const card = new VertexData();
    card.positions = [-0.5, -0.5, -0.12, 0, -0.5, 0.10, 0.5, -0.5, -0.12, -0.5, 0.5, -0.12, 0, 0.5, 0.10, 0.5, 0.5, -0.12];
    card.indices = [0, 3, 1, 1, 3, 4, 1, 4, 2, 2, 4, 5];
    card.normals = [];
    VertexData.ComputeNormals(card.positions, card.indices, card.normals);
    const left = ((tile % 4) * 512 + leftPixel) / 2048;
    const right = ((tile % 4) * 512 + rightPixel) / 2048;
    const bottom = (Math.floor(tile / 4) * 512 + bottomPixel) / 1536;
    const top = (Math.floor(tile / 4) * 512 + topPixel) / 1536;
    card.uvs = [left, bottom, (left + right) / 2, bottom, right, bottom, left, top, (left + right) / 2, top, right, top];
    plantCards.set(tile, card);
  }

  function foliageCluster(tile: number, position: Vector3, width: number, height: number, yaw: number) {
    for (let crossing = 0; crossing < 2; crossing++) {
      const card = new Mesh('Изогнутая фотографическая крона сада', scene);
      plantCards.get(tile)!.applyToMesh(card);
      card.position.copyFrom(position);
      card.scaling.set(width * (crossing ? 0.88 : 1), height * (crossing ? 0.94 : 1), width * 0.65);
      card.rotation.set(crossing ? -0.12 : 0.06, yaw + crossing * 1.45, crossing ? 0.04 : -0.04);
      add(card, leaves);
    }
  }

  function platform(x: number, y: number, z: number, radiusX: number, radiusZ: number, thickness: number, entrances: number[] = []) {
    const floor = MeshBuilder.CreateCylinder('Овальная несущая плита террасы', { diameter: 2, height: thickness, tessellation: 64 }, scene);
    floor.scaling.set(radiusX, 1, radiusZ);
    floor.position.set(x, y - thickness / 2, z);
    add(floor, deck);
    tube('Глубокая краевая балка террасы', ellipse(x, y - thickness * 0.65, z, radiusX - 0.35, radiusZ - 0.35), thickness * 0.48, concrete);
    tube('Тёплая световая кромка террасы', ellipse(x, y + 0.12, z, radiusX - 0.2, radiusZ - 0.2), 0.16, amber);
    const railing = ellipse(x, y + 1.35, z, radiusX - 0.6, radiusZ - 0.6);
    const isEntrance = (angle: number) => entrances.some(entrance => Math.abs(Math.atan2(Math.sin(angle - entrance), Math.cos(angle - entrance))) < 0.12);
    let railSection: Vector3[] = [];
    for (let index = 0; index < railing.length; index++) {
      if (isEntrance(index / 64 * Math.PI * 2)) {
        if (railSection.length > 1) tube('Поручень наружной галереи между мостами', railSection, 0.10);
        railSection = [];
      } else railSection.push(railing[index]);
    }
    if (railSection.length > 1) tube('Поручень наружной галереи между мостами', railSection, 0.10);
    for (let index = 0; index < 36; index++) {
      const angle = index / 36 * Math.PI * 2;
      if (isEntrance(angle)) continue;
      const base = new Vector3(x + Math.cos(angle) * (radiusX - 0.6), y, z + Math.sin(angle) * (radiusZ - 0.6));
      beam('Стойка ограждения галереи', base, base.add(new Vector3(0, 1.35, 0)), 0.07);
    }
  }

  function plantingRing(x: number, y: number, z: number, radiusX: number, radiusZ: number, entrances: number[]) {
    const outer = ellipse(x, y + 0.55, z, radiusX, radiusZ);
    const inner = ellipse(x, y + 0.55, z, radiusX - 3.6, radiusZ - 3.6);
    const isEntrance = (angle: number) => entrances.some(entrance => Math.abs(Math.atan2(Math.sin(angle - entrance), Math.cos(angle - entrance))) < 0.19);
    let outerBed: Vector3[] = [];
    let innerBed: Vector3[] = [];
    function finishBed() {
      if (outerBed.length > 1) {
        add(MeshBuilder.CreateRibbon('Участок кольцевого сада между проходами', { pathArray: [outerBed, innerBed], sideOrientation: Mesh.DOUBLESIDE }, scene), soil);
        tube('Кромка встроенной клумбы', outerBed, 0.20, concrete);
        tube('Внутренняя кромка встроенной клумбы', innerBed, 0.20, concrete);
        beam('Торец клумбы у прохода', outerBed[0], innerBed[0], 0.20, concrete);
        beam('Торец клумбы после прохода', outerBed.at(-1)!, innerBed.at(-1)!, 0.20, concrete);
      }
      outerBed = [];
      innerBed = [];
    }
    for (let index = 0; index < outer.length; index++) {
      if (isEntrance(index / 64 * Math.PI * 2)) finishBed();
      else { outerBed.push(outer[index]); innerBed.push(inner[index]); }
    }
    finishBed();
    for (let index = 0; index < 26; index++) {
      const angle = index / 26 * Math.PI * 2;
      if (isEntrance(angle)) continue;
      const height = 2.4 + index % 4 * 0.25;
      const position = new Vector3(x + Math.cos(angle) * (radiusX - 1.8), y + 0.55 + height / 2, z + Math.sin(angle) * (radiusZ - 1.8));
      foliageCluster(6 + index % 3, position, 4.6 + index % 3 * 0.35, height, angle);
    }
  }

  function support(x: number, z: number, deckY: number, directionX: number, directionZ: number) {
    const ground = heightAt(x, ROUTE_Z + z);
    const foot = MeshBuilder.CreateCylinder('Заглублённая пята опоры оранжереи', { diameterTop: 4.0, diameterBottom: 6.2, height: 3.2, tessellation: 12 }, scene);
    foot.position.set(x, ground - 0.5, z);
    add(foot, concrete);
    const shoulder = new Vector3(x, deckY - 7.0, z);
    beam('Главная колонна от рельефа до террасы', new Vector3(x, ground - 1.5, z), shoulder, 1.05, concrete);
    beam('Развилка несущей колонны', shoulder, new Vector3(x + directionX * 5, deckY - 1, z + directionZ * 5), 0.72, concrete);
    beam('Обратная ветвь несущей колонны', shoulder, new Vector3(x - directionX * 3, deckY - 1, z - directionZ * 3), 0.62, concrete);
    return { ground, shoulder, x, z };
  }

  function supportPlatform(x: number, y: number, z: number, radiusX: number, radiusZ: number) {
    const supports = [];
    for (const side of [-1, 1]) {
      for (const end of [-1, 1]) supports.push(support(x + side * radiusX * 0.50, z + end * radiusZ * 0.52, y, side, end));
    }
    for (let index = 0; index < 8; index++) {
      const angle = index / 8 * Math.PI * 2;
      beam('Радиальное ребро под овальной террасой', new Vector3(x, y - 2.5, z), new Vector3(x + Math.cos(angle) * radiusX * 0.94, y - 1.3, z + Math.sin(angle) * radiusZ * 0.94), 0.48);
    }
    for (const [first, second] of [[supports[0], supports[1]], [supports[2], supports[3]]]) {
      beam('Диагональная связь опор', new Vector3(first.x, Math.max(first.ground, second.ground) + 2.5, first.z), second.shoulder, 0.35);
      beam('Обратная диагональная связь опор', new Vector3(second.x, Math.max(first.ground, second.ground) + 2.5, second.z), first.shoulder, 0.35);
    }
  }

  function conservatory(x: number, y: number, z: number, radiusX: number, radiusZ: number, height: number) {
    const rings: Vector3[][] = [];
    for (let latitude = 0; latitude <= 10; latitude++) {
      const angle = latitude / 10 * 1.48;
      rings.push(ellipse(x, y + Math.sin(angle) * height, z, Math.cos(angle) * radiusX, Math.cos(angle) * radiusZ));
    }
    add(MeshBuilder.CreateRibbon('Криволинейная стеклянная оболочка оранжереи', { pathArray: rings, sideOrientation: Mesh.DOUBLESIDE }, scene), glass);
    for (const ring of [rings[0], rings[3], rings[6], rings[9]]) tube('Горизонтальный пояс пространственного каркаса', ring, 0.22);
    for (let rib = 0; rib < 20; rib++) {
      const angle = rib / 20 * Math.PI * 2;
      const path = [];
      for (let latitude = 0; latitude <= 16; latitude++) {
        const slope = latitude / 16 * 1.48;
        path.push(new Vector3(x + Math.cos(angle) * Math.cos(slope) * radiusX, y + Math.sin(slope) * height, z + Math.sin(angle) * Math.cos(slope) * radiusZ));
      }
      tube('Меридиональное ребро стеклянного свода', path, 0.26);
    }
    const crown = MeshBuilder.CreateCylinder('Вентиляционная корона стеклянного свода', { diameter: 2, height: 1.1, tessellation: 48 }, scene);
    crown.scaling.set(radiusX * 0.095, 1, radiusZ * 0.095);
    crown.position.set(x, y + height, z);
    add(crown, frame);
    tube('Бирюзовая линия вентиляционной короны', ellipse(x, y + height + 0.5, z, radiusX * 0.095, radiusZ * 0.095), 0.12, turquoise);
  }

  function tree(x: number, y: number, z: number, height: number, turn: number) {
    const fork = new Vector3(x, y + height * 0.62, z);
    beam('Ствол дерева под стеклом', new Vector3(x, y, z), fork, height * 0.027, bark);
    for (let branch = 0; branch < 4; branch++) {
      const angle = turn + branch * 2.1;
      const center = new Vector3(x + Math.cos(angle) * height * 0.17, y + height * (0.68 + branch % 2 * 0.09), z + Math.sin(angle) * height * 0.17);
      beam('Ветвь дерева под стеклом', fork, center, height * 0.012, bark);
      foliageCluster(branch % 3, center, height * 0.56, height * 0.54, angle);
    }
  }

  function gallery(start: Vector3, bend: Vector3, end: Vector3) {
    const path: Vector3[] = [];
    for (let step = 0; step <= 28; step++) {
      const amount = step / 28;
      path.push(start.scale((1 - amount) ** 2).add(bend.scale(2 * (1 - amount) * amount)).add(end.scale(amount * amount)));
    }
    const sides = [-1, 1].map(side => path.map((point, index) => {
      const direction = path[Math.min(path.length - 1, index + 1)].subtract(path[Math.max(0, index - 1)]).normalize();
      return point.add(new Vector3(-direction.z * side * 2.4, 0, direction.x * side * 2.4));
    }));
    add(MeshBuilder.CreateRibbon('Изогнутая пешеходная галерея между садами', { pathArray: sides, sideOrientation: Mesh.DOUBLESIDE }, scene), deck);
    for (const side of sides) {
      tube('Несущая балка пешеходной галереи', side.map(point => point.add(new Vector3(0, -0.6, 0))), 0.42);
      tube('Янтарная дорожка мостового ограждения', side.map(point => point.add(new Vector3(0, 0.22, 0))), 0.11, amber);
      tube('Верхний поручень мостового ограждения', side.map(point => point.add(new Vector3(0, 1.35, 0))), 0.09);
      for (let index = 0; index < side.length; index += 3) beam('Стойка мостового ограждения', side[index], side[index].add(new Vector3(0, 1.35, 0)), 0.07);
    }
    const canopy: Vector3[][] = [];
    for (let index = 0; index < path.length; index++) {
      const across = sides[1][index].subtract(sides[0][index]).normalize();
      const rib: Vector3[] = [];
      for (let segment = 0; segment <= 10; segment++) {
        const angle = segment / 10 * Math.PI;
        rib.push(path[index].add(across.scale(Math.cos(angle) * 2.5)).add(new Vector3(0, 1.3 + Math.sin(angle) * 2.8, 0)));
      }
      canopy.push(rib);
      if (index % 4 === 0) tube('Арка стеклянного перехода', rib, 0.12);
    }
    add(MeshBuilder.CreateRibbon('Прозрачное покрытие инженерного перехода', { pathArray: canopy, sideOrientation: Mesh.DOUBLESIDE }, scene), glass);
    tube('Спокойная бирюзовая линия перехода', canopy.map(rib => rib[5]), 0.10, turquoise);
  }

  let highestGround = -Infinity;
  for (const x of [-100, -125, -150, -175, -200, -225, -250, -275, -295]) {
    for (const z of [-105, -70, -35, 0, 35, 70, 105]) highestGround = Math.max(highestGround, heightAt(x, ROUTE_Z + z));
  }
  const base = highestGround + 13;
  platform(-205, base - 6, 5, 62, 73, 2.6, [-0.90, 2.18]);
  platform(-205, base, 5, 53, 64, 1.8);
  supportPlatform(-205, base - 6, 5, 62, 73);
  for (let index = 0; index < 12; index++) {
    const angle = index / 12 * Math.PI * 2;
    const lower = new Vector3(-205 + Math.cos(angle) * 49, base - 6, 5 + Math.sin(angle) * 60);
    const upper = new Vector3(-205 + Math.cos(angle) * 48, base - 1, 5 + Math.sin(angle) * 59);
    beam('Колонна между двумя уровнями центрального сада', lower, upper, 0.30);
  }
  plantingRing(-205, base - 6, 5, 59, 70, [-0.90, 2.18]);
  conservatory(-205, base + 0.1, 5, 50, 61, 29);
  for (const [x, z, height, angle] of [[-228, -22, 14, 0.2], [-181, -18, 12, 1.4], [-220, 24, 17, 2.6], [-180, 30, 15, 0.8], [-208, -39, 11, 3.8], [-205, 48, 12, 2.1]]) tree(x, base, z, height, angle);
  const coreGround = heightAt(-205, ROUTE_Z + 5);
  beam('Центральное ядро с лифтом оранжереи', new Vector3(-205, coreGround - 1, 5), new Vector3(-205, base + 5, 5), 3.0, concrete);
  for (const angle of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) beam('Вертикальное остекление лифтового ядра', new Vector3(-205 + Math.cos(angle) * 3.08, coreGround + 1, 5 + Math.sin(angle) * 3.08), new Vector3(-205 + Math.cos(angle) * 3.08, base + 4, 5 + Math.sin(angle) * 3.08), 0.11, turquoise);

  platform(-126, base - 8, -78, 29, 35, 1.8, [2.16]);
  supportPlatform(-126, base - 8, -78, 29, 35);
  plantingRing(-126, base - 8, -78, 26, 32, [2.16]);
  conservatory(-126, base - 7.9, -78, 21, 27, 16);
  tree(-130, base - 8, -80, 10, 0.8);
  tree(-120, base - 8, -69, 8, 2.2);
  gallery(new Vector3(-141, base - 8, -51), new Vector3(-151, base - 7, -27), new Vector3(-168, base - 6, -49));

  platform(-269, base - 6, 78, 28, 30, 1.9, [-0.97]);
  supportPlatform(-269, base - 6, 78, 28, 30);
  platform(-269, base + 5, 78, 23, 25, 1.7);
  conservatory(-269, base + 5.1, 78, 21, 23, 18);
  plantingRing(-269, base - 6, 78, 25, 27, [-0.97]);
  const shaft = MeshBuilder.CreateCylinder('Стеклянное ядро обзорного павильона', { diameter: 13, height: 11, tessellation: 32 }, scene);
  shaft.position.set(-269, base - 0.5, 78);
  add(shaft, glass);
  for (let index = 0; index < 8; index++) {
    const angle = index / 8 * Math.PI * 2;
    const x = -269 + Math.cos(angle) * 6.6;
    const z = 78 + Math.sin(angle) * 6.6;
    beam('Колонна поднятого обзорного павильона', new Vector3(x, base - 6, z), new Vector3(x, base + 5, z), 0.3);
    beam('Радиальная консоль обзорного павильона', new Vector3(x, base - 1, z), new Vector3(-269 + Math.cos(angle) * 21, base + 4, 78 + Math.sin(angle) * 23), 0.30);
  }
  tree(-269, base + 5, 78, 9, 1.1);
  gallery(new Vector3(-239, base - 6, 62), new Vector3(-250, base - 6, 38), new Vector3(-253, base - 6, 53));

  const galleryLights = [
    { name: 'Тёплый внутренний свет центрального сада', x: -205, y: base + 22, z: 5, ceiling: base + 28.5, radius: 2.4, intensity: 1300 },
    { name: 'Тёплый внутренний свет обзорного павильона', x: -269, y: base + 20, z: 78, ceiling: base + 22.5, radius: 1.2, intensity: 450 }
  ];
  for (const fixture of galleryLights) {
    beam('Подвес внутреннего светильника сада', new Vector3(fixture.x, fixture.ceiling, fixture.z), new Vector3(fixture.x, fixture.y, fixture.z), 0.07);
    tube('Кольцевой светильник под стеклянным сводом', ellipse(fixture.x, fixture.y, fixture.z, fixture.radius, fixture.radius, 32), 0.12, amber);
  }
  for (const [surface, meshes] of batches) {
    const merged = Mesh.MergeMeshes(meshes, true, true, undefined, false, false);
    if (!merged) continue;
    merged.name = surface.name;
    merged.parent = root;
    merged.isPickable = false;
    merged.receiveShadows = true;
  }
  const illuminatedMeshes = root.getChildMeshes();
  for (const fixture of galleryLights) {
    const light = new PointLight(fixture.name, new Vector3(fixture.x, fixture.y, fixture.z), scene);
    light.parent = root;
    light.diffuse = new Color3(1, 0.76, 0.49);
    light.intensity = fixture.intensity;
    light.range = 60;
    light.renderPriority = 2;
    light.includedOnlyMeshes = illuminatedMeshes;
  }
  root.position.z = ROUTE_Z;
  root.setEnabled(false);

  function update(distance: number) {
    const offset = ROUTE_Z - distance;
    root.position.z = offset;
    root.setEnabled(Math.abs(offset) < 650);
  }

  return { root, update };
}
