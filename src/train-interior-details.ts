import { mugHandle } from './mug-handle';
import { Color3, Mesh, MeshBuilder, PBRMaterial, Scene, Texture, TransformNode, Vector3 } from '@babylonjs/core';
import type { createBuilders } from './world-builders';

type Builders = ReturnType<typeof createBuilders>;

export function createTrainInteriorDetails(scene: Scene, train: TransformNode, b: Builders, panels: PBRMaterial) {
  const cotton = b.white.clone('Мягкий хлопок постели в купе');
  cotton.albedoColor = Color3.FromHexString('#e4dfd2').toLinearSpace();
  cotton.roughness = 1;
  cotton.specularIntensity = 0.22;
  const blanket = b.material('Шерстяной плед с мягким ворсом', '#686255', 0.98);
  blanket.bumpTexture = new Texture('/textures/linen-normal.jpg', scene);
  blanket.bumpTexture.gammaSpace = false;
  blanket.bumpTexture.level = 0.18;
  blanket.sheen.isEnabled = true;
  blanket.sheen.intensity = 0.25;
  const underside = panels.clone('Кремовая формованная оболочка верхней полки');
  underside.albedoColor = Color3.FromHexString('#c3b99f').toLinearSpace();
  underside.roughness = 0.53;
  const panelInset = panels.clone('Съёмные внутренние панели купе');
  panelInset.albedoColor = Color3.FromHexString('#c2baa8').toLinearSpace();
  panelInset.roughness = 0.72;

  function finish(mesh: Mesh, surface: PBRMaterial, parent = train) {
    mesh.material = surface;
    mesh.parent = parent;
    mesh.isPickable = false;
    mesh.receiveShadows = true;
    return mesh;
  }

  // Local offsets are measured from the centre of the tabletop. Keep the
  // parts directly on the carriage so the normal material batches include them.
  function passengerTable(center: number, layout: 'mug' | 'journal' | 'flask' | 'fruit' | 'reading' | 'pair') {
    const top = 0.8425;
    function place(mesh: Mesh, surface: PBRMaterial, x: number, z: number, yaw = 0) {
      const dx = mesh.position.x, dz = mesh.position.z;
      mesh.position.x = -1.20 + x + dx * Math.cos(yaw) + dz * Math.sin(yaw);
      mesh.position.z = center + z + dz * Math.cos(yaw) - dx * Math.sin(yaw);
      mesh.position.y += top;
      mesh.rotation.y += yaw;
      return finish(mesh, surface);
    }
    function mug(x: number, z: number, yaw: number, glaze: PBRMaterial) {
      const shape = [[0, 0], [0.033, 0], [0.041, 0.09], [0.041, 0.094], [0.037, 0.094],
        [0.030, 0.009], [0, 0.009]].map(([radius, y]) => new Vector3(radius, y, 0));
      place(MeshBuilder.CreateLathe('Керамическая кружка пассажира', {
        shape, tessellation: 24, sideOrientation: Mesh.DOUBLESIDE
      }, scene), glaze, x, z, yaw);
      place(mugHandle(scene, 0.033), glaze, x, z, yaw);
    }
    function journal(x: number, z: number, yaw: number, cover: PBRMaterial) {
      for (const y of [0.001, 0.021]) {
        place(b.box('Обложка блокнота', 0.20, 0.002, 0.14, 0, y, 0, cover), cover, x, z, yaw);
      }
      place(b.box('Страницы блокнота', 0.195, 0.018, 0.136, 0, 0.011, 0, b.white), b.white, x, z, yaw);
      place(b.box('Корешок блокнота', 0.20, 0.018, 0.003, 0, 0.011, -0.0685, cover), cover, x, z, yaw);
      place(b.box('Резинка блокнота', 0.201, 0.001, 0.006, 0, 0.0225, 0.047, b.rubber), b.rubber, x, z, yaw);
    }
    switch (layout) {
      case 'mug':
        mug(-0.18, 0.19, 0.43, b.cream);
        break;
      case 'journal':
        journal(0.13, -0.13, -0.32, b.blueLight);
        break;
      case 'flask':
        place(b.cylinder('Стальной термос', 0.085, 0.235, 0, 0.1175, 0, b.chrome, 24), b.chrome, -0.19, -0.16);
        place(b.cylinder('Крышка термоса', 0.082, 0.05, 0, 0.26, 0, b.rubber, 24), b.rubber, -0.19, -0.16);
        mug(0.09, -0.05, 2.52, b.blueLight);
        break;
      case 'fruit':
        for (const [x, z] of [[-0.10, 0.12], [-0.01, 0.07]]) {
          const apple = place(MeshBuilder.CreateSphere('Яблоко', { diameter: 0.079, segments: 12 }, scene), b.red, x, z);
          apple.scaling.y = 0.92;
          apple.position.y += 0.036;
          place(b.cylinder('Черенок яблока', 0.003, 0.013, 0, 0.077, 0, b.darkWood, 6), b.darkWood, x, z);
        }
        break;
      case 'reading':
        journal(-0.08, 0.14, 0.58, b.darkWood);
        mug(0.17, -0.15, -1.14, b.cream);
        break;
      case 'pair':
        mug(0.07, 0.17, -1.32, b.blueLight);
        mug(-0.09, -0.20, 1.89, b.cream);
        break;
    }
  }

  function contour(halfWidth: number, halfHeight: number, radius: number, x: number, center: number, topExtension = 0) {
    const path: Vector3[] = [];
    for (const corner of [
      { z: halfWidth - radius, y: halfHeight - radius, angle: 0 },
      { z: halfWidth - radius, y: -halfHeight + radius, angle: 90 },
      { z: -halfWidth + radius, y: -halfHeight + radius, angle: 180 },
      { z: -halfWidth + radius, y: halfHeight - radius, angle: 270 }
    ]) {
      for (let step = 0; step <= 8; step++) {
        const angle = (corner.angle + step * 90 / 8) * Math.PI / 180;
        path.push(new Vector3(x, 1.45 + topExtension / 2 + corner.y + Math.cos(angle) * radius, center + corner.z + Math.sin(angle) * radius));
      }
    }
    path.push(path[0].clone());
    return path;
  }

  function windowFrame(center: number, metal: PBRMaterial) {
    const contours = [
      contour(1.00, 0.84, 0.17, -1.657, center, 0.30),
      contour(0.97, 0.81, 0.16, -1.59, center, 0.30),
      contour(0.90, 0.74, 0.13, -1.56, center, 0.30),
      contour(0.85, 0.70, 0.12, -1.63, center, 0.30)
    ];
    finish(MeshBuilder.CreateRibbon('Формованный внутренний откос окна купе', { pathArray: contours, sideOrientation: Mesh.DOUBLESIDE }, scene), panels);
    finish(MeshBuilder.CreateTube('Наружный стык оконного откоса', { path: contours[0], radius: 0.006, tessellation: 6 }, scene), b.trim);
    finish(MeshBuilder.CreateTube('Внутренний алюминиевый профиль стеклопакета', { path: contours[3], radius: 0.021, tessellation: 10 }, scene), metal);
    finish(MeshBuilder.CreateTube('Внутренний резиновый кант окна купе', { path: contour(0.824, 0.674, 0.105, -1.608, center, 0.30), radius: 0.012, tessellation: 8 }, scene), b.rubber);
    finish(b.roundedBox('Переплёт верхней форточки купе', 0.045, 0.033, 1.63, 0.008, -1.60, 1.82, center, metal), metal);
    for (const edge of [-1, 1]) {
      finish(b.roundedBox('Поворотная ручка форточки купе', 0.034, 0.075, 0.042, 0.009, -1.567, 1.89, center + edge * 0.69, b.trim), b.trim);
    }
    finish(b.roundedBox('Рамка приточной решётки над окном', 0.045, 0.16, 0.58, 0.012, -1.64, 2.48, center, panels), panels);
    finish(b.box('Глубина приточной решётки', 0.008, 0.11, 0.50, -1.614, 2.48, center, b.rubber), b.rubber);
    for (const y of [2.44, 2.48, 2.52]) finish(b.box('Ламель приточной решётки купе', 0.016, 0.012, 0.50, -1.605, y, center, b.trim), b.trim);
  }

  function upperBerth(center: number, edge: number, offset: number, depth: number, height: number, madeBed: boolean) {
    const berthZ = center + edge * offset;
    finish(b.roundedBox('Формованный нижний кожух верхней полки', 2.10, 0.07, depth + 0.015, 0.028, -0.58, height - 0.033, berthZ, underside), underside);
    finish(b.roundedBox('Закруглённый внутренний борт верхней полки', 2.10, 0.15, 0.055, 0.022, -0.58, height + 0.035, berthZ - edge * (depth / 2 - 0.014), underside), underside);
    const railZ = berthZ - edge * (depth / 2 - 0.025);
    const rail = [
      new Vector3(-1.36, height + 0.11, railZ),
      new Vector3(-1.36, height + 0.27, railZ),
      new Vector3(-1.34, height + 0.30, railZ),
      new Vector3(-1.30, height + 0.31, railZ),
      new Vector3(-0.38, height + 0.31, railZ),
      new Vector3(-0.34, height + 0.30, railZ),
      new Vector3(-0.32, height + 0.27, railZ),
      new Vector3(-0.32, height + 0.11, railZ)
    ];
    finish(MeshBuilder.CreateTube('Невысокое ограждение верхней полки', { path: rail, radius: 0.014, tessellation: 10 }, scene), b.chrome);
    for (const x of [-1.36, -0.32]) {
      finish(b.roundedBox('Опора ограждения верхней полки', 0.075, 0.028, 0.055, 0.008, x, height + 0.105, railZ, b.trim), b.trim);
    }
    if (madeBed) {
      const rows: Vector3[][] = [];
      for (let row = 0; row <= 14; row++) {
        const across = row / 14;
        const points: Vector3[] = [];
        for (let column = 0; column <= 32; column++) {
          const along = column / 32;
          const crease = across - 0.25 - along * 0.4;
          const heightOfFold = Math.exp(-crease * crease / 0.004) * Math.sin(along * Math.PI) * 0.018;
          points.push(new Vector3(-1.58 + along * 2, height + 0.184 + heightOfFold, berthZ + (across - 0.5) * (depth - 0.07)));
        }
        rows.push(points);
      }
      finish(MeshBuilder.CreateRibbon('Заправленная простыня верхней полки', { pathArray: rows, sideOrientation: Mesh.DOUBLESIDE }, scene), cotton);
    }
  }

  function wallPanel(center: number, edge: number, offset: number) {
    finish(b.roundedBox('Объёмная съёмная панель над спинкой', 1.94, 0.58, 0.014, 0.012, -0.58, 1.39, center + edge * (offset - 0.054), panelInset), panelInset);
    finish(b.roundedBox('Нижний торец стеновой панели', 1.94, 0.018, 0.018, 0.004, -0.58, 1.09, center + edge * (offset - 0.061), b.trim), b.trim);
    if (edge === 1) {
      const back = center + offset - 0.075;
      const front = back - 0.085;
      const frame = [new Vector3(-0.96, 2.43, back), new Vector3(-0.96, 2.19, front), new Vector3(-0.22, 2.19, front), new Vector3(-0.22, 2.43, back)];
      finish(MeshBuilder.CreateTube('Рамка сетчатого кармана верхнего места', { path: frame, radius: 0.009, tessellation: 6 }, scene), b.trim);
      for (let column = 0; column < 6; column++) {
        const x = -0.94 + column * 0.14;
        const thread = [new Vector3(x, 2.43, back), new Vector3(x + 0.035, 2.31, front), new Vector3(x, 2.19, front)];
        finish(MeshBuilder.CreateTube('Вертикальный шнур верхней багажной сетки', { path: thread, radius: 0.002, tessellation: 4 }, scene), b.rubber);
      }
      for (const y of [2.23, 2.31, 2.39]) {
        const thread = [new Vector3(-0.96, y, back - 0.02), new Vector3(-0.59, y - 0.012, front), new Vector3(-0.22, y, back - 0.02)];
        finish(MeshBuilder.CreateTube('Поперечный шнур верхней багажной сетки', { path: thread, radius: 0.002, tessellation: 4 }, scene), b.rubber);
      }
    }
  }

  function dressBerth(parent: TransformNode, berthZ: number, edge: number) {
    const rows: Vector3[][] = [];
    const folds = edge > 0
      ? [[0.19, 0.28, 0.026, 0.040], [0.71, -0.28, 0.023, 0.036], [0.42, 0.21, 0.016, 0.032]]
      : [[0.27, 0.33, 0.018, 0.045], [0.82, -0.37, 0.030, 0.038], [0.49, -0.14, 0.020, 0.033]];
    for (let row = 0; row <= 28; row++) {
      const across = row / 28;
      const points: Vector3[] = [];
      for (let column = 0; column <= 56; column++) {
        const along = column / 56;
        let y = 0.650;
        for (const [start, slope, height, spread] of folds) {
          const distance = across - start - along * slope;
          y += height * Math.exp(-distance * distance / (spread * spread)) * Math.sin(Math.PI * along);
        }
        y += Math.sin(along * 19 + across * 11 + edge) * 0.0025;
        y += Math.cos(along * 8 - across * 17) * 0.0015;
        if (across > 0.90) y -= (across - 0.90) * 1.1;
        points.push(new Vector3(-1.60 + along * 2.04, y, berthZ + edge * (0.345 - across * 0.77)));
      }
      rows.push(points);
    }
    const sheet = finish(MeshBuilder.CreateRibbon('Простыня с крупными мягкими заломами', { pathArray: rows, sideOrientation: Mesh.DOUBLESIDE }, scene), cotton, parent);
    const vertices = sheet.getVerticesData('position')!;
    const uvs: number[] = [];
    for (let index = 0; index < vertices.length; index += 3) uvs.push(vertices[index] * 2, vertices[index + 2] * 2);
    sheet.setVerticesData('uv', uvs);
    const hem = rows[rows.length - 1].map(point => point.add(new Vector3(0, 0.002, 0)));
    finish(MeshBuilder.CreateTube('Подогнутый край хлопковой простыни', { path: hem, radius: 0.0025, tessellation: 6 }, scene), cotton, parent);
    const blanketRows: Vector3[][] = [];
    for (let row = 0; row <= 18; row++) {
      const across = row / 18;
      const points: Vector3[] = [];
      for (let column = 0; column <= 24; column++) {
        const along = column / 24;
        const fold = Math.exp(-Math.pow((along - 0.12) / 0.09, 2)) * 0.022;
        const sag = Math.sin(across * Math.PI) * 0.009;
        points.push(new Vector3(-0.27 + along * 0.68, 0.704 + fold + sag + Math.sin(across * 18 + along * 7) * 0.003, berthZ + (across - 0.5) * 0.66));
      }
      blanketRows.push(points);
    }
    const foldedBlanket = finish(MeshBuilder.CreateRibbon('Мягкий отворот шерстяного пледа', { pathArray: blanketRows, sideOrientation: Mesh.DOUBLESIDE }, scene), blanket, parent);
    const blanketVertices = foldedBlanket.getVerticesData('position')!;
    const blanketUVs: number[] = [];
    for (let index = 0; index < blanketVertices.length; index += 3) blanketUVs.push(blanketVertices[index] * 2.5, blanketVertices[index + 2] * 2.5);
    foldedBlanket.setVerticesData('uv', blanketUVs);
    for (const border of [blanketRows[0], blanketRows[blanketRows.length - 1]]) {
      finish(MeshBuilder.CreateTube('Мягкий кант дорожного пледа', { path: border, radius: 0.004, tessellation: 6 }, scene), blanket, parent);
    }
  }

  function woodGrain(mesh: Mesh) {
    const positions = mesh.getVerticesData('position')!;
    const normals = mesh.getVerticesData('normal')!;
    const uvs: number[] = [];
    for (let index = 0; index < positions.length; index += 3) {
      if (Math.abs(normals[index + 1]) > 0.5) uvs.push(positions[index + 2] * 1.5, positions[index] * 1.5);
      else if (Math.abs(normals[index]) > 0.5) uvs.push(positions[index + 2] * 1.5, positions[index + 1] * 1.5);
      else uvs.push(positions[index + 1] * 1.5, positions[index] * 1.5);
    }
    mesh.setVerticesData('uv', uvs);
    return mesh;
  }

  return { cotton, blanket, passengerTable, windowFrame, upperBerth, wallPanel, dressBerth, woodGrain };
}
