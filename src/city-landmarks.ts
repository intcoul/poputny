import { Color3, DynamicTexture, Mesh, MeshBuilder, PBRMaterial, Scene, StandardMaterial, Texture, TransformNode, Vector3, VertexData } from '@babylonjs/core';

export function addCityLandmarks(scene: Scene, city: TransformNode) {
  const root = new TransformNode('Старый центр и ночная пешеходная галерея', scene);
  root.parent = city;
  const batches = new Map<PBRMaterial | StandardMaterial, Mesh[]>();
  function surface(name: string, color: string, roughness = 0.8, metal = 0) {
    const material = new PBRMaterial(name, scene);
    material.albedoColor = Color3.FromHexString(color).toLinearSpace();
    material.roughness = roughness;
    material.metallic = metal;
    return material;
  }
  const facades = [surface('Песочная штукатурка ночного центра', '#b7a686'), surface('Приглушённый терракотовый фасад центра', '#987262'), surface('Серо-зелёный фасад центра', '#8c9b8e')];
  for (const facade of facades) {
    facade.albedoTexture = new Texture('/textures/wall-albedo.jpg', scene);
    facade.bumpTexture = new Texture('/textures/wall-normal.jpg', scene);
    facade.bumpTexture.level = 0.14;
    for (const map of [facade.albedoTexture, facade.bumpTexture] as Texture[]) { map.uScale = 6; map.vScale = 3; }
    facade.emissiveColor.set(0.018, 0.016, 0.011);
  }
  const stone = surface('Известняковые карнизы городского центра', '#c7c2aa', 0.73);
  const bronze = surface('Тёмный бронзовый профиль городской галереи', '#6c6c5b', 0.35, 0.65);
  const roof = surface('Фальцевая кровля старого центра', '#3c4947', 0.48, 0.52);
  const glass = surface('Глубокие стёкла ночного центра', '#142b30', 0.20, 0.20);
  const windows = surface('Тёплые внутренние окна старого центра', '#bbaa7b', 0.6);
  windows.emissiveColor.set(0.40, 0.29, 0.14);
  const lamp = surface('Янтарные линии центра', '#ecd7a2', 0.35);
  lamp.emissiveColor.set(1.6, 0.91, 0.34);
  const galleryGlass = surface('Стеклянный свод пешеходной галереи', '#71978f', 0.15, 0.12);
  galleryGlass.alpha = 0.24;
  galleryGlass.backFaceCulling = false;

  function finish(mesh: Mesh, material: PBRMaterial | StandardMaterial, parent = root) {
    mesh.parent = parent;
    mesh.material = material;
    mesh.receiveShadows = true;
    mesh.isPickable = false;
    const batch = batches.get(material) ?? [];
    batch.push(mesh);
    batches.set(material, batch);
    return mesh;
  }
  function box(name: string, size: number[], position: number[], material: PBRMaterial, parent = root) {
    const mesh = MeshBuilder.CreateBox(name, { width: size[0], height: size[1], depth: size[2] }, scene);
    mesh.position.set(position[0], position[1], position[2]);
    return finish(mesh, material, parent);
  }
  function tube(name: string, points: Vector3[], radius: number, material: PBRMaterial, parent = root) {
    return finish(MeshBuilder.CreateTube(name, { path: points, radius, tessellation: 8 }, scene), material, parent);
  }
  const spillTexture = new DynamicTexture('Мягкий конус фасадной подсветки', { width: 128, height: 256 }, scene, false);
  const context = spillTexture.getContext();
  context.clearRect(0, 0, 128, 256);
  const spill = context.createRadialGradient(64, 240, 4, 64, 170, 110);
  spill.addColorStop(0, 'rgba(255,224,158,0.48)');
  spill.addColorStop(0.32, 'rgba(255,212,129,0.22)');
  spill.addColorStop(1, 'rgba(255,198,110,0)');
  context.fillStyle = spill;
  context.fillRect(0, 0, 128, 256);
  spillTexture.hasAlpha = true;
  spillTexture.update();
  const uplight = new StandardMaterial('Отражённое тепло фасадных светильников', scene);
  uplight.emissiveTexture = spillTexture;
  uplight.opacityTexture = spillTexture;
  uplight.diffuseColor = Color3.Black();
  uplight.specularColor = Color3.Black();
  uplight.disableLighting = true;
  uplight.disableDepthWrite = true;

  function archedWindow(x: number, y: number, parent: TransformNode, material: PBRMaterial) {
    const arch: Vector3[] = [new Vector3(x - 0.82, y - 1.1, -5.09), new Vector3(x - 0.82, y + 0.25, -5.09)];
    for (let part = 0; part <= 12; part++) {
      const angle = Math.PI - part * Math.PI / 12;
      arch.push(new Vector3(x + Math.cos(angle) * 0.82, y + 0.25 + Math.sin(angle) * 0.82, -5.09));
    }
    arch.push(new Vector3(x + 0.82, y - 1.1, -5.09));
    const data = new VertexData();
    data.positions = arch.flatMap(point => point.asArray());
    data.indices = [];
    for (let corner = 1; corner < arch.length - 1; corner++) data.indices.push(0, corner, corner + 1);
    data.normals = arch.flatMap(() => [0, 0, -1]);
    data.uvs = arch.flatMap(point => [(point.x - x + 0.82) / 1.64, (point.y - y + 1.1) / 2.2]);
    const pane = new Mesh('Арочное окно городского дома', scene);
    data.applyToMesh(pane);
    finish(pane, material, parent);
    tube('Изогнутый каменный наличник', arch, 0.10, stone, parent);
    box('Подоконник арочного окна', [2.0, 0.16, 0.32], [x, y - 1.15, -5.16], stone, parent);
    box('Вертикальный переплёт арки', [0.055, 2.18, 0.07], [x, y, -5.15], bronze, parent);
    box('Поперечина под оконной аркой', [1.65, 0.055, 0.07], [x, y + 0.25, -5.15], bronze, parent);
  }
  for (const [index, block] of [
    [-81, 220.25, 44, 12.5, 0], [-133, 220.25, 45, 16.2, 1], [-180, 220.25, 33, 11.8, 2],
    [-80, 252.25, 44, 15.8, 2], [-128, 252.25, 47, 13.0, 0], [-179, 252.25, 39, 18.5, 1]
  ].entries()) {
    const [x, z, width, height, color] = block;
    const house = new TransformNode('Особняк старого городского квартала', scene);
    house.parent = root;
    house.position.set(x, 0, z);
    house.rotation.y = z < 236 ? Math.PI : 0;
    const facade = facades[color];
    box('Главный объём исторического фасада', [width, height, 10], [0, height / 2, 0], facade, house);
    box('Каменный первый этаж особняка', [width + 0.12, 3.45, 10.1], [0, 1.72, 0], stone, house);
    for (const y of [0.3, 3.45, height - 0.45, height]) box('Глубокий горизонтальный карниз', [width + 0.60, 0.21, 10.6], [0, y, 0], stone, house);
    const floors = Math.floor((height - 3.5) / 3.1);
    const columns = Math.floor(width / 3.8);
    for (let column = 0; column < columns; column++) {
      const windowX = (column - (columns - 1) / 2) * 3.8;
      archedWindow(windowX, 1.65, house, glass);
      for (let floor = 0; floor < floors; floor++) {
        const y = 5.1 + floor * 3.1;
        const lit = (floor * 7 + column * 3 + index) % 11 === 0;
        if (index % 2 === 0 && floor === floors - 1) archedWindow(windowX, y, house, lit ? windows : glass);
        else {
          box('Каменное обрамление высокого окна', [1.88, 2.18, 0.20], [windowX, y, -5.05], stone, house);
          box('Утопленное высокое окно', [1.52, 1.86, 0.03], [windowX, y, -5.17], lit ? windows : glass, house);
          box('Переплёт высокого окна', [0.055, 1.86, 0.07], [windowX, y, -5.20], bronze, house);
          box('Широкий фигурный подоконник', [2.10, 0.15, 0.36], [windowX, y - 1.10, -5.17], stone, house);
        }
        const glow = MeshBuilder.CreatePlane('Тёплое пятно над фасадным светильником', { width: 2.6, height: 2.65 }, scene);
        glow.position.set(windowX, y - 0.15, -5.066);
        finish(glow, uplight, house);
        box('Малый фасадный светильник', [0.25, 0.10, 0.18], [windowX, y - 1.35, -5.15], bronze, house);
        box('Открытая линза фасадного светильника', [0.19, 0.02, 0.13], [windowX, y - 1.29, -5.18], lamp, house);
      }
    }
    const entranceX = columns % 2 === 0 ? 1.9 : 0;
    box('Каменный портал главного входа', [2.7, 3.05, 0.27], [entranceX, 1.53, -5.14], stone, house);
    box('Утопленные двустворчатые двери', [2.23, 2.64, 0.06], [entranceX, 1.42, -5.30], glass, house);
    box('Переплёт входных дверей', [0.07, 2.66, 0.065], [entranceX, 1.42, -5.35], bronze, house);
    for (const offset of [-0.16, 0.16]) box('Вертикальная ручка двери особняка', [0.035, 0.54, 0.10], [entranceX + offset, 1.21, -5.43], bronze, house);
    box('Широкая входная ступень', [3.2, 0.16, 0.95], [entranceX, 0.08, -5.58], stone, house);
    box('Козырёк входного портала', [3.15, 0.18, 1.05], [entranceX, 3.12, -5.52], roof, house);
    for (const offset of [-1.6, 1.6]) {
      box('Корпус настенного фонаря у входа', [0.30, 0.55, 0.21], [entranceX + offset, 2.10, -5.25], bronze, house);
      box('Янтарное стекло входного фонаря', [0.20, 0.37, 0.035], [entranceX + offset, 2.10, -5.37], lamp, house);
    }
    for (const side of [-1, 1]) {
      box('Угловая пилястра особняка', [0.60, height - 0.6, 0.35], [side * (width / 2 - 0.48), height / 2, -5.13], stone, house);
    }
    for (const side of [-1, 1]) {
      const roofSlope = box('Скат кровли городского особняка', [width + 0.8, 0.18, 5.65], [0, height + 1.05, side * 2.5], roof, house);
      roofSlope.rotation.x = -side * 0.34;
    }
    if (index === 5) {
      const tower = MeshBuilder.CreateCylinder('Гранёная угловая башня центра', { diameter: 5.3, height: 7.8, tessellation: 8 }, scene);
      tower.position.set(-width / 2 + 2.5, height - 0.9, -0.8);
      finish(tower, facade, house);
      const spire = MeshBuilder.CreateCylinder('Высокая крыша угловой башни', { diameterBottom: 6.1, diameterTop: 0.05, height: 5.2, tessellation: 8 }, scene);
      spire.position.set(-width / 2 + 2.5, height + 5.6, -0.8);
      finish(spire, roof, house);
    }
  }
  box('Настил пешеходной галереи над улицей', [3.35, 0.27, 22.4], [-100, 5.25, 236.25], bronze);
  for (const x of [-101.72, -98.28]) {
    const arch: Vector3[] = [];
    for (let segment = 0; segment <= 20; segment++) {
      const part = segment / 20;
      arch.push(new Vector3(x, 7.15 + Math.sin(part * Math.PI) * 1.9, 225.05 + part * 22.4));
    }
    tube('Арка стеклянной пешеходной галереи', arch, 0.10, bronze);
    box('Стеклянный парапет пешеходной галереи', [0.035, 1.15, 22.2], [x, 5.98, 236.25], galleryGlass);
    box('Тёплая полоса поручня городской галереи', [0.035, 0.035, 22.2], [x, 6.57, 236.25], lamp);
    for (const z of [225.1, 229.55, 234, 238.5, 242.95, 247.4]) tube('Подвес настила городской галереи', [new Vector3(x, 5.45, z), new Vector3(x, 7.15 + Math.sin((z - 225.05) / 22.4 * Math.PI) * 1.9, z)], 0.032, bronze);
  }
  const galleryRows: Vector3[][] = [];
  for (let segment = 0; segment <= 20; segment++) {
    const part = segment / 20;
    const y = 7.15 + Math.sin(part * Math.PI) * 1.9;
    galleryRows.push([new Vector3(-101.72, y, 225.05 + part * 22.4), new Vector3(-100, y + 0.16, 225.05 + part * 22.4), new Vector3(-98.28, y, 225.05 + part * 22.4)]);
  }
  finish(MeshBuilder.CreateRibbon('Прозрачная крыша ночной галереи', { pathArray: galleryRows, sideOrientation: Mesh.DOUBLESIDE }, scene), galleryGlass);
  for (const meshes of batches.values()) {
    const merged = Mesh.MergeMeshes(meshes, true, true);
    if (!merged) continue;
    merged.parent = root;
    merged.isPickable = false;
    merged.receiveShadows = true;
  }
  return root;
}
