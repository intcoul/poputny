import { stationTrack } from './station-walk.ts';
import { Color3, DynamicTexture, Mesh, MeshBuilder, PBRMaterial, Scene, StandardMaterial, Texture, TransformNode, VertexData } from '@babylonjs/core';
import { STOPS, TIMES } from './content';
import type { WorldSnapshot } from './world-contract';

export function createStationBoard(scene: Scene, station: TransformNode) {
  const mesh = new TransformNode('Электронное табло отправлений', scene);
  mesh.parent = station;
  mesh.position.set(10, 2.25, -14.9);
  mesh.metadata = { interaction: 'board', label: 'Табло отправлений' };

  function material(name: string, color: string, roughness: number, metallic = 0) {
    const surface = new PBRMaterial(name, scene);
    surface.albedoColor = Color3.FromHexString(color).toLinearSpace();
    surface.roughness = roughness;
    surface.metallic = metallic;
    return surface;
  }

  function attach(part: Mesh, surface: PBRMaterial | StandardMaterial) {
    part.parent = mesh;
    part.material = surface;
    part.receiveShadows = true;
    part.metadata = mesh.metadata;
    return part;
  }

  function box(name: string, width: number, height: number, depth: number, x: number, y: number, z: number, surface: PBRMaterial) {
    const part = attach(MeshBuilder.CreateBox(name, { width, height, depth }, scene), surface);
    part.position.set(x, y, z);
    return part;
  }

  const housing = material('Матовая порошковая краска табло', '#202527', 0.76, 0.55);
  const rubber = material('Уплотнитель экрана табло', '#0c1011', 0.97);
  const steel = material('Крепёж корпуса табло', '#777e7e', 0.47, 0.9);
  const positions: number[] = [];
  const indices: number[] = [];
  const rings = [[1.375, 0.725, 0.085], [1.375, 0.725, -0.065], [1.355, 0.705, -0.085], [1.265, 0.615, -0.085], [1.25, 0.60, -0.065]];
  for (const [halfWidth, halfHeight, z] of rings) {
    positions.push(-halfWidth, -halfHeight, z, halfWidth, -halfHeight, z, halfWidth, halfHeight, z, -halfWidth, halfHeight, z);
  }
  for (let ring = 0; ring < rings.length - 1; ring++) {
    for (let side = 0; side < 4; side++) {
      const corner = ring * 4 + side;
      const next = ring * 4 + (side + 1) % 4;
      indices.push(corner, next, corner + 4, next, next + 4, corner + 4);
    }
  }
  const normals: number[] = [];
  VertexData.ComputeNormals(positions, indices, normals);
  const bezel = attach(new Mesh('Стальной корпус с фаской', scene), housing);
  const geometry = new VertexData();
  geometry.positions = positions;
  geometry.indices = indices;
  geometry.normals = normals;
  geometry.applyToMesh(bezel);
  bezel.convertToFlatShadedMesh();
  box('Задняя панель табло', 2.71, 1.41, 0.025, 0, 0, 0.077, housing);
  box('Чёрное основание экрана', 2.51, 1.21, 0.016, 0, 0, -0.052, rubber);
  for (const x of [-0.9, 0.9]) {
    box('Задняя монтажная скоба', 0.18, 0.30, 0.11, x, -0.48, 0.12, housing);
    box('Монтажная пластина стойки', 0.23, 0.035, 0.20, x, -0.72, 0.06, steel);
  }
  for (const x of [-1.322, 1.322]) {
    for (const y of [-0.672, 0.672]) {
      const screw = attach(MeshBuilder.CreateCylinder('Винт рамки табло', { height: 0.006, diameter: 0.016, tessellation: 16 }, scene), steel);
      screw.position.set(x, y, -0.087);
      screw.rotation.x = Math.PI / 2;
      box('Шлиц крепёжного винта', 0.010, 0.0015, 0.001, x, y, -0.091, rubber);
    }
  }

  const texture = new DynamicTexture('Пиксельная матрица вокзального табло', { width: 1536, height: 736 }, scene, false, Texture.BILINEAR_SAMPLINGMODE);
  texture.anisotropicFilteringLevel = 4;
  texture.level = 0.92;
  const screen = new StandardMaterial('Свечение информационной матрицы', scene);
  screen.disableLighting = true;
  screen.diffuseColor = Color3.Black();
  screen.emissiveColor = Color3.Black();
  screen.specularColor = Color3.Black();
  screen.emissiveTexture = texture;
  const display = attach(MeshBuilder.CreatePlane('Строки отправления поездов', { width: 2.49, height: 1.193 }, scene), screen);
  display.position.z = -0.068;
  display.receiveShadows = false;

  const glass = material('Антибликовое стекло табло', '#283335', 0.48);
  glass.alpha = 0.035;
  glass.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
  const cover = attach(MeshBuilder.CreatePlane('Защитное стекло экрана', { width: 2.50, height: 1.20 }, scene), glass);
  cover.position.z = -0.073;
  cover.isPickable = false;
  cover.receiveShadows = false;

  const context = texture.getContext() as unknown as CanvasRenderingContext2D;
  context.fillStyle = '#080c0c';
  context.fillRect(0, 0, 1536, 736);
  texture.update();
  let lastDisplay = '';

  function time(minute: number) {
    return `${Math.floor(minute / 60) % 24}`.padStart(2, '0') + ':' + `${Math.floor(minute) % 60}`.padStart(2, '0');
  }

  function text(value: string, x: number, y: number, size: number, color = '#efc47e', align: CanvasTextAlign = 'left') {
    context.font = `500 ${size}px Menlo, Consolas, monospace`;
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function update(snapshot: WorldSnapshot) {
    const stop = STOPS.find(candidate => candidate.name === snapshot.stationName) ?? STOPS[0];
    const terminal = stop.id === 'belogorye';
    const departed = snapshot.location === 'station' && snapshot.phase === 'travel';
    const status = terminal ? 'ПРИБЫЛ · КОНЕЧНАЯ СТАНЦИЯ' : departed ? 'ПОЕЗД ОТПРАВИЛСЯ' : stop.id === 'lesnogorsk' && snapshot.minute < TIMES.boarding ? `ПОСАДКА С ${time(TIMES.boarding)}` : stop.departure - snapshot.minute <= 5 ? 'ЗАВЕРШЕНИЕ ПОСАДКИ' : 'ИДЁТ ПОСАДКА';
    const displayKey = `${Math.floor(snapshot.minute)}:${stop.id}:${status}`;
    if (displayKey === lastDisplay) return;
    lastDisplay = displayKey;
    context.fillStyle = '#080c0c';
    context.fillRect(0, 0, 1536, 736);
    context.textBaseline = 'middle';
    text(stop.name.toUpperCase(), 48, 38, 25, '#a8b7b2');
    text(terminal ? 'ПРИБЫТИЕ' : 'ОТПРАВЛЕНИЕ', 48, 95, 46, '#e2e4ce');
    text('СЕЙЧАС', 1488, 34, 20, '#a8b7b2', 'right');
    text(time(snapshot.minute), 1488, 94, 65, '#efc47e', 'right');

    context.strokeStyle = '#35443f';
    context.lineWidth = 2;
    for (const y of [139, 205, 376, 491, 606]) {
      context.beginPath();
      context.moveTo(42, y);
      context.lineTo(1494, y);
      context.stroke();
    }
    context.strokeStyle = '#26332f';
    for (const x of [221, 1037, 1332]) {
      context.beginPath();
      context.moveTo(x, 151);
      context.lineTo(x, 606);
      context.stroke();
    }
    text('ПОЕЗД', 51, 174, 25, '#b9c3b8');
    text('НАЗНАЧЕНИЕ', 259, 174, 25, '#b9c3b8');
    text('ВРЕМЯ', 1184, 174, 25, '#b9c3b8', 'center');
    text('ПУТЬ', 1414, 174, 25, '#b9c3b8', 'center');
    text('028', 50, 268, 66);
    text('БЕЛОГОРЬЕ', 259, 268, 64);
    text(time(terminal ? stop.arrival : stop.departure), 1184, 268, 64, '#efc47e', 'center');
    text(String(stationTrack(stop.name)), 1414, 268, 67, '#efc47e', 'center');
    text('ПАССАЖИРСКИЙ', 51, 327, 18, '#9baaa3');
    text(status, 259, 327, 27, departed ? '#e1aa6f' : '#becbb7');
    text(terminal ? 'ВЫХОД К ГОРОДУ' : departed ? 'ОБРАТИТЕСЬ К ДЕЖУРНОМУ ПО СТАНЦИИ' : 'ЛЕСНОГОРСК — БЕЛОГОРЬЕ', 48, 668, 29, '#c4cdbb');
    context.fillStyle = 'rgba(0, 0, 0, 0.15)';
    for (let x = 0; x < 1536; x += 4) context.fillRect(x, 0, 1, 736);
    for (let y = 0; y < 736; y += 4) context.fillRect(0, y, 1536, 1);
    texture.update();
  }

  return { mesh, update };
}
