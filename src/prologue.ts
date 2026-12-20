import { mugHandle } from './mug-handle';
import { addSteeringWheel } from './taxi-steering';
import { Color3, DynamicTexture, HemisphericLight, Mesh, MeshBuilder, PointLight, PBRMaterial, Scene, SceneLoader, ShadowGenerator, SpotLight, StandardMaterial, Texture, TransformNode, UniversalCamera, Vector3, VertexData } from '@babylonjs/core';
import { createTaxiCity } from './taxi-city';
import { bedsideShade } from './morning-actions';
import { TIMES } from './content';
import { clock as formatClock } from './game';
import type { WorldSnapshot } from './world-contract';

export const taxiPassengerSeat = { x: 0.32, y: 1.42, z: -0.55 } as const;

export function createPrologue(scene: Scene) {
  const home = new TransformNode('apartment', scene);
  const taxi = new TransformNode('taxi', scene);
  let serial = 0;

  function material(name: string, color: string, shine = false) {
    const surface = new PBRMaterial(name, scene);
    surface.albedoColor = Color3.FromHexString(color).toLinearSpace();
    surface.metallic = shine ? 0.85 : 0;
    surface.roughness = shine ? 0.24 : 0.78;
    return surface;
  }


  function texturedMaterial(name: string, color: string, textureName: string, repeat = 1, repeatV = repeat) {
    const surface = material(name, color);
    surface.albedoTexture = new Texture(`/textures/${textureName}-albedo.jpg`, scene);
    surface.bumpTexture = new Texture(`/textures/${textureName}-normal.jpg`, scene);
    surface.metallicTexture = new Texture(`/textures/${textureName}-roughness.jpg`, scene);
    surface.useRoughnessFromMetallicTextureAlpha = false;
    surface.useRoughnessFromMetallicTextureGreen = true;
    surface.useMetallnessFromMetallicTextureBlue = false;
    surface.bumpTexture.level = textureName === 'wall' ? 0.12 : 0.35;
    for (const texture of [surface.albedoTexture, surface.bumpTexture, surface.metallicTexture] as Texture[]) {
      texture.uScale = repeat;
      texture.vScale = repeatV;
      texture.anisotropicFilteringLevel = 8;
    }
    return surface;
  }

  const cream = texturedMaterial('Apartment warm plaster', '#f4f4ef', 'wall', 2);
  const ceiling = texturedMaterial('Apartment ceiling', '#f8f8f6', 'wall', 2);
  const oak = texturedMaterial('Oiled oak', '#ffffff', 'wood', 3);
  const paleOak = texturedMaterial('Bedroom furniture', '#ffffff', 'wood');
  const darkWood = texturedMaterial('Dark furniture edge', '#b9b6ae', 'wood');
  const fabric = texturedMaterial('Soft woven blue duvet', '#d2d6d6', 'fabric', 2);
  const linen = texturedMaterial('Fresh cotton', '#cce2e9', 'linen', 2);
  linen.roughness = 0.95;
  linen.sheen.isEnabled = true;
  linen.sheen.intensity = 0.22;
  const blue = texturedMaterial('Deep blue weave', '#8e9fa5', 'fabric', 2);
  const black = material('Black rubber', '#151b20');
  const silver = material('Brushed metal', '#798485', true);
  const gold = material('Brass accents', '#a1874f', true);
  const green = material('Houseplant leaves', '#345847');
  const clay = material('Terracotta pot', '#9f634b');
  const passport = material('Burgundy passport cover', '#60272b');
  const glass = material('Night window glass', '#8298a3', true);
  glass.alpha = 0.12;
  glass.metallic = 0;
  glass.roughness = 0.08;
  glass.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
  const lightSurface = material('Warm light shade', '#e8c994');
  lightSurface.emissiveColor = new Color3(0.28, 0.18, 0.07);
  const ink = material('Book spine', '#42596b');
  const stone = texturedMaterial('Concrete edges and foundations', '#b4b6b1', 'wall', 1.5);
  const darkGlass = material('Opaque exterior window glass', '#26323a', true);
  darkGlass.metallic = 0.18;
  darkGlass.roughness = 0.22;
  const roadPaint = material('Worn ivory road paint', '#d4d3c9');
  const carPaint = material('Taxi ivory interior', '#757872');
  const seatLeather = texturedMaterial('Taxi graphite seat', '#4e5b61', 'fabric', 2);
  seatLeather.albedoColor = Color3.FromHexString('#7a827e').toLinearSpace();
  seatLeather.metallicTexture = null;
  seatLeather.roughness = 0.92;
  seatLeather.sheen.isEnabled = true;
  seatLeather.sheen.intensity = 0.18;
  const tailLight = material('Road lamp glow', '#e5b773');
  tailLight.emissiveColor = new Color3(0.65, 0.34, 0.1);

  function box(name: string, size: number[], position: number[], surface: PBRMaterial, parent: TransformNode, collision = false) {
    const mesh = MeshBuilder.CreateBox(name, { width: size[0], height: size[1], depth: size[2] }, scene);
    mesh.position.set(position[0], position[1], position[2]);
    mesh.material = surface;
    mesh.parent = parent;
    mesh.checkCollisions = collision;
    return mesh;
  }

  function roundedBox(name: string, size: number[], position: number[], surface: PBRMaterial, parent: TransformNode, radius = 0.035) {
    const half = size.map(value => value / 2);
    radius = Math.min(radius, ...half);
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    for (let axis = 0; axis < 3; axis++) {
      const uAxis = (axis + 1) % 3;
      const vAxis = (axis + 2) % 3;
      const uSteps = [-half[uAxis], -half[uAxis] + radius * 0.3, -half[uAxis] + radius, 0, half[uAxis] - radius, half[uAxis] - radius * 0.3, half[uAxis]];
      const vSteps = [-half[vAxis], -half[vAxis] + radius * 0.3, -half[vAxis] + radius, 0, half[vAxis] - radius, half[vAxis] - radius * 0.3, half[vAxis]];
      for (const direction of [-1, 1]) {
        const first = positions.length / 3;
        for (let row = 0; row < vSteps.length; row++) {
          for (let column = 0; column < uSteps.length; column++) {
            const corner = [0, 0, 0];
            corner[axis] = half[axis] * direction;
            corner[uAxis] = uSteps[column];
            corner[vAxis] = vSteps[row];
            const inner = corner.map((value, dimension) => Math.max(-half[dimension] + radius, Math.min(half[dimension] - radius, value)));
            const normal = Vector3.FromArray(corner).subtract(Vector3.FromArray(inner)).normalize();
            const vertex = Vector3.FromArray(inner).add(normal.scale(radius));
            positions.push(vertex.x, vertex.y, vertex.z);
            normals.push(normal.x, normal.y, normal.z);
            uvs.push(column / 6, row / 6);
            if (row < 6 && column < 6) {
              const start = first + row * 7 + column;
              if (direction < 0) indices.push(start, start + 1, start + 7, start + 1, start + 8, start + 7);
              else indices.push(start, start + 7, start + 1, start + 1, start + 7, start + 8);
            }
          }
        }
      }
    }
    const mesh = new Mesh(name, scene);
    const data = new VertexData();
    data.positions = positions;
    data.normals = normals;
    data.uvs = uvs;
    data.indices = indices;
    data.applyToMesh(mesh);
    mesh.position.set(position[0], position[1], position[2]);
    mesh.material = surface;
    mesh.parent = parent;
    return mesh;
  }

  function round(name: string, size: number[], position: number[], surface: PBRMaterial, parent: TransformNode) {
    const mesh = MeshBuilder.CreateSphere(name, { segments: 12, diameter: 1 }, scene);
    mesh.scaling.set(size[0], size[1], size[2]);
    mesh.position.set(position[0], position[1], position[2]);
    mesh.material = surface;
    mesh.parent = parent;
    return mesh;
  }

  function cylinder(name: string, height: number, diameter: number, position: number[], surface: PBRMaterial, parent: TransformNode) {
    const mesh = MeshBuilder.CreateCylinder(name, { height, diameter, tessellation: 20 }, scene);
    mesh.position.set(position[0], position[1], position[2]);
    mesh.material = surface;
    mesh.parent = parent;
    return mesh;
  }

  function tag(mesh: Mesh, id: string, label: string) {
    mesh.metadata = { interaction: id, label };
    return mesh;
  }

  function sign(name: string, lines: string[], width: number, height: number, position: number[], parent: TransformNode, background = '#172c35', foreground = '#e5c695', rotation = 0) {
    const texture = new DynamicTexture(`prologue-sign-${serial++}`, { width: 768, height: 384 }, scene, false);
    const context = texture.getContext() as CanvasRenderingContext2D;
    context.fillStyle = background;
    context.fillRect(0, 0, 768, 384);
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    lines.forEach((line, index) => {
      context.fillStyle = foreground;
      context.font = `${lines.length === 1 ? 84 : index === 0 ? 58 : 38}px sans-serif`;
      context.fillText(line, 384, (index + 0.5) * 384 / lines.length);
    });
    texture.update();
    const surface = new StandardMaterial(`${name} face`, scene);
    surface.diffuseTexture = texture;
    if (name === 'Digital bedside clock' || name === 'Taxi navigation' || name === 'Radio display') {
      surface.emissiveTexture = texture;
      surface.emissiveColor = Color3.Black();
      surface.diffuseColor = Color3.Black();
      surface.disableLighting = true;
    }
    surface.specularColor = Color3.Black();
    surface.backFaceCulling = false;
    const mesh = MeshBuilder.CreatePlane(name, { width, height }, scene);
    mesh.position.set(position[0], position[1], position[2]);
    mesh.rotation.y = rotation;
    mesh.material = surface;
    mesh.parent = parent;
    return mesh;
  }

  box('Wood floor', [7, 0.12, 7], [0, -0.06, 0], oak, home, true);
  for (let row = 0; row < 18; row++) {
    box('Floorboard joint', [7, 0.003, 0.008], [0, 0.003, -3.3 + row * 0.38], darkWood, home);
    for (let column = 0; column < 3; column++) box('Floorboard end', [0.007, 0.003, 0.38], [-2.6 + column * 2.25 + (row % 2) * 0.9, 0.004, -3.3 + row * 0.38], darkWood, home);
  }
  box('Ceiling', [7, 0.1, 7], [0, 2.95, 0], ceiling, home);
  box('Back wall', [7, 3, 0.12], [0, 1.5, -3.5], cream, home, true);
  for (const [near, far] of [[-3.5, -2.3], [-1.4, 1.1], [2, 3.5]]) box('East wall between doors', [0.12, 3, far - near], [3.55, 1.5, (near + far) / 2], cream, home, true);
  for (const z of [-1.85, 1.55]) box('East doorway lintel', [0.12, 0.8, 0.9], [3.55, 2.6, z], cream, home, true);
  box('Left wall lower', [0.12, 0.8, 7], [-3.5, 0.4, 0], cream, home, true);
  box('Left wall upper', [0.12, 0.58, 7], [-3.5, 2.72, 0], cream, home, true);
  box('Left wall rear', [0.12, 1.62, 2.35], [-3.5, 1.61, -2.325], cream, home, true);
  box('Left wall front', [0.12, 1.62, 1.85], [-3.5, 1.61, 2.575], cream, home, true);
  box('Entry wall left', [4.33, 3, 0.12], [-1.335, 1.5, 3.5], cream, home, true);
  box('Entry wall right', [1.43, 3, 0.12], [2.785, 1.5, 3.5], cream, home, true);
  box('Entry lintel', [1.28, 0.72, 0.12], [1.45, 2.64, 3.5], cream, home, true);
  for (const z of [-3.4, 3.4]) box('Baseboard', [6.8, 0.09, 0.04], [0, 0.045, z], paleOak, home);
  box('Window glass', [0.025, 1.64, 2.8], [-3.5, 1.62, 0.25], glass, home, true);
  box('Window sill', [0.34, 0.07, 2.98], [-3.35, 0.81, 0.25], linen, home);
  for (const z of [-1.16, 0.25, 1.66]) box('Window mullion', [0.13, 1.7, 0.055], [-3.43, 1.65, z], linen, home);
  for (const y of [0.85, 2.45]) box('Window horizontal frame', [0.13, 0.065, 2.9], [-3.43, y, 0.25], linen, home);
  for (const z of [-1.12, 0.29, 1.62]) box('Window rubber seal', [0.018, 1.54, 0.009], [-3.354, 1.65, z], black, home);
  for (const z of [-0.96, 0.42]) {
    roundedBox('Window handle mounting plate', [0.026, 0.08, 0.035], [-3.33, 1.5, z], silver, home, 0.008);
    roundedBox('Window opening lever', [0.045, 0.11, 0.018], [-3.302, 1.46, z], silver, home, 0.008);
  }
  const radiatorPaint = material('Warm enamel radiator', '#c3c2b5');
  radiatorPaint.metallic = 0.18;
  radiatorPaint.roughness = 0.36;
  for (let fin = 0; fin < 14; fin++) {
    const z = -0.7 + fin * 0.13;
    for (const x of [-3.33, -3.24]) cylinder('Radiator cast column', 0.46, 0.035, [x, 0.44, z], radiatorPaint, home);
    for (const y of [0.22, 0.65]) roundedBox('Radiator return', [0.14, 0.048, 0.06], [-3.285, y, z], radiatorPaint, home, 0.02);
  }
  for (const y of [0.24, 0.64]) {
    const pipe = cylinder('Heating manifold', 1.9, 0.04, [-3.285, y, 0.14], radiatorPaint, home);
    pipe.rotation.x = Math.PI / 2;
  }
  const valve = cylinder('Radiator valve', 0.08, 0.07, [-3.285, 0.64, 1.13], silver, home);
  valve.rotation.x = Math.PI / 2;
  const curtainMaterial = texturedMaterial('Woven bedroom curtains', '#91a3a3', 'linen', 3);
  for (const z of [-1.32, 1.66]) {
    const paths: Vector3[][] = [];
    for (let row = 0; row < 13; row++) {
      const path: Vector3[] = [];
      for (let fold = 0; fold < 21; fold++) path.push(new Vector3(-3.14 + [0, 0.04, 0.085, 0.04][fold % 4], 0.32 + row * 0.18, z + fold * 0.024));
      paths.push(path);
    }
    const curtain = MeshBuilder.CreateRibbon('Pleated textile curtain', { pathArray: paths, sideOrientation: Mesh.DOUBLESIDE }, scene);
    curtain.material = curtainMaterial;
    curtain.parent = home;
  }
  box('Curtain rail', [0.06, 0.06, 3.4], [-3.14, 2.58, 0.35], gold, home);
  for (const curtainStart of [-1.32, 1.66]) for (let hook = 0; hook < 6; hook++) {
    const ring = MeshBuilder.CreateTorus('Curtain hanging ring', { diameter: 0.055, thickness: 0.005, tessellation: 12 }, scene);
    ring.position.set(-3.14, 2.58, curtainStart + hook * 0.09);
    ring.rotation.x = Math.PI / 2;
    ring.material = gold;
    ring.parent = home;
  }
  const wetLightTexture = new DynamicTexture('Мягкое пятно фонаря на влажном покрытии', { width: 128, height: 128 }, scene, false);
  const wetLightContext = wetLightTexture.getContext() as CanvasRenderingContext2D;
  const wetLightGradient = wetLightContext.createRadialGradient(64, 64, 3, 64, 64, 64);
  wetLightGradient.addColorStop(0, 'rgba(255,255,255,0.48)');
  wetLightGradient.addColorStop(0.5, 'rgba(255,255,255,0.17)');
  wetLightGradient.addColorStop(1, 'rgba(255,255,255,0)');
  wetLightContext.fillStyle = wetLightGradient;
  wetLightContext.fillRect(0, 0, 128, 128);
  for (let y = 9; y < 128; y += 13) wetLightContext.clearRect(0, y, 128, 1);
  wetLightTexture.hasAlpha = true;
  wetLightTexture.update();
  const apartmentExterior = new TransformNode('Двор за окном квартиры', scene);
  apartmentExterior.parent = home;
  const courtyardGround = -6.1;
  const courtyardGrass = texturedMaterial('Courtyard grass and soil', '#b1b8a6', 'ground', 22, 16);
  const courtyardRoad = texturedMaterial('Courtyard asphalt', '#bdc4c3', 'asphalt', 65, 2);
  courtyardRoad.roughness = 0.43;
  const courtyardPaving = texturedMaterial('Courtyard paving', '#d1d1c8', 'paving', 32, 1);
  const crossingPaving = texturedMaterial('Courtyard connecting footpaths', '#d1d1c8', 'paving', 1, 12);
  const nearFacade = texturedMaterial('Neighbouring ivory plaster', '#c7c8bf', 'wall', 6, 5);
  const brickFacade = texturedMaterial('Neighbouring brick facade', '#c5b5a4', 'brick', 8, 5);
  const paleFacade = texturedMaterial('Courtyard pale green plaster', '#aeb8af', 'wall', 8, 5);
  const farFacade = material('Distant city stone', '#9aa9b2');
  box('Courtyard ground', [700, 0.2, 650], [-353.75, courtyardGround - 0.1, 0], courtyardGrass, apartmentExterior);
  box('Exterior wall before entrance', [0.25, 6.2, 9.5], [-3.61, -3.1, -1.25], nearFacade, apartmentExterior);
  box('Exterior wall after entrance', [0.25, 6.2, 1.05], [-3.61, -3.1, 5.475], nearFacade, apartmentExterior);
  box('Exterior wall above entrance', [0.25, 3.8, 1.45], [-3.61, -1.9, 4.225], nearFacade, apartmentExterior);
  box('Walkway beside our building', [2.3, 0.08, 62], [-4.95, courtyardGround + 0.04, 0], courtyardPaving, apartmentExterior);
  const amber = material('Окна с тёплым светом', '#f8cf90');
  amber.emissiveColor.set(0.46, 0.25, 0.10);
  const cool = material('Окна с холодным светом', '#97bfce');
  cool.emissiveColor.set(0.14, 0.24, 0.31);
  const dim = material('Прикрытые шторы', '#977154');
  dim.emissiveColor.set(0.12, 0.076, 0.038);
  function apartmentWindow(seed: number) {
    const n = Math.abs(Math.sin(seed * 38.217) * 48271) % 1;
    return n < 0.045 ? cool : n < 0.11 ? amber : n < 0.24 ? dim : darkGlass;
  }
  box('Courtyard access road', [6, 0.07, 270], [-22, courtyardGround + 0.035, 0], courtyardRoad, apartmentExterior);
  const crossStreet = texturedMaterial('Асфальт боковых улиц', '#bdc4c3', 'asphalt', 2, 13);
  for (const z of [-94, 94]) box('Выезд из соседнего квартала', [48, 0.07, 8], [-49, courtyardGround + 0.035, z], crossStreet, apartmentExterior);
  for (const [edge, near, far] of [[-18.9, -135, 135], [-25.1, -135, -98], [-25.1, -90, 90], [-25.1, 98, 135]]) {
    box('Courtyard road curb', [0.15, 0.19, far - near], [edge, courtyardGround + 0.095, (near + far) / 2], stone, apartmentExterior);
  }
  for (let z = -131; z <= 131; z += 9) {
    if (Math.abs(Math.abs(z) - 94) > 7) box('Потёртая осевая линия', [0.075, 0.004, 2.5], [-22, courtyardGround + 0.073, z], stone, apartmentExterior);
  }
  // Continue the home façade around the playable stairwell and the open bedroom window.
  box('Крыло жилого дома', [9, 15, 20], [0.95, courtyardGround + 7.5, -16], nearFacade, apartmentExterior);
  // Keep the playable stair flights (z = 3.5–9.7) clear of the exterior shell.
  box('Крыло за лестницей', [9, 15, 16], [0.95, courtyardGround + 7.5, 18], nearFacade, apartmentExterior);
  box('Фасад сбоку от лестницы', [0.2, 15, 4], [-3.45, courtyardGround + 7.5, 8], nearFacade, apartmentExterior);
  box('Верхние этажи дома', [9, 5.75, 12], [0.95, 6.025, 0], nearFacade, apartmentExterior);
  box('Карниз над двором', [9.4, 0.24, 52.4], [0.95, 9, 0], stone, apartmentExterior);
  for (let z = -24; z <= 24; z += 3) for (let floor = 0; floor < 5; floor++) {
    if (Math.abs(z) <= 6 && floor < 3) continue;
    const y = courtyardGround + 1.65 + floor * 3;
    box('Окно соседей', [0.05, 1.4, 1.4], [-3.59, y, z], apartmentWindow(z * 57 + floor), apartmentExterior);
    box('Отлив', [0.22, 0.06, 1.53], [-3.65, y - 0.73, z], stone, apartmentExterior);
  }
  for (const footpath of [-12, 2, 20]) box('Path across the courtyard', [12.8, 0.1, 1.8], [-12.45, courtyardGround + 0.05, footpath], crossingPaving, apartmentExterior);
  for (const z of [-2.8, 2.8]) box('Ground floor window below us', [0.04, 1.15, 0.9], [-3.76, courtyardGround + 1.8, z], darkGlass, apartmentExterior);

  // Only occupied windows emit light. Keep the apartment and street furniture
  // on their original materials while the residential blocks catch dim moonlight.
  const facadeStone = stone.clone('Бетон соседних домов');
  const facadeFrames = radiatorPaint.clone('Рамы соседних домов');
  for (const wall of [nearFacade, brickFacade, paleFacade, farFacade, facadeStone, facadeFrames]) {
    wall.directIntensity = 0.34;
    wall.albedoColor.multiplyInPlace(new Color3(0.80, 0.89, 1));
  }
  const neighbouringBuildings = [
    { x: -12, z: 15, width: 14, depth: 9, floors: 5, facade: nearFacade, angle: Math.PI - 0.06 },
    { x: -13, z: -18, width: 17, depth: 10, floors: 4, facade: brickFacade, angle: Math.PI + 0.03 },
    { x: -32, z: -14, width: 21, depth: 10, floors: 5, facade: paleFacade, angle: 0 },
    { x: -38, z: 23, width: 25, depth: 11, floors: 6, facade: nearFacade, angle: -0.04 },
    { x: -65, z: -17, width: 24, depth: 12, floors: 7, facade: nearFacade, angle: 0.08 },
    { x: -78, z: 29, width: 22, depth: 13, floors: 9, facade: paleFacade, angle: -0.12 },
    { x: -34, z: -61, width: 30, depth: 12, floors: 6, facade: nearFacade, angle: -0.12 },
    { x: -38, z: 67, width: 36, depth: 11, floors: 5, facade: brickFacade, angle: 0.22 },
    { x: -83, z: -76, width: 39, depth: 14, floors: 11, facade: paleFacade, angle: 0.10 },
    { x: -118, z: 97, width: 38, depth: 14, floors: 8, facade: nearFacade, angle: -0.22 }
  ];
  for (const side of [-1, 1]) {
    for (const [distance, floors] of [[42, 4], [72, 6], [106, 8]]) {
      neighbouringBuildings.push({ x: -10, z: distance * side, width: 24, depth: 9, floors, facade: distance === 72 ? brickFacade : paleFacade, angle: Math.PI });
    }
    neighbouringBuildings.push({ x: -36, z: 115 * side, width: 26, depth: 11, floors: side > 0 ? 8 : 5, facade: nearFacade, angle: 0 });
    neighbouringBuildings.push({ x: -23, z: 145 * side, width: 52, depth: 12, floors: side > 0 ? 11 : 7, facade: brickFacade, angle: side * Math.PI / 2 });
  }
  for (const [buildingIndex, building] of neighbouringBuildings.entries()) {
    const house = new TransformNode(`Courtyard residential block ${buildingIndex + 1}`, scene);
    house.parent = apartmentExterior;
    house.position.set(building.x, courtyardGround, building.z);
    house.rotation.y = building.angle;
    const height = building.floors * 2.9;
    const front = building.depth / 2;
    const windowCount = Math.floor(building.width / 2.9);
    box('Residential building', [building.depth, height, building.width], [0, height / 2, 0], building.facade, house);
    box('Concrete foundation', [building.depth + 0.12, 0.65, building.width + 0.12], [0, 0.325, 0], facadeStone, house);
    box('Projecting roof cornice', [building.depth + 0.4, 0.2, building.width + 0.4], [0, height, 0], facadeStone, house);
    box('Flat roof surface', [building.depth + 0.1, 0.13, building.width + 0.1], [0, height + 0.13, 0], black, house);
    for (let floor = 0; floor < building.floors; floor++) {
      const level = floor * 2.9 + 1.75;
      box('Facade floor course', [0.12, 0.1, building.width], [front + 0.02, floor * 2.9 + 0.55, 0], facadeStone, house);
      for (const side of [-1, 1]) for (const offset of [-2, 1.5]) {
        const z = side * (building.width / 2 + 0.04);
        box('Окно на торце дома', [1.25, 1.42, 0.05], [offset, level, z], apartmentWindow(buildingIndex * 71 + floor * 11 + offset + side), house);
        box('Переплёт торцевого окна', [0.04, 1.42, 0.08], [offset, level, z], facadeStone, house);
        box('Отлив торцевого окна', [1.37, 0.06, 0.22], [offset, level - 0.73, z], facadeStone, house);
      }
      for (let window = 0; window < windowCount; window++) {
        const along = (window - (windowCount - 1) / 2) * 2.9;
        const pane = apartmentWindow(buildingIndex * 601 + floor * 37 + window);
        box('Recessed window surround', [0.06, 1.57, 1.42], [front + 0.05, level, along], facadeStone, house);
        box('Window panes', [0.06, 1.40, 1.25], [front + 0.10, level, along], pane, house);
        box('Window vertical mullion', [0.08, 1.43, 0.045], [front + 0.14, level, along + 0.16], facadeFrames, house);
        box('Window sill', [0.26, 0.07, 1.5], [front + 0.12, level - 0.79, along], facadeStone, house);
        if (buildingIndex < 4 && floor > 0 && window % 3 === 1) {
          box('Balcony slab', [1.03, 0.16, 2.1], [front + 0.44, level - 0.95, along], facadeStone, house);
          box('Balcony fascia', [0.07, 0.76, 2.0], [front + 0.93, level - 0.49, along], building.facade, house);
          box('Balcony handrail', [0.06, 0.04, 2.06], [front + 0.94, level - 0.07, along], silver, house);
          for (const end of [-0.99, 0.99]) box('Balcony side wall', [0.95, 0.72, 0.06], [front + 0.45, level - 0.50, along + end], building.facade, house);
          if ((floor + window) % 3 === 0) box('Balcony planter', [0.25, 0.22, 0.75], [front + 0.77, level - 0.08, along - 0.35], clay, house);
        }
      }
    }
    for (const entrance of [-building.width / 3, building.width / 3]) {
      box('Apartment entrance frame', [0.12, 2.2, 1.35], [front + 0.12, 1.1, entrance], facadeStone, house);
      box('Apartment entrance glazed door', [0.08, 2.03, 1.12], [front + 0.20, 1.04, entrance], darkGlass, house);
      box('Entrance canopy', [1.5, 0.14, 2.1], [front + 0.65, 2.4, entrance], facadeStone, house);
      box('Entrance concrete step', [1.05, 0.17, 1.8], [front + 0.49, 0.085, entrance], facadeStone, house);
    }
    for (const downpipe of [-building.width / 2 + 0.2, building.width / 2 - 0.2]) cylinder('Courtyard rain downpipe', height, 0.09, [front + 0.15, height / 2, downpipe], silver, house);
    for (const roofVent of [-2.1, 2.3]) box('Roof ventilation stack', [0.7, 1.1, 0.6], [roofVent, height + 0.55, 0.5], facadeStone, house);
  }
  const distantBuildings = [
    [-112, -60, 23, 27], [-132, -34, 19, 39], [-108, -3, 19, 49], [-145, 23, 28, 32],
    [-115, 54, 24, 29], [-176, -78, 29, 42], [-182, -15, 32, 34], [-167, 68, 24, 40],
    [-235, -137, 38, 56], [-267, -72, 28, 41], [-242, 7, 45, 34], [-290, 89, 30, 62],
    [-216, 157, 46, 48], [-338, -179, 38, 39], [-359, 151, 40, 68]
  ];
  for (const [x, z, width, height] of distantBuildings) {
    box('Distant residential silhouette', [15, height, width], [x, courtyardGround + height / 2, z], farFacade, apartmentExterior);
    box('Distant recessed rooftop', [11, 2.3, width * 0.58], [x - 1, courtyardGround + height + 1.1, z], farFacade, apartmentExterior);
    for (let floor = 0; floor < Math.floor(height / 3); floor++) {
      for (let window = 0; window < Math.floor(width / 3); window++) box('Distant repeated windows', [0.025, 1.4, 1.25], [x + 7.53, courtyardGround + floor * 3 + 1.7, z - width / 2 + 1.5 + window * 3], apartmentWindow(height * 71 + floor * 31 + window), apartmentExterior);
    }
  }
  const courtyardTreeTexture = new Texture('/textures/tree-billboard.png', scene);
  courtyardTreeTexture.hasAlpha = true;
  const courtyardLeafColor = courtyardTreeTexture.clone();
  courtyardLeafColor.level = 0.47;
  const courtyardLeaves = new StandardMaterial('Courtyard detailed foliage', scene);
  courtyardLeaves.emissiveTexture = courtyardLeafColor;
  courtyardLeaves.opacityTexture = courtyardTreeTexture;
  courtyardLeaves.emissiveColor = Color3.Black();
  courtyardLeaves.diffuseColor = Color3.Black();
  courtyardLeaves.disableLighting = true;
  courtyardLeaves.transparencyMode = 1;
  courtyardLeaves.alphaCutOff = 0.5;
  courtyardLeaves.backFaceCulling = false;
  for (const [x, z, height] of [[-11, -7, 7.8], [-15, 8, 9.2], [-15, -25, 8.5], [-17, 26, 8.8], [-44, -6, 9], [-51, 8, 11], [-56, 24, 10], [-62, -36, 11], [-17, 37, 9], [-26, 49, 7], [-17, 76, 11], [-27, 106, 10], [-17, -48, 8], [-26, -40, 9], [-17, -81, 10], [-27, -109, 8]]) {
    for (const angle of [0, Math.PI / 2]) {
      const tree = MeshBuilder.CreatePlane('Courtyard tree', { width: height, height }, scene);
      tree.position.set(x, courtyardGround + height / 2, z);
      tree.rotation.y = angle;
      tree.material = courtyardLeaves;
      tree.parent = apartmentExterior;
    }
  }
  const bicyclePaint = material('Bicycle frame paint', '#687881', true);
  const courtyardCarPaint = material('Courtyard parked car paint', '#39474f');
  const courtyardCarGlass = material('Courtyard parked car glass', '#18232b');
  for (const surface of [courtyardCarPaint, courtyardCarGlass]) {
    surface.roughness = 1;
    surface.metallicF0Factor = 0;
    surface.specularIntensity = 0;
  }
  for (const [x, z] of [[-23.7, -9], [-23.7, -16], [-23.7, 12], [-23.7, 20]]) {
    roundedBox('Courtyard parked saloon body', [1.75, 0.53, 4.25], [x, courtyardGround + 0.54, z], courtyardCarPaint, apartmentExterior, 0.16);
    roundedBox('Courtyard car windows', [1.5, 0.61, 2.15], [x, courtyardGround + 1.08, z], courtyardCarGlass, apartmentExterior, 0.18);
    roundedBox('Courtyard car roof', [1.43, 0.06, 1.95], [x, courtyardGround + 1.38, z], courtyardCarPaint, apartmentExterior, 0.025);
    for (const wheelX of [-0.84, 0.84]) for (const wheelZ of [-1.3, 1.3]) {
      const tyre = cylinder('Courtyard car tyre', 0.17, 0.58, [x + wheelX, courtyardGround + 0.30, z + wheelZ], black, apartmentExterior);
      tyre.rotation.z = Math.PI / 2;
    }
    for (const lampX of [-0.64, 0.64]) box('Courtyard car lamp', [0.27, 0.13, 0.04], [x + lampX, courtyardGround + 0.63, z - 2.13], roadPaint, apartmentExterior);
  }
  for (const z of [-123, -101, -81, -59, -39, -20, 0, 22, 43, 66, 86, 105, 126]) {
    cylinder('Courtyard lantern post', 4.3, 0.09, [-17.5, courtyardGround + 2.15, z], silver, apartmentExterior);
    roundedBox('Courtyard lantern', [0.32, 0.11, 0.55], [-17.5, courtyardGround + 4.3, z], tailLight, apartmentExterior, 0.03);
    if (z === 0) {
      const courtyardLight = new PointLight('Фонарь у ожидающего такси', new Vector3(-17.5, courtyardGround + 4.2, 0), scene);
      courtyardLight.parent = apartmentExterior;
      courtyardLight.diffuse = new Color3(1, 0.78, 0.48);
      courtyardLight.intensity = 12;
      courtyardLight.range = 20;
      courtyardLight.renderPriority = 1;
    }
    if (Math.abs(z) > 22) continue;
    for (const end of [-0.65, 0.65]) box('Courtyard bench support', [0.4, 0.4, 0.06], [-14.8, courtyardGround + 0.22, z + end], black, apartmentExterior);
    for (let slat = 0; slat < 3; slat++) box('Courtyard bench slat', [0.11, 0.05, 1.65], [-14.93 + slat * 0.13, courtyardGround + 0.46, z], paleOak, apartmentExterior);
    box('Courtyard bench back', [0.06, 0.33, 1.65], [-15.01, courtyardGround + 0.72, z], paleOak, apartmentExterior);
  }
  for (const [near, far] of [[-9, -3], [9, 17]]) {
    for (let z = near; z <= far; z += 2) box('Низкая ограда дворового газона', [0.07, 0.56, 0.07], [-16.45, courtyardGround + 0.28, z], silver, apartmentExterior);
    for (const y of [0.19, 0.48]) box('Поперечина газонной ограды', [0.055, 0.045, far - near], [-16.45, courtyardGround + y, (near + far) / 2], silver, apartmentExterior);
  }
  for (const z of [-20, 22]) {
    box('Небольшая урна возле дворовой скамьи', [0.36, 0.53, 0.36], [-14.8, courtyardGround + 0.28, z + 1.3], silver, apartmentExterior);
    box('Тёмный проём дворовой урны', [0.29, 0.014, 0.29], [-14.8, courtyardGround + 0.55, z + 1.3], black, apartmentExterior);
    for (const end of [-0.65, 0.65]) round('Крепление спинки дворовой скамьи', [0.015, 0.015, 0.015], [-14.97, courtyardGround + 0.73, z + end], silver, apartmentExterior);
  }
  for (const z of [-32, -5, 35]) {
    cylinder('Обод дворового люка', 0.012, 0.74, [-21.8, courtyardGround + 0.077, z], silver, apartmentExterior);
    cylinder('Крышка дворового люка', 0.014, 0.66, [-21.8, courtyardGround + 0.081, z], black, apartmentExterior);
    for (const offset of [-0.20, -0.10, 0, 0.10, 0.20]) box('Рельеф чугунной крышки', [0.45, 0.005, 0.013], [-21.8, courtyardGround + 0.09, z + offset], silver, apartmentExterior);
  }
  const meadow = texturedMaterial('Неровный луговой газон двора', '#73815d', 'ground', 4, 4);
  const wornSoil = texturedMaterial('Земля у корней и вдоль тропинок', '#9c876a', 'ground', 3, 3);
  for (const [x, z, width, depth, surface] of [
    [-10.5, -7.4, 9, 4.0, meadow], [-9.6, 8.2, 8, 3.0, wornSoil],
    [-15.5, -27, 4.5, 13, meadow], [-34, -2, 11, 9, wornSoil], [-49, 15, 12, 8, meadow]
  ] as [number, number, number, number, PBRMaterial][]) {
    const positions = [x, courtyardGround + 0.018, z];
    const indices: number[] = [];
    for (let edge = 0; edge <= 12; edge++) {
      const angle = edge * Math.PI / 6;
      const uneven = 0.88 + edge % 3 * 0.055;
      positions.push(x + Math.cos(angle) * width * uneven / 2, courtyardGround + 0.018, z + Math.sin(angle) * depth * uneven / 2);
      if (edge > 0) indices.push(0, edge + 1, edge);
    }
    const data = new VertexData();
    data.positions = positions; data.indices = indices;
    data.normals = positions.flatMap((_, index) => index % 3 === 0 ? [0, 1, 0] : []);
    data.uvs = positions.flatMap((_, index) => index % 3 === 0 ? [positions[index] / width, positions[index + 2] / depth] : []);
    const patch = new Mesh('Естественная граница грунта во дворе', scene);
    data.applyToMesh(patch); patch.parent = apartmentExterior; patch.material = surface;
  }
  for (const [x, z, height] of [[-11, -7, 7.8], [-15, 8, 9.2], [-15, -25, 8.5], [-17, 26, 8.8]]) {
    const trunk = MeshBuilder.CreateTube('Ствол и разветвление дворового дерева', { path: [new Vector3(x, courtyardGround, z), new Vector3(x + 0.16, courtyardGround + height * 0.4, z), new Vector3(x - 0.15, courtyardGround + height * 0.67, z + 0.10)], radius: 0.12, tessellation: 8 }, scene);
    trunk.parent = apartmentExterior; trunk.material = darkWood;
  }
  const festoonWarm = material('Янтарные лампы дворовой гирлянды', '#edc79a');
  festoonWarm.emissiveColor.set(1.5, 0.73, 0.24);
  const festoonSoft = material('Медовые лампы дворовой гирлянды', '#f3dfb5');
  festoonSoft.emissiveColor.set(1.3, 0.91, 0.48);
  for (const z of [-9.5, 8.8]) {
    const points: Vector3[] = [];
    for (let part = 0; part <= 12; part++) {
      const x = -5.3 - part * 0.95;
      const drop = part < 6 ? part * 0.08 : (12 - part) * 0.08;
      const y = courtyardGround + 3.45 - drop;
      points.push(new Vector3(x, y, z));
      if (part > 0 && part < 12) {
        cylinder('Патрон дворовой гирлянды', 0.065, 0.045, [x, y - 0.055, z], black, apartmentExterior);
        round('Лампа дворовой гирлянды', [0.05, 0.065, 0.05], [x, y - 0.115, z], part % 2 ? festoonWarm : festoonSoft, apartmentExterior);
      }
    }
    const cable = MeshBuilder.CreateTube('Провисший провод гирлянды', { path: points, radius: 0.009, tessellation: 6 }, scene);
    cable.parent = apartmentExterior; cable.material = black;
    for (const x of [-5.3, -16.7]) cylinder('Стойка дворовой гирлянды', 3.55, 0.055, [x, courtyardGround + 1.775, z], silver, apartmentExterior);
  }
  const entranceGlow = new PointLight('Тёплый свет у выхода из подъезда', new Vector3(-5.1, courtyardGround + 2.65, 4.2), scene);
  entranceGlow.parent = apartmentExterior; entranceGlow.diffuse.set(1, 0.75, 0.44); entranceGlow.intensity = 9; entranceGlow.range = 11; entranceGlow.renderPriority = 2;
  roundedBox('Широкий плафон у подъездной двери', [0.23, 0.14, 0.82], [-3.84, courtyardGround + 2.57, 4.2], tailLight, apartmentExterior, 0.045);
  let festoonLevel = 1;
  let festoonTarget = 0.92;
  scene.onBeforeRenderObservable.add(() => {
    if (!apartmentExterior.isEnabled()) return;
    const change = scene.getEngine().getDeltaTime() / 1000 * 0.008;
    festoonLevel += Math.max(-change, Math.min(change, festoonTarget - festoonLevel));
    if (Math.abs(festoonLevel - festoonTarget) < 0.002) festoonTarget = festoonTarget < 1 ? 1.04 : 0.92;
    festoonSoft.emissiveColor.set(1.3 * festoonLevel, 0.91 * festoonLevel, 0.48 * festoonLevel);
  });
  const courtyardCat = new TransformNode('Кот под дворовой скамейкой', scene);
  courtyardCat.parent = apartmentExterior;
  courtyardCat.position.set(-14.3, courtyardGround + 0.111, 2.3);
  const catBody = round('Свернувшийся дворовый кот', [0.30, 0.18, 0.19], [0, 0.08, 0], darkWood, courtyardCat);
  catBody.rotation.z = -0.08;
  round('Голова отдыхающего кота', [0.14, 0.14, 0.13], [0.22, 0.15, 0.02], darkWood, courtyardCat);
  for (const z of [-0.06, 0.09]) {
    const ear = MeshBuilder.CreateCylinder('Ухо дворового кота', { diameterTop: 0, diameterBottom: 0.10, height: 0.13, tessellation: 4 }, scene);
    ear.position.set(0.23, 0.26, z); ear.parent = courtyardCat; ear.material = darkWood;
  }
  const catTail = MeshBuilder.CreateTube('Хвост спящего кота', { path: [new Vector3(-0.2, 0.06, -0.06), new Vector3(-0.34, 0.05, 0.12), new Vector3(-0.15, 0.03, 0.20), new Vector3(0.09, 0.04, 0.17)], radius: 0.038, tessellation: 8 }, scene);
  catTail.parent = courtyardCat; catTail.material = darkWood;
  for (const z of [7.5, 8.3, 9.1]) {
    const rack = MeshBuilder.CreateTube('Петля велосипедной стойки у подъезда', { path: [new Vector3(-6.8, courtyardGround + 0.04, z), new Vector3(-6.8, courtyardGround + 0.64, z), new Vector3(-6.65, courtyardGround + 0.78, z), new Vector3(-6.2, courtyardGround + 0.78, z), new Vector3(-6.05, courtyardGround + 0.64, z), new Vector3(-6.05, courtyardGround + 0.04, z)], radius: 0.028, tessellation: 8 }, scene);
    rack.parent = apartmentExterior; rack.material = silver;
  }
  for (const z of [7.05, 8.12]) {
    const wheel = MeshBuilder.CreateTorus('Колесо велосипеда у подъезда', { diameter: 0.64, thickness: 0.035, tessellation: 24 }, scene);
    wheel.rotation.z = Math.PI / 2; wheel.position.set(-6.92, courtyardGround + 0.34, z); wheel.parent = apartmentExterior; wheel.material = black;
    for (const spoke of [0, Math.PI / 3, Math.PI * 2 / 3]) {
      const rod = box('Спицы припаркованного велосипеда', [0.009, 0.58, 0.009], [-6.92, courtyardGround + 0.34, z], silver, apartmentExterior);
      rod.rotation.x = spoke;
    }
  }
  for (const path of [
    [[-6.92, 0.34, 7.05], [-6.92, 0.30, 7.56], [-6.92, 0.86, 7.42], [-6.92, 0.34, 7.05]],
    [[-6.92, 0.30, 7.56], [-6.92, 0.88, 7.91], [-6.92, 0.86, 7.42]],
    [[-6.92, 0.34, 8.12], [-6.92, 0.88, 7.91], [-6.92, 1.05, 7.89]]
  ]) {
    const tube = MeshBuilder.CreateTube('Трубчатая рама велосипеда', { path: path.map(([x, y, z]) => new Vector3(x, courtyardGround + y, z)), radius: 0.023, tessellation: 8 }, scene);
    tube.parent = apartmentExterior; tube.material = bicyclePaint;
  }
  roundedBox('Седло велосипеда', [0.19, 0.06, 0.28], [-6.92, courtyardGround + 0.97, 7.42], black, apartmentExterior, 0.025);
  box('Руль велосипеда', [0.49, 0.025, 0.025], [-6.92, courtyardGround + 1.05, 7.89], silver, apartmentExterior);
  const exteriorBatches = new Map<number, Mesh[]>();
  for (const mesh of apartmentExterior.getChildMeshes() as Mesh[]) {
    mesh.isPickable = false;
    mesh.applyFog = true;
    const key = mesh.material!.uniqueId;
    const batch = exteriorBatches.get(key) || [];
    batch.push(mesh);
    exteriorBatches.set(key, batch);
  }
  for (const batch of exteriorBatches.values()) {
    const merged = Mesh.MergeMeshes(batch, true, true);
    if (merged) {
      merged.parent = apartmentExterior;
      merged.isPickable = false;
      merged.applyFog = true;
    }
  }
  const groundMaterials = new Set([courtyardGrass, courtyardRoad, courtyardPaving, crossingPaving, crossStreet, meadow, wornSoil]);
  const courtyardSurfaces = apartmentExterior.getChildMeshes().filter(mesh => groundMaterials.has(mesh.material as PBRMaterial));
  entranceGlow.includedOnlyMeshes = apartmentExterior.getChildMeshes();
  scene.getLightByName('Фонарь у ожидающего такси')!.includedOnlyMeshes = apartmentExterior.getChildMeshes();
  const exitIndicator = sign('Аварийный указатель выхода', ['← ВЫХОД'], 0.58, 0.15, [-2.6, -3.78, 4.88], home, '#13251b', '#719976');
  const exitSurface = exitIndicator.material as StandardMaterial;
  exitSurface.emissiveTexture = exitSurface.diffuseTexture;
  exitSurface.diffuseColor = Color3.Black(); exitSurface.emissiveColor = Color3.Black(); exitSurface.disableLighting = true;
  box('Корпус аварийного указателя', [0.64, 0.20, 0.045], [-2.6, -3.78, 4.92], black, home);
  const emergencySpill = new StandardMaterial('Слабое зелёное свечение указателя', scene);
  emergencySpill.disableLighting = true; emergencySpill.diffuseColor = Color3.Black(); emergencySpill.emissiveColor = new Color3(0.08, 0.19, 0.10);
  emergencySpill.opacityTexture = wetLightTexture; emergencySpill.alpha = 0.65;
  const exitGlow = MeshBuilder.CreatePlane('Свечение на стене подъезда', { width: 1.25, height: 0.62 }, scene);
  exitGlow.parent = home; exitGlow.position.set(-2.6, -3.82, 4.895); exitGlow.material = emergencySpill; exitGlow.isPickable = false;
  roundedBox('Bed oak frame', [1.6, 0.18, 2.25], [-1.9, 0.23, -0.65], paleOak, home, 0.028);
  for (const x of [-2.55, -1.25]) for (const z of [-1.6, 0.3]) roundedBox('Bed timber foot', [0.1, 0.23, 0.1], [x, 0.115, z], darkWood, home, 0.012);
  roundedBox('Soft mattress', [1.52, 0.23, 2.13], [-1.9, 0.43, -0.65], linen, home, 0.09);
  roundedBox('Headboard timber frame', [1.72, 0.94, 0.12], [-1.9, 0.62, -1.82], darkWood, home, 0.035);
  roundedBox('Headboard upholstered insert', [1.49, 0.64, 0.065], [-1.9, 0.71, -1.73], fabric, home, 0.03);
  roundedBox('Bedside cabinet', [0.58, 0.58, 0.58], [-0.7, 0.29, -1.43], paleOak, home, 0.018);
  box('Bedside drawer seam', [0.5, 0.012, 0.01], [-0.7, 0.31, -1.14], darkWood, home);
  box('Drawer brass handle', [0.13, 0.02, 0.033], [-0.7, 0.43, -1.125], gold, home);
  tag(cylinder('Lamp stand', 0.31, 0.025, [-0.79, 0.755, -1.58], gold, home), 'home-bedside-lamp', 'Прикроватный светильник');
  tag(cylinder('Lamp foot', 0.03, 0.18, [-0.79, 0.595, -1.58], gold, home), 'home-bedside-lamp', 'Прикроватный светильник');
  const lampShade = MeshBuilder.CreateCylinder('Bedside lamp shade', { height: 0.24, diameterTop: 0.18, diameterBottom: 0.3, tessellation: 24 }, scene);
  lampShade.position.copyFrom(bedsideShade);
  lampShade.material = lightSurface;
  lampShade.parent = home;
  tag(lampShade, 'home-bedside-lamp', 'Прикроватный светильник');
  const lamp = new SpotLight('Прикроватный ночник', new Vector3(-0.79, 0.88, -1.58), new Vector3(0.18, -1, 0.34), 2.65, 1, scene);
  lamp.diffuse = new Color3(1, 0.74, 0.46);
  lamp.intensity = 0;
  lamp.range = 4.2;
  lamp.radius = 0.16;
  lamp.renderPriority = 4;
  lamp.shadowMinZ = 0.03;
  lamp.shadowMaxZ = 4.2;
  lamp.parent = home;
  // The shade casts a pool downwards. Light through the fabric also reaches
  // the walls, with a much weaker contribution from reflected room light.
  const spill = new PointLight('Свет сквозь абажур', new Vector3(-0.79, 1.14, -1.58), scene);
  spill.parent = home;
  spill.diffuse.set(1, 0.61, 0.30);
  spill.specular.set(0.32, 0.18, 0.09);
  spill.range = 8;
  spill.radius = 0.32;
  spill.intensity = 0;
  const bounce = new HemisphericLight('Отражённый свет спальни', new Vector3(-0.35, 1, -0.4), scene);
  bounce.parent = home;
  bounce.specular.setAll(0);
  bounce.groundColor.set(0.24, 0.16, 0.10);
  const lampShadows = new ShadowGenerator(512, lamp);
  lampShadows.usePoissonSampling = true;
  lampShadows.bias = 0.0005;
  lampShadows.normalBias = 0.012;
  lampShadows.getShadowMap()!.refreshRate = 2;
  const ceilingShade = material('Тёплый потолочный рассеиватель', '#f5eedc');
  cylinder('Потолочный плафон спальни', 0.075, 0.74, [0.2, 2.86, 0.2], ceilingShade, home);
  const roomLight = new SpotLight('Лунный свет из окна', new Vector3(-3.7, 2.2, 0.25), new Vector3(1, -0.4, 0.02), Math.PI / 1.65, 1, scene);
  roomLight.diffuse = new Color3(0.56, 0.61, 0.68);
  roomLight.intensity = 0.16;
  roomLight.range = 10;
  roomLight.shadowMinZ = 0.1;
  roomLight.shadowMaxZ = 10;
  roomLight.parent = home;
  const windowShadows = new ShadowGenerator(512, roomLight);
  windowShadows.usePercentageCloserFiltering = true;
  windowShadows.filteringQuality = ShadowGenerator.QUALITY_MEDIUM;
  windowShadows.bias = 0.0003;
  windowShadows.normalBias = 0.012;
  windowShadows.getShadowMap()!.refreshRate = 2;
  const phone = tag(box('Phone', [0.092, 0.012, 0.18], [-0.57, 0.586, -1.29], black, home), 'home-phone', 'Взять телефон');
  const screenTexture = new DynamicTexture('Экран телефона', { width: 256, height: 512 }, scene, false);
  const phoneScreen = new StandardMaterial('Экран телефона', scene);
  phoneScreen.emissiveTexture = screenTexture;
  phoneScreen.disableLighting = true;
  phoneScreen.diffuseColor = Color3.Black();
  phoneScreen.specularColor = Color3.Black();
  let displayedTime = '';
  function updatePhoneClock(minute: number) {
    const time = formatClock(minute);
    if (time === displayedTime) return;
    displayedTime = time;
    const ctx = screenTexture.getContext() as CanvasRenderingContext2D;
    ctx.fillStyle = '#10191f';
    ctx.fillRect(0, 0, 256, 512);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#d5d4c9';
    ctx.font = '64px sans-serif';
    ctx.fillText(time, 128, 156);
    ctx.fillRect(91, 490, 74, 3);
    screenTexture.update();
  }
  updatePhoneClock(TIMES.homeStart);
  const phoneDisplay = MeshBuilder.CreatePlane('Phone screen', { width: 0.08, height: 0.16 }, scene);
  phoneDisplay.parent = home;
  phoneDisplay.material = phoneScreen;
  phoneDisplay.position.set(-0.57, 0.593, -1.29);
  phoneDisplay.rotation.set(Math.PI / 2, -0.15, 0);
  tag(phoneDisplay, 'home-phone', 'Взять телефон');
  phone.rotation.y = -0.15;
  const clock = sign('Digital bedside clock', [formatClock(TIMES.homeStart)], 0.19, 0.08, [-0.55, 0.635, -1.573], home, '#122027', '#e5c085');
  clock.rotation.y = Math.PI;
  box('Clock body', [0.22, 0.11, 0.1], [-0.55, 0.635, -1.625], black, home);
  const ceramic = material('Ivory glazed ceramic', '#d6d7ce');
  ceramic.roughness = 0.28;
  cylinder('Bedside cork coaster', 0.006, 0.11, [-0.87, 0.583, -1.23], darkWood, home);
  const mug = MeshBuilder.CreateLathe('Bedside ceramic mug', { shape: [new Vector3(0, 0, 0), new Vector3(0.035, 0, 0), new Vector3(0.043, 0.09, 0), new Vector3(0.039, 0.093, 0), new Vector3(0.031, 0.008, 0), new Vector3(0, 0.008, 0)], tessellation: 32, sideOrientation: Mesh.DOUBLESIDE }, scene);
  mug.position.set(-0.87, 0.586, -1.23);
  mug.material = ceramic;
  mug.parent = home;
  const handle = mugHandle(scene, 0.035);
  handle.parent = mug;
  handle.rotation.y = Math.PI;
  handle.material = ceramic;
  box('Rug', [2.3, 0.012, 2.0], [0.4, 0.01, 0.15], blue, home);
  for (let stripe = 0; stripe < 8; stripe++) box('Rug woven stripe', [2.27, 0.003, 0.02], [0.4, 0.018, -0.75 + stripe * 0.24], fabric, home);
  roundedBox('Writing desk', [1.8, 0.08, 0.65], [1.8, 0.8, -2.7], paleOak, home, 0.018);
  for (const x of [1.05, 2.55]) for (const z of [-2.92, -2.48]) box('Desk leg', [0.06, 0.76, 0.06], [x, 0.4, z], darkWood, home);
  const books = ['#5b6555', '#a17d59', '#6c4b49', '#394d61', '#c3b79b'];
  books.forEach((color, index) => {
    const bookMaterial = material(`Book ${index}`, color);
    const book = box('Travel book', [0.055, 0.24 + index % 2 * 0.04, 0.18], [2.18 + index * 0.065, 0.96, -2.76], bookMaterial, home);
    book.rotation.z = index === 0 ? 0.12 : 0;
  });
  box('Notebook', [0.25, 0.025, 0.34], [1.4, 0.86, -2.65], ink, home);
  roundedBox('Корпус телевизора', [1.42,0.82,0.064], [1.85,1.85,-3.39], black, home, 0.018);
  const tvGlass = material('Тёмный экран телевизора', '#19222b');
  tvGlass.roughness = 0.21;
  box('Экран', [1.38,0.775,0.007], [1.85,1.857,-3.355], tvGlass, home);
  const standby = material('Индикатор ожидания', '#b83723');
  standby.emissiveColor.set(0.4,0.015,0.004);
  round('Индикатор телевизора',[0.009,0.005,0.004],[2.47,1.461,-3.355],standby,home);
  roundedBox('Hall console', [1.4, 0.72, 0.35], [-1.2, 0.36, 3.22], paleOak, home, 0.018);
  const passportMesh = tag(box('Passport cover', [0.13, 0.015, 0.19], [-0.94, 0.738, 3.16], passport, home), 'home-passport', 'Паспорт и билет');
  const passportLabel = sign('Passport lettering', ['ПАСПОРТ'], 0.11, 0.16, [-0.94, 0.748, 3.16], home, '#60272b', '#c6a96d');
  passportLabel.rotation.x = Math.PI / 2;
  tag(passportLabel, 'home-passport', 'Паспорт и билет');
  const ticketMesh = tag(box('Paper ticket', [0.2, 0.004, 0.12], [-1.2, 0.738, 3.1], linen, home), 'home-passport', 'Паспорт и билет');
  passportMesh.rotation.y = -0.18;
  passportLabel.rotation.y = -0.18;
  cylinder('Plant pot', 0.24, 0.28, [-1.7, 0.86, 3.22], clay, home);
  for (let leaf = 0; leaf < 8; leaf++) {
    const angle = leaf * Math.PI / 4;
    const mesh = round('Houseplant leaf', [0.1, 0.38, 0.08], [-1.7 + Math.cos(angle) * 0.12, 1.13 + leaf % 2 * 0.08, 3.22 + Math.sin(angle) * 0.1], green, home);
    mesh.rotation.z = Math.cos(angle) * 0.6;
    mesh.rotation.x = Math.sin(angle) * 0.6;
  }
  const door = tag(box('Apartment front door', [1.28, 2.3, 0.12], [1.45, 1.15, 3.48], darkWood, home, true), 'home-door', 'Открыть дверь квартиры');
  // Local coordinates keep the hardware attached to both faces while the leaf swings.
  const doorTrim = material('Тёмный орех наличников', '#513b2d');
  const brass = material('Потёртая латунь замка', '#bf9852', true);
  brass.metallic = 0.53;
  brass.roughness = 0.37;
  brass.emissiveColor.set(0.032, 0.018, 0.006);
  for (const side of [-1, 1]) {
    const face = side * 0.06;
    for (const x of [0.751, 2.149]) box('Боковой наличник', [0.108, 2.4, 0.075], [x, 1.2, 3.5 + side * 0.09], doorTrim, home);
    box('Верхний наличник', [1.3, 0.10, 0.075], [1.45, 2.35, 3.5 + side * 0.09], doorTrim, home);
    for (const [y, h] of [[-0.56, 0.65], [0.41, 1.05]]) {
      roundedBox('Рамка филёнки', [0.89, h, 0.03], [0, y, face], paleOak, door, 0.013);
      roundedBox('Ореховая филёнка', [0.83, h - 0.06, 0.035], [0, y, face + side * 0.005], oak, door, 0.014);
    }
    roundedBox('Накладка замка', [0.097, 0.29, 0.026], [0.52, -0.14, face], brass, door, 0.012);
    roundedBox('Прорезь под ключ', [0.012, 0.04, 0.009], [0.52, -0.21, face + side * 0.016], black, door, 0.004);
    roundedBox('Основание ручки', [0.045, 0.045, 0.095], [0.52, -0.075, face + side * 0.043], brass, door, 0.016);
    roundedBox('Латунная нажимная ручка', [0.205, 0.038, 0.044], [0.439, -0.075, face + side * 0.087], brass, door, 0.018);
    for (const y of [-0.259, -0.022]) round('Винт накладки', [0.009, 0.009, 0.007], [0.52, y, face + side * 0.014], black, door);
    cylinder('Оправа глазка', 0.026, 0.055, [0, 0.42, side * 0.087], brass, door).rotation.x = Math.PI / 2;
    cylinder('Линза глазка', 0.008, 0.032, [0, 0.42, side * 0.101], black, door).rotation.x = Math.PI / 2;
  }
  for (const y of [-0.89, 0, 0.89]) cylinder('Петля двери', 0.14, 0.038, [-0.63, y, 0.072], brass, door);
  sign('Эмалированный номер квартиры', ['19'], 0.19, 0.105, [0, 0.67, 0.087], door, '#28363c', '#f1e6be', Math.PI);
  box('Коврик у порога', [0.84, 0.016, 0.42], [1.45, 0.01, 3.95], fabric, home);
  const homeDetails = new TransformNode('Мелочи обжитой квартиры', scene);
  homeDetails.parent = home;
  for (const shelfY of [1.24, 1.70]) {
    box('Полка у письменного стола', [0.36, 0.045, 0.87], [3.31, shelfY, -2.86], paleOak, homeDetails);
    box('Передняя кромка полки', [0.022, 0.07, 0.89], [3.12, shelfY - 0.01, -2.86], darkWood, homeDetails);
    for (const z of [-3.14, -2.58]) {
      box('Настенный кронштейн полки', [0.04, 0.24, 0.035], [3.48, shelfY - 0.12, z], silver, homeDetails);
      box('Горизонтальный кронштейн полки', [0.28, 0.035, 0.035], [3.34, shelfY - 0.047, z], silver, homeDetails);
      for (const y of [shelfY - 0.06, shelfY - 0.20]) round('Шляпка винта кронштейна', [0.015, 0.015, 0.015], [3.453, y, z], black, homeDetails);
    }
  }
  for (let book = 0; book < 6; book++) {
    const height = 0.24 + book % 3 * 0.035;
    const z = -3.11 + book * 0.055;
    const cover = book % 2 === 0 ? ink : passport;
    box('Книжный блок на полке', [0.20, height - 0.018, 0.037], [3.28, 1.27 + height / 2, z], linen, homeDetails);
    for (const edge of [-1, 1]) box('Отдельная обложка книги', [0.215, height, 0.008], [3.276, 1.27 + height / 2, z + edge * 0.023], cover, homeDetails);
    box('Корешок книги', [0.012, height, 0.052], [3.163, 1.27 + height / 2, z], cover, homeDetails);
  }
  cylinder('Небольшой горшок на верхней полке', 0.15, 0.16, [3.29, 1.8, -2.65], clay, homeDetails);
  for (const z of [-2.70, -2.65, -2.60]) round('Листья растения на полке', [0.08, 0.25, 0.07], [3.28, 2.0, z], green, homeDetails);
  for (const drawerY of [0.27, 0.53]) {
    box('Вкладная панель ящика консоли', [1.27, 0.22, 0.024], [-1.2, drawerY, 3.025], darkWood, homeDetails);
    box('Фасад ящика консоли', [1.22, 0.18, 0.018], [-1.2, drawerY, 3.005], paleOak, homeDetails);
    box('Ручка ящика консоли', [0.19, 0.023, 0.035], [-1.2, drawerY + 0.015, 2.971], gold, homeDetails);
  }
  for (const z of [-1.70, 0.40]) box('Кант матраса у торца', [1.43, 0.012, 0.013], [-1.9, 0.45, z], fabric, homeDetails);
  for (const x of [-2.65, -1.15]) box('Кант матраса вдоль края', [0.013, 0.012, 2.05], [x, 0.45, -0.65], fabric, homeDetails);
  for (const x of [-2.25, -1.9, -1.55]) for (const y of [0.55, 0.86]) round('Пуговица мягкого изголовья', [0.028, 0.028, 0.014], [x, y, -1.69], darkWood, homeDetails);
  box('Стопка бумаги на письменном столе', [0.30, 0.009, 0.22], [1.85, 0.852, -2.65], linen, homeDetails);
  const pencil = cylinder('Карандаш на блокноте', 0.17, 0.008, [1.41, 0.881, -2.65], gold, homeDetails);
  pencil.rotation.x = Math.PI / 2;
  pencil.rotation.z = 0.28;
  roundedBox('Пенал на столе', [0.08, 0.045, 0.20], [1.05, 0.864, -2.72], blue, homeDetails, 0.015);
  box('Молния пенала', [0.008, 0.005, 0.16], [1.05, 0.889, -2.72], silver, homeDetails);
  box('Планка вешалки у двери', [0.60, 0.09, 0.035], [-2.58, 1.72, 3.41], paleOak, homeDetails);
  for (const x of [-2.79, -2.58, -2.37]) {
    box('Крепление крючка вешалки', [0.024, 0.06, 0.04], [x, 1.72, 3.37], silver, homeDetails);
    box('Крючок вешалки', [0.024, 0.025, 0.08], [x, 1.70, 3.33], silver, homeDetails);
  }
  box('Сложенный шарф на крючке', [0.16, 0.43, 0.07], [-2.58, 1.49, 3.29], fabric, homeDetails);
  roundedBox('Удлинитель у тумбочки',[0.11,0.046,0.29],[-0.26,0.03,-1.51],ceramic,homeDetails,0.012);
  box('Розетка у пола',[0.095,0.095,0.023],[-0.30,0.32,-3.41],ceramic,homeDetails);
  for (const z of [-1.60,-1.51,-1.42]) {
    cylinder('Гнездо удлинителя',0.005,0.065,[-0.26,0.055,z],silver,homeDetails);
    if (z !== -1.42) roundedBox('Вилка',[0.043,0.046,0.044],[-0.26,0.077,z],black,homeDetails,0.008);
  }
  box('Сетевая вилка',[0.05,0.05,0.06],[-0.30,0.32,-3.38],black,homeDetails);
  function cord(name: string, path: number[][], radius = 0.004) {
    const wire = MeshBuilder.CreateTube(name,{path:path.map(v=>Vector3.FromArray(v)),radius,tessellation:8},scene);
    wire.parent = homeDetails;
    wire.material = black;
    wire.isPickable = false;
  }
  cord('Кабель удлинителя',[[-0.30,0.32,-3.36],[-0.30,0.28,-3.32],[-0.31,0.04,-3.31],[-0.31,0.014,-3.24],[-0.38,0.014,-2.62],[-0.26,0.014,-1.81],[-0.26,0.03,-1.65]],0.006);
  cord('Шнур лампы',[[-0.79,0.603,-1.58],[-0.81,0.59,-1.72],[-0.79,0.54,-1.76],[-0.75,0.03,-1.80],[-0.38,0.014,-1.81],[-0.26,0.035,-1.73],[-0.26,0.11,-1.63],[-0.26,0.09,-1.60]]);
  cord('Питание будильника',[[-0.53,0.59,-1.67],[-0.41,0.59,-1.71],[-0.38,0.55,-1.70],[-0.36,0.10,-1.56],[-0.30,0.115,-1.51],[-0.26,0.095,-1.51]]);
  for (const x of [0.755, 2.145]) {
    box('Наличник входа в квартиру', [0.095, 2.39, 0.055], [x, 1.19, 3.405], paleOak, homeDetails);
    box('Тень у дверной коробки', [0.012, 2.30, 0.012], [x + (x < 1 ? 0.045 : -0.045), 1.15, 3.369], black, homeDetails);
  }
  box('Верхний наличник входа', [1.49, 0.10, 0.055], [1.45, 2.36, 3.405], paleOak, homeDetails);
  box('Латунный порожек квартиры', [1.28, 0.013, 0.13], [1.45, 0.016, 3.39], gold, homeDetails);
  for (const x of [0.95, 1.95]) {
    const screw = cylinder('Винт порожка', 0.003, 0.012, [x, 0.024, 3.39], silver, homeDetails);
    screw.isPickable = false;
  }
  for (const [near, far] of [[-3.4, -2.3], [-1.4, 1.1], [2, 3.4]]) box('Плинтус вдоль боковой стены', [0.045, 0.095, far - near], [3.46, 0.047, (near + far) / 2], paleOak, homeDetails);
  for (const z of [-3.40, 3.40]) box('Стык потолочного карниза', [6.88, 0.035, 0.035], [0, 2.87, z], linen, homeDetails);
  box('Розетка у письменного стола', [0.145, 0.08, 0.024], [1.14, 1.02, -3.425], ceramic, homeDetails);
  for (const x of [1.105, 1.175]) {
    box('Углубление розетки', [0.044, 0.043, 0.007], [x, 1.02, -3.409], linen, homeDetails);
    for (const offset of [-0.009, 0.009]) round('Контакт настенной розетки', [0.006, 0.006, 0.004], [x + offset, 1.02, -3.404], black, homeDetails);
  }
  for (const z of [-0.70, 0.99]) {
    box('Крепление радиатора к стене', [0.16, 0.07, 0.06], [-3.36, 0.34, z], silver, homeDetails);
    box('Накладка под креплением радиатора', [0.02, 0.15, 0.12], [-3.425, 0.34, z], ceramic, homeDetails);
  }
  box('Окантовка стекла настенной картины', [1.32, 0.60, 0.012], [1.85, 1.85, -3.372], glass, homeDetails);
  roundedBox('Сиденье рабочего стула', [0.47, 0.075, 0.45], [1.83, 0.48, -2.35], fabric, homeDetails, 0.03);
  roundedBox('Мягкая спинка рабочего стула', [0.47, 0.48, 0.07], [1.83, 0.82, -2.12], fabric, homeDetails, 0.035);
  for (const x of [1.64, 2.02]) for (const z of [-2.51, -2.18]) box('Ножка рабочего стула', [0.035, 0.44, 0.035], [x, 0.22, z], paleOak, homeDetails);
  for (const x of [1.64, 2.02]) box('Стойка спинки стула', [0.035, 0.66, 0.035], [x, 0.71, -2.14], paleOak, homeDetails);
  roundedBox('Плетёная корзина у консоли', [0.41, 0.39, 0.31], [-0.22, 0.20, 3.19], darkWood, homeDetails, 0.025);
  for (const y of [0.08, 0.16, 0.24, 0.32, 0.39]) box('Обвязка домашней корзины', [0.42, 0.024, 0.018], [-0.22, y, 3.025], paleOak, homeDetails);
  roundedBox('Сложенный плед в корзине', [0.33, 0.14, 0.26], [-0.22, 0.41, 3.19], blue, homeDetails, 0.035);
  const homeDetailBatches = new Map<number, Mesh[]>();
  for (const detail of homeDetails.getChildMeshes() as Mesh[]) {
    const batch = homeDetailBatches.get(detail.material!.uniqueId) ?? [];
    batch.push(detail);
    homeDetailBatches.set(detail.material!.uniqueId, batch);
  }
  for (const batch of homeDetailBatches.values()) {
    const merged = Mesh.MergeMeshes(batch, true, true);
    if (merged) { merged.parent = homeDetails; merged.isPickable = false; merged.receiveShadows = true; }
  }
  const taxiVehicle = new TransformNode('Машина Алексея', scene);
  taxiVehicle.parent = taxi;
  const taxiRoute = createTaxiCity(scene, taxi, taxiVehicle, roundedBox);
  box('Taxi floor', [1.9, 0.16, 3.5], [0, 0.05, 0.1], black, taxiVehicle);
  const headlamp = material('Стекло передних фар такси', '#fff0d5');
  headlamp.emissiveColor.set(2 / 3, 0.58, 0.44);
  const taxiShell = material('Taxi exterior silver paint', '#8d9698', true);
  const brakeRed = material('Рубиновое стекло фонарей', '#540c17');
  brakeRed.roughness = 0.14;
  brakeRed.clearCoat.isEnabled = true;
  brakeRed.clearCoat.intensity = 1;
  brakeRed.clearCoat.roughness = 0.08;
  brakeRed.emissiveColor.set(0.055, 0.001, 0.003);
  const reflector = material('Рёбра заднего фонаря', '#7e1626');
  reflector.emissiveColor.set(0.13, 0.003, 0.005);
  taxiShell.metallic = 0.45;
  taxiShell.roughness = 0.33;
  roundedBox('Taxi hood', [1.86, 0.24, 1.35], [0, 0.65, 2.15], taxiShell, taxiVehicle, 0.10);
  roundedBox('Taxi front bumper', [1.88, 0.39, 0.26], [0, 0.42, 2.85], taxiShell, taxiVehicle, 0.08);
  // One continuous deck meets the base of the rear glass and carries both lamps.
  // Recess the lower body behind the wheels so their outer faces remain visible.
  roundedBox('Taxi rear luggage compartment', [1.98, 0.53, 0.92], [0, 0.745, -1.73], taxiShell, taxiVehicle, 0.075);
  roundedBox('Нижняя часть заднего кузова', [1.81, 0.38, 0.89], [0, 0.37, -1.735], taxiShell, taxiVehicle, 0.06);
  roundedBox('Задний бампер', [1.90, 0.23, 0.22], [0, 0.35, -2.26], taxiShell, taxiVehicle, 0.08);
  box('Taxi rear window', [1.75, 0.76, 0.015], [0, 1.36, -1.43], glass, taxiVehicle);
  for (const side of [-1, 1]) {
    roundedBox('Стойка заднего стекла', [0.11, 0.89, 0.23], [side * 0.88, 1.40, -1.50], taxiShell, taxiVehicle, 0.035);
    roundedBox('Уплотнитель заднего фонаря', [0.41, 0.19, 0.084], [side * 0.67, 0.79, -2.213], black, taxiVehicle, 0.025);
    roundedBox('Стекло заднего фонаря', [0.39, 0.17, 0.052], [side * 0.67, 0.79, -2.24], brakeRed, taxiVehicle, 0.025);
    for (const y of [0.771, 0.792, 0.813]) box('Полоса отражателя', [0.3, 0.009, 0.003], [side * 0.67, y, -2.267], reflector, taxiVehicle);
  }
  const roadWheels: TransformNode[] = [];
  for (const side of [-1, 1]) {
    for (const wheelZ of [-1.65, 1.65]) {
      const axle = new TransformNode('Taxi wheel axle', scene);
      axle.parent = taxiVehicle;
      axle.position.set(side * 0.95, 0.20, wheelZ);
      roadWheels.push(axle);
      const tyre = cylinder('Taxi road wheel', 0.20, 0.64, [0, 0, 0], black, axle);
      tyre.rotation.z = Math.PI / 2;
      const hub = cylinder('Taxi wheel hub', 0.205, 0.35, [side * 0.006, 0, 0], silver, axle);
      hub.rotation.z = Math.PI / 2;
      for (let spoke = 0; spoke < 5; spoke++) {
        const angle = spoke * 2 * Math.PI / 5;
        const slot = box('Прорезь колёсного диска', [0.012, 0.105, 0.035],
          [side * 0.11, Math.cos(angle) * 0.105, Math.sin(angle) * 0.105], black, axle);
        slot.rotation.x = angle;
      }
    }
    roundedBox('Taxi headlight', [0.35, 0.16, 0.045], [side * 0.63, 0.60, 2.983], headlamp, taxiVehicle, 0.02);
  }
  roundedBox('Скруглённая потолочная обивка такси', [2, 0.16, 3.3], [0, 1.90, 0.1], carPaint, taxiVehicle, 0.075);
  const taxiGlass = material('Матовое стекло плафона такси', '#454441');
  tag(roundedBox('Ceiling lamp housing', [0.25, 0.045, 0.17], [0, 1.797, 0.6], black, taxiVehicle, 0.018), 'taxi-cabin-light', 'Включить свет в салоне');
  tag(roundedBox('Ceiling lamp lens', [0.16, 0.009, 0.1], [0, 1.77, 0.6], taxiGlass, taxiVehicle, 0.004), 'taxi-cabin-light', 'Включить свет в салоне');
  const taxiCabinLight = new PointLight('Потолочный свет такси', new Vector3(0, 1.72, 0.45), scene);
  taxiCabinLight.parent = taxiVehicle;
  taxiCabinLight.diffuse = new Color3(1, 0.76, 0.48);
  taxiCabinLight.intensity = 0;
  taxiCabinLight.range = 2.5;
  taxiCabinLight.renderPriority = 4;
  roundedBox('Rear passenger seat', [1.72, 0.24, 0.58], [0, 0.51, -1], seatLeather, taxiVehicle, 0.09);
  roundedBox('Rear seat back', [1.74, 0.72, 0.18], [0, 0.91, -1.28], seatLeather, taxiVehicle, 0.085);
  const taxiDoor = new TransformNode('Правая задняя дверь такси', scene);
  taxiDoor.parent = taxiVehicle;
  taxiDoor.position.set(0.98, 0, 0.3);
  tag(roundedBox('Rear right door panel', [0.16, 0.78, 1.65], [0, 0.49, -0.825], taxiShell, taxiDoor, 0.035), 'taxi-door', 'Задняя дверь · открыть');
  tag(roundedBox('Rear right door fabric', [0.035, 0.37, 1.15], [-0.07, 0.58, -0.825], seatLeather, taxiDoor, 0.017), 'taxi-door', 'Задняя дверь · открыть');
  tag(roundedBox('Rear right door armrest', [0.16, 0.13, 1.1], [-0.11, 0.73, -0.825], black, taxiDoor, 0.045), 'taxi-door', 'Задняя дверь · открыть');
  tag(box('Rear right door handle', [0.04, 0.04, 0.18], [-0.125, 0.85, -0.55], silver, taxiDoor), 'taxi-door', 'Задняя дверь · открыть');
  tag(box('Rear right door glass', [0.013, 0.79, 1.55], [-0.015, 1.36, -0.825], glass, taxiDoor), 'taxi-door', 'Задняя дверь · открыть');
  for (const height of [0.94, 1.78]) tag(box('Rear right window trim', [0.07, 0.05, 1.65], [-0.04, height, -0.825], black, taxiDoor), 'taxi-door', 'Задняя дверь · открыть');
  for (const z of [-1.62, -0.03]) tag(box('Rear right window edge', [0.09, 0.85, 0.055], [0.025, 1.36, z], taxiShell, taxiDoor), 'taxi-door', 'Задняя дверь · открыть');
  tag(roundedBox('Rear right exterior handle', [0.035, 0.035, 0.21], [0.10, 0.82, -0.44], silver, taxiDoor, 0.014), 'taxi-door', 'Задняя дверь · открыть');
  for (const side of [-1, 1]) {
    const doorLength = side === -1 ? 3.1 : 1.35;
    const doorCenter = side === -1 ? 0.1 : 0.975;
    box('Car door', [0.12, 0.73, doorLength], [side * 0.98, 0.49, doorCenter], carPaint, taxiVehicle);
    roundedBox('Door fabric insert', [0.035, 0.37, side === -1 ? 1.15 : 0.95], [side * 0.91, 0.58, side === -1 ? -0.27 : 0.9], seatLeather, taxiVehicle, 0.017);
    roundedBox('Door armrest', [0.16, 0.13, side === -1 ? 1.3 : 0.85], [side * 0.87, 0.73, side === -1 ? -0.17 : 0.9], black, taxiVehicle, 0.045);
    box('Door chrome handle', [0.04, 0.04, 0.18], [side * 0.855, 0.85, side === -1 ? -0.2 : 0.92], silver, taxiVehicle);
    roundedBox('Front seat cushion', [0.7, 0.22, 0.68], [side * 0.46, 0.5, 0.6], seatLeather, taxiVehicle, 0.1);
    const back = roundedBox('Front seat back', [0.65, 0.60, 0.2], [side * 0.46, 0.88, 0.26], seatLeather, taxiVehicle, 0.09);
    back.rotation.x = -0.12;
    for (const bolsterSide of [-1, 1]) {
      const bolster = roundedBox('Front seat side bolster', [0.1, 0.55, 0.22], [side * 0.46 + bolsterSide * 0.27, 0.88, 0.34], black, taxiVehicle, 0.045);
      bolster.rotation.x = -0.12;
    }
    roundedBox('Seat back pocket', [0.43, 0.21, 0.025], [side * 0.46, 0.75, 0.145], black, taxiVehicle, 0.012);
    for (const stitchX of [-0.21, 0.21]) {
      const seam = MeshBuilder.CreateTube('Seat stitched piping', { path: [new Vector3(side * 0.46 + stitchX, 0.64, 0.15), new Vector3(side * 0.46 + stitchX, 0.95, 0.105), new Vector3(side * 0.46 + stitchX * 0.8, 1.13, 0.13)], radius: 0.003, tessellation: 4 }, scene);
      seam.material = carPaint;
      seam.parent = taxiVehicle;
    }
    for (const rodX of [-0.10, 0.10]) cylinder('Headrest chrome post', 0.13, 0.012, [side * 0.46 + rodX, 1.21, 0.24], silver, taxiVehicle);
    roundedBox('Front headrest', [0.30, 0.18, 0.15], [side * 0.46, 1.29, 0.24], seatLeather, taxiVehicle, 0.06);
    for (const z of [-1.35, 0.3]) box('Car window pillar', [0.09, 0.93, 0.09], [side * 0.94, 1.36, z], carPaint, taxiVehicle);
    const frontPillar = MeshBuilder.CreateTube('Sloping windscreen pillar', { path: [new Vector3(side * 0.94, 0.96, 1.69), new Vector3(side * 0.91, 1.79, 1.13)], radius: 0.065, tessellation: 12 }, scene);
    frontPillar.material = carPaint;
    frontPillar.parent = taxiVehicle;
    roundedBox('Folded sun visor', [0.57, 0.045, 0.24], [side * 0.47, 1.787, 1.12], carPaint, taxiVehicle, 0.018);
    box('Window upper trim', [0.07, 0.05, doorLength], [side * 0.94, 1.78, doorCenter], black, taxiVehicle);
    box('Window lower trim', [0.07, 0.05, doorLength], [side * 0.94, 0.94, doorCenter], black, taxiVehicle);
    box('Taxi side window', [0.013, 0.79, side === -1 ? 2.85 : 1.25], [side * 0.965, 1.36, doorCenter], glass, taxiVehicle);
  }
  roundedBox('Dashboard', [1.8, 0.35, 0.48], [0, 0.81, 1.5], black, taxiVehicle, 0.11);
  const windscreenMaterial = glass.clone('Лобовое стекло такси');
  windscreenMaterial.alpha = 0.035;
  windscreenMaterial.roughness = 0.14;
  windscreenMaterial.environmentIntensity = 0.34;
  const windscreen = MeshBuilder.CreateRibbon('Наклонное лобовое стекло', {
    pathArray: [
      [new Vector3(-0.90, 0.99, 1.70), new Vector3(0.90, 0.99, 1.70)],
      [new Vector3(-0.86, 1.78, 1.15), new Vector3(0.86, 1.78, 1.15)]
    ],
    sideOrientation: Mesh.DOUBLESIDE
  }, scene);
  windscreen.material = windscreenMaterial;
  windscreen.parent = taxiVehicle;
  windscreen.isPickable = false;
  const dashboardGlow = material('Мягкая световая линия приборной панели', '#936d43');
  dashboardGlow.emissiveColor.set(0.26, 0.13, 0.045);
  const dashboardSeam = MeshBuilder.CreateTube('Световая кромка панели', {
    path: [new Vector3(-0.83, 0.886, 1.23), new Vector3(-0.29, 0.888, 1.225), new Vector3(0.24, 0.888, 1.225), new Vector3(0.83, 0.886, 1.23)],
    radius: 0.0025, tessellation: 6
  }, scene);
  dashboardSeam.material = dashboardGlow;
  dashboardSeam.parent = taxiVehicle;
  dashboardSeam.isPickable = false;
  box('Dashboard silver accent', [1.7, 0.035, 0.04], [0, 0.87, 1.245], silver, taxiVehicle);
  for (const ventX of [-0.78, -0.16, 0.29, 0.78]) {
    roundedBox('Dashboard air vent', [0.19, 0.1, 0.02], [ventX, 0.95, 1.255], silver, taxiVehicle, 0.012);
    for (let slat = 0; slat < 4; slat++) box('Air vent horizontal slat', [0.17, 0.013, 0.025], [ventX, 0.915 + slat * 0.023, 1.235], black, taxiVehicle);
  }
  roundedBox('Central console', [0.41, 0.63, 0.43], [0, 0.56, 1.06], black, taxiVehicle, 0.045);
  roundedBox('Radio faceplate', [0.34, 0.14, 0.016], [0, 0.77, 0.835], silver, taxiVehicle, 0.007);
  sign('Radio display', ['FM  ·  103.4'], 0.21, 0.055, [0, 0.79, 0.823], taxiVehicle, '#101c21', '#91b5b1');
  for (const knobX of [-0.12, 0, 0.12]) {
    const knob = cylinder('Climate control dial', 0.025, 0.075, [knobX, 0.59, 0.83], black, taxiVehicle);
    knob.rotation.x = Math.PI / 2;
    box('Climate dial index', [0.008, 0.02, 0.008], [knobX, 0.613, 0.814], roadPaint, taxiVehicle);
  }
  cylinder('Gear stick', 0.15, 0.025, [0, 0.61, 0.69], silver, taxiVehicle);
  round('Gear knob', [0.055, 0.075, 0.055], [0, 0.71, 0.69], black, taxiVehicle);
  roundedBox('Glove compartment lid', [0.58, 0.21, 0.025], [0.57, 0.73, 1.249], carPaint, taxiVehicle, 0.012);
  roundedBox('Glove compartment latch', [0.1, 0.04, 0.025], [0.57, 0.80, 1.227], silver, taxiVehicle, 0.008);
  const navigationFrame = roundedBox('Navigation tablet frame', [0.51, 0.29, 0.04], [0.1, 1.08, 1.27], black, taxiVehicle, 0.014);
  navigationFrame.rotation.x = -0.15;
  const display = sign('Taxi navigation', ['ВОКЗАЛ', 'Ехать ещё 02:00'], 0.48, 0.27, [0.1, 1.08, 1.235], taxiVehicle, '#183c48', '#b5e5d9');
  display.rotation.x = -0.15;
  const navigationTexture = (display.material as StandardMaterial).diffuseTexture as DynamicTexture;
  let lastNavigationState = '';
  const instrumentTexture = new DynamicTexture('Analog instrument cluster', { width: 1024, height: 512 }, scene, false);
  function drawInstruments(speedKmh: number) {
    const instrumentCanvas = instrumentTexture.getContext() as CanvasRenderingContext2D;
    instrumentCanvas.fillStyle = '#101416';
    instrumentCanvas.fillRect(0, 0, 1024, 512);
    for (const dialCenter of [260, 764]) {
      instrumentCanvas.strokeStyle = '#566268';
      instrumentCanvas.lineWidth = 5;
      instrumentCanvas.beginPath();
      instrumentCanvas.arc(dialCenter, 270, 192, 0, Math.PI * 2);
      instrumentCanvas.stroke();
      for (let tick = 0; tick <= 12; tick++) {
        const angle = Math.PI * 0.75 + tick * Math.PI / 8;
        instrumentCanvas.strokeStyle = '#b9c3c1';
        instrumentCanvas.lineWidth = tick % 2 === 0 ? 6 : 3;
        instrumentCanvas.beginPath();
        instrumentCanvas.moveTo(dialCenter + Math.cos(angle) * 160, 270 + Math.sin(angle) * 160);
        instrumentCanvas.lineTo(dialCenter + Math.cos(angle) * 181, 270 + Math.sin(angle) * 181);
        instrumentCanvas.stroke();
      }
      instrumentCanvas.strokeStyle = '#e2a17b';
      instrumentCanvas.lineWidth = 7;
      instrumentCanvas.beginPath();
      instrumentCanvas.moveTo(dialCenter, 270);
      const needleAngle = Math.PI * 0.75 + (dialCenter === 260 ? speedKmh / 120 : speedKmh ? 0.28 : 0.12) * Math.PI * 1.5;
      instrumentCanvas.lineTo(dialCenter + Math.cos(needleAngle) * 145, 270 + Math.sin(needleAngle) * 145);
      instrumentCanvas.stroke();
      instrumentCanvas.fillStyle = '#c9d2ca';
      instrumentCanvas.textAlign = 'center';
      instrumentCanvas.font = '44px sans-serif';
      instrumentCanvas.fillText(dialCenter === 260 ? String(speedKmh) : speedKmh ? '1.8' : '0.8', dialCenter, 350);
      instrumentCanvas.font = '24px sans-serif';
      instrumentCanvas.fillText(dialCenter === 260 ? 'km/h' : '×1000 rpm', dialCenter, 395);
    }
    instrumentTexture.update();
  }
  drawInstruments(0);
  const instrumentMaterial = new StandardMaterial('Illuminated instrument dials', scene);
  instrumentMaterial.emissiveTexture = instrumentTexture;
  instrumentMaterial.emissiveColor = Color3.Black();
  instrumentMaterial.diffuseColor = Color3.Black();
  instrumentMaterial.disableLighting = true;
  const instrumentPanel = MeshBuilder.CreatePlane('Instrument panel', { width: 0.43, height: 0.205 }, scene);
  instrumentPanel.position.set(-0.46, 1.035, 1.24);
  instrumentPanel.material = instrumentMaterial;
  instrumentPanel.parent = taxiVehicle;
  roundedBox('Козырёк приборного щитка', [0.50, 0.065, 0.14], [-0.46, 1.158, 1.25], black, taxiVehicle, 0.028);
  for (const side of [-1, 1]) {
    const frame = roundedBox('Боковая стенка приборного колодца', [0.035, 0.21, 0.10], [-0.46 + side * 0.23, 1.045, 1.25], black, taxiVehicle, 0.017);
    frame.rotation.z = -side * 0.14;
  }
  box('Rear view mirror', [0.33, 0.12, 0.04], [0, 1.63, 1.55], silver, taxiVehicle);
  box('Mirror bracket', [0.025, 0.15, 0.025], [0, 1.76, 1.55], black, taxiVehicle);
  const driverOrigin = new Vector3(-0.46, 0.16, 0.46);
  addSteeringWheel(scene, taxiVehicle, driverOrigin, 1, black, silver);
  const taxiDetails = new TransformNode('Детали обивки и отделки такси', scene);
  const taxiDoorDetails = new TransformNode('Фурнитура открывающейся двери', scene);
  for (const side of [-1, 1]) {
    roundedBox('Задний подголовник', [0.28, 0.17, 0.14], [side * 0.49, 1.33, -1.25], seatLeather, taxiDetails, 0.05);
    for (const offset of [-0.08, 0.08]) cylinder('Шток заднего подголовника', 0.11, 0.011, [side * 0.49 + offset, 1.23, -1.25], silver, taxiDetails);
    box('Накладка крепления ремня', [0.045, 0.13, 0.07], [side * 0.865, 1.29, -1.28], carPaint, taxiDetails);
    const belt = box('Лента заднего ремня безопасности', [0.045, 0.69, 0.008], [side * 0.795, 0.92, -1.178], black, taxiDetails);
    belt.rotation.z = side * 0.20;
    roundedBox('Пряжка заднего ремня', [0.06, 0.07, 0.04], [side * 0.27, 0.66, -1.18], black, taxiDetails, 0.012);
    box('Красная кнопка пряжки', [0.041, 0.014, 0.025], [side * 0.27, 0.70, -1.18], passport, taxiDetails);
    for (const xOffset of [-0.17, 0.17]) box('Шов заднего сиденья', [0.003, 0.004, 0.40], [side * 0.49 + xOffset, 0.634, -1.0], carPaint, taxiDetails);
    roundedBox('Крепление потолочной ручки', [0.04, 0.07, 0.065], [side * 0.84, 1.72, -0.94], carPaint, taxiDetails, 0.012);
    roundedBox('Второе крепление потолочной ручки', [0.04, 0.07, 0.065], [side * 0.84, 1.72, -0.65], carPaint, taxiDetails, 0.012);
    const grip = MeshBuilder.CreateTube('Потолочная ручка пассажира', { path: [new Vector3(side * 0.83, 1.71, -0.94), new Vector3(side * 0.78, 1.66, -0.90), new Vector3(side * 0.78, 1.66, -0.69), new Vector3(side * 0.83, 1.71, -0.65)], radius: 0.018, tessellation: 8 }, scene);
    grip.material = carPaint; grip.parent = taxiDetails;
    roundedBox('Резиновый коврик заднего пассажира', [0.58, 0.012, 0.68], [side * 0.47, 0.14, -0.36], black, taxiDetails, 0.005);
    for (let rib = 0; rib < 9; rib++) box('Рифление коврика', [0.50, 0.005, 0.011], [side * 0.47, 0.149, -0.63 + rib * 0.065], carPaint, taxiDetails);
  }
  box('Шов задней полки', [1.63, 0.014, 0.02], [0, 1.22, -1.405], black, taxiDetails);
  roundedBox('Задняя часть центральной консоли', [0.30, 0.24, 0.14], [0, 0.39, 0.74], black, taxiDetails, 0.035);
  for (const x of [-0.073, 0.073]) {
    box('Рамка заднего дефлектора', [0.12, 0.075, 0.008], [x, 0.42, 0.662], silver, taxiDetails);
    for (const y of [0.395, 0.42, 0.445]) box('Ламель заднего дефлектора', [0.10, 0.009, 0.015], [x, y, 0.654], black, taxiDetails);
  }
  roundedBox('Нижний карман задней двери', [0.12, 0.18, 0.65], [-0.10, 0.27, -0.93], black, taxiDoorDetails, 0.025);
  box('Верхний край дверного кармана', [0.014, 0.025, 0.59], [-0.163, 0.36, -0.93], carPaint, taxiDoorDetails);
  roundedBox('Клавиша стеклоподъёмника', [0.025, 0.009, 0.065], [-0.155, 0.800, -0.72], carPaint, taxiDoorDetails, 0.003);
  box('Риска клавиши стеклоподъёмника', [0.017, 0.002, 0.015], [-0.155, 0.806, -0.727], roadPaint, taxiDoorDetails);
  for (const z of [-1.63, -0.02]) box('Вертикальный уплотнитель дверного стекла', [0.035, 0.82, 0.025], [-0.044, 1.35, z], black, taxiDoorDetails);
  const speaker = cylinder('Решётка дверного динамика', 0.008, 0.17, [-0.072, 0.33, -0.32], black, taxiDoorDetails);
  speaker.rotation.z = Math.PI / 2;
  for (let slat = 0; slat < 7; slat++) box('Прорезь решётки динамика', [0.003, 0.005, 0.12], [-0.078, 0.278 + slat * 0.017, -0.32], carPaint, taxiDoorDetails);
  for (const y of [1.566, 1.694]) box('Окантовка салонного зеркала', [0.35, 0.013, 0.055], [0, y, 1.547], black, taxiDetails);
  for (const x of [-0.172, 0.172]) box('Боковая окантовка салонного зеркала', [0.013, 0.13, 0.055], [x, 1.63, 1.547], black, taxiDetails);
  box('Язычок ночного положения зеркала', [0.038, 0.024, 0.027], [0, 1.55, 1.53], black, taxiDetails);
  for (const side of [-1, 1]) {
    roundedBox('Фиксатор солнечного козырька', [0.04, 0.025, 0.07], [side * 0.22, 1.755, 1.11], black, taxiDetails, 0.006);
    box('Шов потолочной обивки', [0.012, 0.004, 2.5], [side * 0.72, 1.814, 0.12], seatLeather, taxiDetails);
  }
  for (const side of [-1, 1]) {
    const seatPanel = roundedBox('Фактурная центральная вставка спинки', [0.36, 0.40, 0.035], [side * 0.46, 0.91, 0.144], seatLeather, taxiDetails, 0.025);
    seatPanel.rotation.x = 0.10;
    for (const edge of [-1, 1]) {
      const paddedShoulder = roundedBox('Мягкое плечо переднего кресла', [0.14, 0.40, 0.23], [side * 0.46 + edge * 0.235, 0.99, 0.27], seatLeather, taxiDetails, 0.06);
      paddedShoulder.rotation.z = -edge * 0.12;
    }
  }
  for (const side of [-1, 1]) {
    roundedBox('Карман на спинке переднего сиденья', [0.33, 0.22, 0.035], [side * 0.46, 0.55, 0.12], seatLeather, taxiDetails, 0.018);
    box('Открытый край кармана кресла', [0.29, 0.02, 0.018], [side * 0.46, 0.67, 0.093], black, taxiDetails);
    for (const offset of [-0.14, 0.14]) box('Шов кармана кресла', [0.006, 0.19, 0.004], [side * 0.46 + offset, 0.56, 0.099], carPaint, taxiDetails);
  }
  roundedBox('Коробка салфеток в кармане кресла', [0.23, 0.09, 0.035], [0.46, 0.68, 0.10], roadPaint, taxiDetails, 0.008);
  box('Гнёзда зарядки для заднего пассажира', [0.11, 0.05, 0.012], [0, 0.31, 0.658], carPaint, taxiDetails);
  for (const x of [-0.026, 0.026]) box('Разъём USB в консоли', [0.028, 0.013, 0.007], [x, 0.31, 0.649], black, taxiDetails);
  // MergeMeshes bakes world coordinates. Attach each group after merging
  // so the door hinge offset is applied only once, including on cloned taxis.
  for (const group of [taxiDetails, taxiDoorDetails]) {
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
  taxiDetails.parent = taxiVehicle;
  taxiDoorDetails.parent = taxiDoor;
  const streetLampPositions: Vector3[] = [];
  for (let z = -40; z < 220; z += 35) streetLampPositions.push(new Vector3(7.1, 5.8, z));
  for (let z = 267; z < 510; z += 35) streetLampPositions.push(new Vector3(-250.8, 5.8, z));
  const streetPoles: Mesh[] = [];
  const streetLamps: Mesh[] = [];
  for (const position of streetLampPositions) {
    streetPoles.push(cylinder('Опора ночного фонаря', 5.8, 0.13, [position.x, 2.9, position.z], silver, taxiRoute.city));
    streetPoles.push(box('Кронштейн фонаря', [0.9, 0.1, 0.1], [position.x - 0.4, 5.75, position.z], silver, taxiRoute.city));
    streetLamps.push(box('Светящийся уличный плафон', [0.55, 0.08, 0.35], [position.x - 0.7, 5.7, position.z], tailLight, taxiRoute.city));
  }
  for (const parts of [streetPoles, streetLamps]) {
    const merged = Mesh.MergeMeshes(parts, true, true);
    if (merged) { merged.parent = taxiRoute.city; merged.isPickable = false; }
  }
  const nearbyStreetLight = new PointLight('Свет ближайшего уличного фонаря', streetLampPositions[0].clone(), scene);
  nearbyStreetLight.parent = taxiRoute.city;
  nearbyStreetLight.diffuse = new Color3(1, 0.76, 0.44);
  nearbyStreetLight.intensity = 12;
  nearbyStreetLight.range = 25;
  nearbyStreetLight.renderPriority = 1;
  const driverReady = SceneLoader.ImportMeshAsync('', '/models/', 'driver.glb', scene).then(result => {
    const driver = new TransformNode('Алексей · водитель такси', scene);
    driver.parent = taxiVehicle;
    driver.position.copyFrom(driverOrigin);
    result.meshes[0].parent = driver;
    for (const mesh of result.meshes) {
      mesh.receiveShadows = true;
    }
    return driver;
  });
  const roomMeshes = home.getChildMeshes().filter(mesh => !mesh.isDescendantOf(apartmentExterior));
  for (const light of [lamp, roomLight, bounce]) light.includedOnlyMeshes = roomMeshes;
  const bagAnchor = new TransformNode('Сумка в квартире', scene);
  bagAnchor.parent = home;
  bagAnchor.position.set(0.4, 0.012, 2.8);
  const ready = Promise.all([
    taxiRoute.ready,
    driverReady,
    SceneLoader.ImportMeshAsync('', '/models/', 'home-bedding.glb', scene).then(result => {
      const root = result.meshes[0];
      root.parent = home;
      root.position.set(-1.9, 0, -0.65);
      for (const mesh of result.meshes) {
        mesh.receiveShadows = true;
        roomMeshes.push(mesh);
        lampShadows.addShadowCaster(mesh);
        windowShadows.addShadowCaster(mesh);
      }
    }),
    SceneLoader.ImportMeshAsync('', '/models/', 'luggage.glb', scene).then(result => {
      const root = result.meshes[0];
      root.parent = bagAnchor;
      for (const mesh of result.meshes) {
        mesh.metadata = { interaction: 'home-bag', label: 'Взять дорожную сумку' };
        mesh.receiveShadows = true;
        roomMeshes.push(mesh);
        lampShadows.addShadowCaster(mesh);
        windowShadows.addShadowCaster(mesh);
      }
    })
  ]).then(() => undefined);
  for (const mesh of home.getChildMeshes()) {
    mesh.receiveShadows = true;
    if (mesh.material !== glass && mesh !== lampShade && !mesh.isDescendantOf(apartmentExterior)) {
      lampShadows.addShadowCaster(mesh);
      windowShadows.addShadowCaster(mesh);
    }
  }
  for (const mesh of taxi.getChildMeshes()) mesh.receiveShadows = true;
  home.setEnabled(false);
  taxi.setEnabled(false);

  let wasInTaxi = false;
  let taxiBoardingStage: 'enter' | 'sit' | 'close' | 'none' = 'none';
  let bedsideLightTime = 0;
  let bedsideLightLevel = 0.9;
  let bedsideLightTarget = 0.88;

  return {
    home, apartmentExterior, courtyardSurfaces, roomMeshes, spill,
    taxi,
    taxiVehicle,
    taxiCity: taxiRoute.city,
    headlightSurfaces: taxiRoute.headlightSurfaces,
    setCoastStreet: taxiRoute.setCoastStreet,
    taxiSpeedKmh: taxiRoute.speedKmh,
    get isTaxiBoarding() { return taxiBoardingStage !== 'none'; },
    updateTaxiBoarding(snapshot: WorldSnapshot, seconds: number, camera: UniversalCamera) {
      if (snapshot.location !== 'taxi') {
        wasInTaxi = false;
        taxiBoardingStage = 'none';
        return;
      }
      if (!wasInTaxi && snapshot.taxiRideProgress === 0) {
        taxiBoardingStage = 'enter';
        taxiDoor.rotation.y = -0.9;
        camera.parent = taxiVehicle;
        camera.position.set(1.34, 1.56, taxiPassengerSeat.z);
        camera.rotation.set(0.06, -0.35, 0);
      }
      wasInTaxi = true;
      const step = Math.min(seconds, 0.1);
      if (taxiBoardingStage === 'enter') {
        camera.position.x = Math.max(0.55, camera.position.x - step * 0.72);
        camera.position.y = Math.max(1.27, camera.position.y - step * 0.32);
        if (camera.position.x === 0.55 && camera.position.y === 1.27) taxiBoardingStage = 'sit';
      } else if (taxiBoardingStage === 'sit') {
        camera.position.x = Math.max(taxiPassengerSeat.x, camera.position.x - step * 0.46);
        camera.position.y = Math.min(taxiPassengerSeat.y, camera.position.y + step * 0.30);
        camera.rotation.x = Math.max(0.03, camera.rotation.x - step * 0.08);
        camera.rotation.y = Math.min(0, camera.rotation.y + step * 0.7);
        if (camera.position.x === taxiPassengerSeat.x && camera.position.y === taxiPassengerSeat.y && camera.rotation.y === 0) taxiBoardingStage = 'close';
      } else if (taxiBoardingStage === 'close' && taxiDoor.rotation.y >= -0.01) {
        taxiDoor.rotation.y = 0;
        taxiBoardingStage = 'none';
      }
    },
    phoneScreen, updatePhoneClock,
    updateHomeLights(bedsideLampOn: boolean, seconds = 0) {
      bedsideLightTime += Math.min(seconds, 0.1);
      if (bedsideLightTime >= 6.7) {
        bedsideLightTime = 0;
        bedsideLightTarget = bedsideLightTarget < 0.9 ? 0.92 : 0.88;
      }
      const brightnessStep = Math.min(seconds, 0.1) * 0.009;
      bedsideLightLevel += Math.max(-brightnessStep, Math.min(brightnessStep, bedsideLightTarget - bedsideLightLevel));
      lamp.intensity = bedsideLampOn ? bedsideLightLevel * 4 : 0;
      spill.intensity = bedsideLampOn ? bedsideLightLevel * 2.6 : 0;
      // With the lamp off, let the eye pick up the window and its cool bounce.
      roomLight.intensity = bedsideLampOn ? 0.16 : 1.2;
      bounce.intensity = bedsideLampOn ? 0.19 : 0.093;
      if (bedsideLampOn) bounce.diffuse.set(1, 0.68, 0.42);
      else bounce.diffuse.set(0.46, 0.56, 0.72);
      lightSurface.emissiveColor.set(bedsideLampOn ? 1.0 : 0, bedsideLampOn ? 0.72 : 0, bedsideLampOn ? 0.38 : 0);
    },
    ready,
    driverReady,
    documents: [passportMesh, passportLabel, ticketMesh],
    pickup: { passportLabel, ticketMesh, bagAnchor },
    obstacles: [
      { left: -2.72, right: -1.08, near: -1.85, far: 0.5 },
      { left: -0.99, right: -0.41, near: -1.72, far: -1.14 },
      { left: 0.9, right: 2.7, near: -3.03, far: -2.37 },
      { left: -1.9, right: -0.5, near: 3.04, far: 3.4 }
    ],
    updateTaxi(seconds: number, snapshot: WorldSnapshot) {
      const { taxiRideProgress: rideProgress, taxiDoorOpen, taxiCabinLightOn: cabinLightOn, goingToBeach } = snapshot;
      const distance = taxiRoute.update(rideProgress, goingToBeach);
      for (const axle of roadWheels) axle.rotation.x = distance / 0.32;
      taxiCabinLight.intensity = cabinLightOn ? 2.25 : 0;
      const glow = taxiCabinLight.intensity / 2.25;
      taxiGlass.emissiveColor.set(0.9 * glow, 0.55 * glow, 0.25 * glow);
      let nearestLamp = streetLampPositions[0];
      let nearestDistance = Infinity;
      for (const position of streetLampPositions) {
        const distance = Vector3.DistanceSquared(position, taxiVehicle.position);
        if (distance < nearestDistance) { nearestDistance = distance; nearestLamp = position; }
      }
      nearbyStreetLight.position.copyFrom(nearestLamp);
      nearbyStreetLight.position.x -= 0.7;
      nearbyStreetLight.position.y = 5.55;
      const doorTarget = taxiBoardingStage === 'enter' || taxiBoardingStage === 'sit' || taxiDoorOpen ? -0.9 : 0;
      taxiDoor.rotation.y += Math.max(-seconds * 2.2, Math.min(seconds * 2.2, doorTarget - taxiDoor.rotation.y));
      const remaining = snapshot.taxiRemainingSeconds;
      const status = taxiRoute.status();
      const displayState = `${remaining}:${status}:${goingToBeach}`;
      if (displayState === lastNavigationState) return;
      lastNavigationState = displayState;
      drawInstruments(taxiRoute.speedKmh());
      const context = navigationTexture.getContext() as CanvasRenderingContext2D;
      context.fillStyle = '#102b34';
      context.fillRect(0, 0, 768, 384);
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillStyle = '#b7ddd3';
      context.font = '52px sans-serif';
      context.fillText(goingToBeach ? 'МАРШРУТ' : 'ВОКЗАЛ', 384, 66);
      context.fillStyle = '#f0ead9';
      context.font = '78px sans-serif';
      const minutes = Math.floor(remaining / 60).toString().padStart(2, '0');
      const secondsLabel = (remaining % 60).toString().padStart(2, '0');
      context.fillText(remaining ? `Ехать ещё ${minutes}:${secondsLabel}` : 'ПРИЕХАЛИ', 384, 170);
      context.font = '35px sans-serif';
      context.fillStyle = '#a4bab7';
      if (remaining && !goingToBeach) context.fillText(status, 384, 260);
      navigationTexture.update();
    }
  };
}
