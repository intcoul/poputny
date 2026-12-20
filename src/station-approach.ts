import { cityApproachLane } from './taxi-parking';
import { Color3, Matrix, Mesh, MeshBuilder, PBRMaterial, PointLight, Scene, Texture, TransformNode, Vector3 } from '@babylonjs/core';

export function createStationApproach(scene: Scene, station: TransformNode) {
  const root = new TransformNode('Привокзальная улица и входная площадь', scene);
  root.parent = station;
  const batches = new Map<PBRMaterial, Mesh[]>();

  function material(name: string, color: string, texture?: string, repeatU = 1, repeatV = 1) {
    const surface = new PBRMaterial(name, scene);
    surface.albedoColor = Color3.FromHexString(color).toLinearSpace();
    surface.roughness = 0.85;
    surface.metallic = 0;
    if (texture) {
      surface.albedoTexture = new Texture(`/textures/${texture}-albedo.jpg`, scene);
      surface.bumpTexture = new Texture(`/textures/${texture}-normal.jpg`, scene);
      surface.bumpTexture.level = 0.22;
      for (const map of [surface.albedoTexture, surface.bumpTexture] as Texture[]) {
        map.uScale = repeatU;
        map.vScale = repeatV;
      }
    }
    return surface;
  }
  const asphalt = material('Асфальт у входа на вокзал', '#c3cacb', 'asphalt', 16, 2);
  const paving = material('Площадь перед входом', '#c7cbc4', 'paving', 3, 12);
  const stone = material('Бордюр привокзальной площади', '#bfc4bf', 'wall', 1, 1);
  const steel = material('Ограждения привокзальной площади', '#465757');
  const paint = material('Разметка зоны высадки', '#e0dfce');
  const plaster = material('Фасад главного входа', '#d5d4cb', 'wall', 4, 3);
  const glass = material('Окна привокзального крыла', '#334b54');
  glass.roughness = 0.22;
  plaster.emissiveColor.set(0.01, 0.015, 0.018);
  const warmWindow = material('Тёплые окна привокзальной улицы', '#dfc18c');
  warmWindow.emissiveColor.set(0.44, 0.28, 0.12);
  const paleWindow = material('Холодные окна привокзальной улицы', '#a7bdba');
  paleWindow.emissiveColor.set(0.16, 0.27, 0.29);
  const dimWindow = material('Приглушённые окна привокзальной улицы', '#9a846d');
  dimWindow.emissiveColor.set(0.10, 0.065, 0.035);
  const litWindows = [warmWindow, paleWindow, dimWindow];
  const ground = material('Газон у входной площади', '#7d8b68', 'ground', 8, 8);

  function finish(mesh: Mesh, surface: PBRMaterial) {
    mesh.parent = root;
    mesh.material = surface;
    mesh.receiveShadows = true;
    mesh.isPickable = false;
    const meshes = batches.get(surface) || [];
    meshes.push(mesh);
    batches.set(surface, meshes);
    return mesh;
  }
  function box(name: string, width: number, height: number, depth: number, x: number, y: number, z: number, surface: PBRMaterial) {
    const mesh = MeshBuilder.CreateBox(name, { width, height, depth }, scene);
    mesh.position.set(x, y, z);
    return finish(mesh, surface);
  }
  finish(MeshBuilder.CreateRibbon('Плавное сужение подъездной улицы', {
    pathArray: [
      [new Vector3(2.5, -0.12, -82), new Vector3(3, -0.12, -66)],
      [new Vector3(11, -0.12, -82), new Vector3(8.7, -0.12, -66)]
    ],
    sideOrientation: Mesh.DOUBLESIDE
  }, scene), asphalt);
  box('Подъезд к зоне высадки', 5.7, 0.08, 35, 5.85, -0.16, -48.5, asphalt);
  box('Карман такси и разворотный проезд', 4, 0.08, 28, 10.7, -0.16, -47, asphalt);
  box('Тротуар вдоль стоянки', 3.2, 0.20, 18, 14.3, -0.06, -42, paving);
  box('Площадка перед дверьми вокзала', 12.9, 0.20, 2, 9.45, -0.06, -30, paving);
  box('Дорожка от стоянки к дверям', 7.2, 0.20, 2, 12.3, -0.06, -32, paving);
  box('Зелёная полоса справа от площади', 15.5, 0.16, 32, 23.65, -0.22, -45, ground);
  box('Основание фасада у главного входа', 7.8, 0.25, 9, 17.3, -0.08, -24.5, stone);
  box('Крыло главного входа', 7.7, 5.9, 8.9, 17.25, 2.95, -24.5, plaster);
  box('Карниз главного фасада', 7.95, 0.20, 9.1, 17.25, 5.95, -24.5, stone);
  for (const x of [15.25, 18.85]) {
    box('Рама окна главного фасада', 2.0, 2.80, 0.16, x, 2.85, -29.03, stone);
    box('Окно главного фасада', 1.76, 2.56, 0.04, x, 2.85, -29.13, glass);
    box('Оконный переплёт главного фасада', 0.06, 2.56, 0.07, x, 2.85, -29.17, stone);
    box('Фрамуга окна главного фасада', 1.76, 0.06, 0.07, x, 3.55, -29.17, stone);
  }
  box('Козырёк городского входа', 7.6, 0.15, 1.5, 7.5, 3.84, -29.65, steel);
  box('Кромка бордюра у такси', 0.15, 0.16, 18, 12.72, -0.04, -42, stone);
  box('Бордюр перед главным входом', 5.7, 0.16, 0.15, 5.85, -0.04, -31, stone);
  box('Левый бордюр подъездной дороги', 0.15, 0.16, 35, 2.95, -0.04, -48.5, stone);
  for (let z = -63; z < -44; z += 8) box('Осевая разметка у вокзала', 0.10, 0.006, 3.5, 5.85, -0.115, z, paint);
  box('Разметка стоянки такси', 0.10, 0.006, 14, 10.1, -0.115, -46.5, paint);
  for (const z of [-53.5, -46.5, -39.5]) box('Граница места такси', 2.5, 0.006, 0.10, 11.35, -0.115, z, paint);
  for (const z of [-46.5, -39.5, -34]) {
    box('Столбик у тротуара', 0.10, 0.88, 0.10, 12.92, 0.44, z, steel);
    box('Светлая полоса столбика', 0.105, 0.12, 0.105, 12.92, 0.70, z, paint);
  }
  for (let z = -62; z < -30; z += 2.4) {
    box('Ограда между улицей и путями', 0.07, 1.15, 0.07, 2.6, 0.50, z, steel);
    for (const height of [0.38, 0.90]) box('Поручень ограды у путей', 0.04, 0.045, 2.4, 2.6, height, z + 1.2, steel);
  }
  for (const z of [-42, -32]) {
    box('Стойка освещения привокзальной площади', 0.11, 4.2, 0.11, 15.68, 2.1, z, steel);
    box('Плафон освещения площади', 0.45, 0.12, 0.65, 15.68, 4.14, z, stone);
  }

  box('Земля под привокзальным кварталом', 104, 0.12, 140, 54.7, -0.28, -88, ground);
  box('Продолжение подъездной улицы', 8.5, 0.08, 58, 6.75, -0.16, -111, asphalt);
  box('Дальний тротуар подъездной улицы', 3.2, 0.16, 58, 12.75, -0.03, -111, paving);
  for (const x of [2.45, 11.1]) box('Кромка дальней улицы', 0.15, 0.20, 58, x, -0.03, -111, stone);
  for (const [x, z, width, height, depth] of [[31, -64, 17, 10, 11], [-94, -87, 18, 15, 11], [35, -104, 21, 19, 13], [-88, -122, 20, 12, 12], [38, -146, 27, 16, 12], [63, -90, 19, 26, 16]]) {
    box('Жилой дом у привокзальной улицы', width, height, depth, x, height / 2, z, plaster);
    const base = x < 0 ? -1.15 : -0.70;
    box('Цоколь привокзального дома', width + 0.15, 0.60 - base, depth + 0.15, x, (0.60 + base) / 2, z, stone);
    box('Карниз привокзального дома', width + 0.3, 0.22, depth + 0.3, x, height, z, stone);
    for (let floor = 0; floor < Math.floor(height / 2.8); floor++) {
      for (let column = 0; column < 5; column++) {
        const windowX = x - width * 0.39 + column * width * 0.195;
        box('Оконная ниша привокзального дома', 1.4, 1.6, 0.12, windowX, 1.7 + floor * 2.8, z + depth / 2 + 0.02, stone);
        const lit = (floor + column * 3 + Math.abs(x)) % 5 < 2;
        box('Ночное окно привокзального дома', 1.2, 1.4, 0.03, windowX, 1.7 + floor * 2.8, z + depth / 2 + 0.09, lit ? litWindows[(floor + column + Math.abs(x)) % litWindows.length] : glass);
      }
    }
  }
  for (const [x, z, height] of [[22, -38, 6], [27, -46, 8], [34, -33, 9], [18, -61, 7], [-6, -72, 8], [19, -83, 9], [48, -54, 12]]) {
    const trunk = MeshBuilder.CreateCylinder('Ствол дерева привокзального сквера', { diameter: 0.25, height: height * 0.62, tessellation: 8 }, scene);
    trunk.position.set(x, height * 0.31, z); finish(trunk, steel);
    for (let branch = 0; branch < 4; branch++) {
      const crown = MeshBuilder.CreateSphere('Раздельная крона привокзального сквера', { diameter: 1, segments: 6 }, scene);
      crown.position.set(x + (branch % 2 - 0.5) * 1.9, height * 0.70 + Math.floor(branch / 2) * 1.15, z + (Math.floor(branch / 2) - 0.5) * 1.7);
      crown.scaling.set(height * 0.43, height * 0.47, height * 0.42); finish(crown, ground);
    }
  }
  for (const z of [-46, -36]) {
    box('Каменная кромка станционного цветника', 2.1, 0.35, 4.8, 17, 0.12, z, stone);
    box('Земля в станционном цветнике', 1.85, 0.08, 4.55, 17, 0.32, z, ground);
    for (let shrub = 0; shrub < 5; shrub++) {
      const bush = MeshBuilder.CreateSphere('Кусты в привокзальном цветнике', { diameter: 1, segments: 5 }, scene);
      bush.position.set(17 + (shrub % 2 - 0.5) * 0.7, 0.75, z - 1.7 + shrub * 0.85);
      bush.scaling.set(1.1, 0.9, 1.2); finish(bush, ground);
    }
  }
  // A low segmented concrete railway fence separates the outer track from the street.
  for (let z = -128; z < 120; z += 4) {
    box('Секция ограды вдоль третьего пути', 0.12, 1.58, 3.98, -34, -0.36, z + 2, stone);
    box('Стойка путевой ограды', 0.22, 1.72, 0.2, -34, -0.30, z, stone);
    box('Верхняя кромка путевой ограды', 0.18, 0.07, 4, -34, 0.46, z + 2, steel);
  }
  box('Свет под входным козырьком', 5.9, 0.04, 0.30, 7.5, 3.72, -29.65, warmWindow);
  const entranceLight = new PointLight('Лампа входной площади вокзала', new Vector3(12.9, 4.0, -32), scene);
  entranceLight.parent = root; entranceLight.diffuse.set(1, 0.82, 0.57); entranceLight.intensity = 14; entranceLight.range = 24; entranceLight.renderPriority = 2;
  root.computeWorldMatrix(true);
  const inverse = Matrix.Invert(root.getWorldMatrix());
  for (const meshes of batches.values()) {
    const merged = Mesh.MergeMeshes(meshes, true, true);
    if (!merged) continue;
    merged.bakeTransformIntoVertices(inverse);
    merged.parent = root;
    merged.receiveShadows = true;
    merged.isPickable = false;
  }
  entranceLight.includedOnlyMeshes = root.getChildMeshes();
  // Only the terminus joins the next street here. Keep the railway cutting open on the left.
  const bend = new TransformNode('Выезд с конечной станции', scene);
  bend.parent = root;
  const path = (offset: number) => Array.from({ length: 41 }, (_, i) => {
    const z = -140 - 2 * i;
    return new Vector3(cityApproachLane(z).x + offset, -0.12, z);
  });
  const ribbon = (name: string, left: number, right: number, surface: PBRMaterial, y: number) => {
    const mesh = MeshBuilder.CreateRibbon(name, {
      pathArray: [path(left), path(right)], sideOrientation: Mesh.DOUBLESIDE
    }, scene);
    mesh.parent = bend;
    mesh.position.y = y;
    mesh.material = surface;
    mesh.isPickable = false;
  };
  ribbon('Выезд в город', -3.5, 7, asphalt, 0);
  ribbon('Обочина вдоль путей', -3.55, -3.47, paint, 0.006);
  ribbon('Осевая линия выезда', 1.69, 1.81, paint, 0.006);
  ribbon('Тротуар вдоль выезда', 7, 10.6, paving, 0.15);
  ribbon('Газон на повороте', -3.5, 100, ground, -0.09);
  const headlightSurfaces = root.getChildMeshes().filter(mesh => [asphalt, paving, stone, paint].includes(mesh.material as PBRMaterial));
  return { root, bend, headlightSurfaces };
}
