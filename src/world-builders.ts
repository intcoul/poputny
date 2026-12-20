import { AbstractMesh, Color3, DynamicTexture, Mesh, MeshBuilder, PBRMaterial, Scene, StandardMaterial, TransformNode, Vector3, VertexData, Texture } from '@babylonjs/core';

export type Obstacle = { left: number; right: number; near: number; far: number };
export type Person = { root: TransformNode; leftArm: TransformNode; rightArm: TransformNode; leftLeg: TransformNode; rightLeg: TransformNode; heading: number; destination: Vector3; walking: boolean; stride: number; pause: number; home: Vector3 };

export function createBuilders(scene: Scene) {
  const colors = new Map<string, PBRMaterial>();
  const walls: Obstacle[] = [];
  const stationWalls: Obstacle[] = [];
  let group: TransformNode | null = null;
  let obstacleGroup = walls;

  function material(name: string, hex: string, roughness = 0.8, metallic = 0) {
    if (colors.has(name)) return colors.get(name)!;
    const result = new PBRMaterial(name, scene);
    result.albedoColor = Color3.FromHexString(hex).toLinearSpace();
    result.roughness = roughness;
    result.metallic = metallic;
    colors.set(name, result);
    return result;
  }

  const cream = material('Тёплая слоновая кость', '#dad8cc', 0.62);
  const trim = material('Окрашенный металл', '#777d7b', 0.32, 0.45);
  const wood = material('Дубовые панели', '#827060', 0.5);
  const darkWood = material('Тёмное дерево', '#604733', 0.65);
  const blue = material('Синий велюр', '#183441', 0.82);
  blue.sheen.isEnabled = true;
  blue.sheen.intensity = 0.35;
  blue.sheen.color = new Color3(0.20, 0.28, 0.32);
  const blueLight = material('Швы велюра', '#263e49', 0.55);
  const floor = material('Линолеум', '#424d4b', 0.65);
  const white = material('Хлопковое бельё', '#deddd4', 0.91);
  white.sheen.isEnabled = true; white.sheen.intensity = 0.2;
  const chrome = material('Матовый хром', '#b2bab4', 0.42, 0.7);
  chrome.environmentIntensity = 0.38;
  const red = material('Железнодорожный красный', '#a72c32');
  const rubber = material('Резина', '#252c2b');
  const glass = material('Оконное стекло', '#dce5e8', 0.08, 0.03);
  glass.alpha = 0.025;
  glass.environmentIntensity = 0.45;
  glass.backFaceCulling = false;
  const lamp = material('Лампы', '#fff0c3', 0.35);
  lamp.emissiveColor = new Color3(0.70, 0.61, 0.45);

  function mappedMaterial(target: PBRMaterial, prefix: string, color: Color3, withColor = true, normalLevel = 0.45) {
    if (withColor) target.albedoTexture = new Texture(`/textures/${prefix}-albedo.jpg`, scene);
    const normal = new Texture(`/textures/${prefix}-normal.jpg`, scene);
    normal.gammaSpace = false; normal.level = normalLevel;
    target.bumpTexture = normal;
    const roughness = new Texture(`/textures/${prefix}-roughness.jpg`, scene);
    roughness.gammaSpace = false;
    target.metallicTexture = roughness;
    target.useRoughnessFromMetallicTextureAlpha = false;
    target.useRoughnessFromMetallicTextureGreen = true;
    target.useMetallnessFromMetallicTextureBlue = false;
    target.albedoColor = color;
  }
  mappedMaterial(blue, 'fabric', new Color3(0.64, 0.74, 0.79), true, 0.4);
  mappedMaterial(wood, 'wood', new Color3(0.90, 0.87, 0.81), true, 0.25);
  wood.clearCoat.isEnabled = true; wood.clearCoat.intensity = 0.22; wood.clearCoat.roughness = 0.38;
  mappedMaterial(floor, 'floor', new Color3(0.54, 0.59, 0.57), true, 0.3);
  mappedMaterial(cream, 'wall', new Color3(0.64, 0.65, 0.62), false, 0.16);
  mappedMaterial(white, 'linen', new Color3(0.80, 0.81, 0.78), false, 0.12);
  white.specularIntensity = 0.3;
  mappedMaterial(chrome, 'metal', new Color3(0.70, 0.74, 0.75), false, 0.15);
  for (const surface of [blue, wood, floor, white]) surface.roughness = 1;

  function textureDensity(surface: PBRMaterial) {
    if (surface.bumpTexture === blue.bumpTexture || surface === white) return 2;
    if (surface === floor) return 0.6;
    if (surface === wood) return 1;
    return 0;
  }

  function interactive(mesh: AbstractMesh, id?: string, label?: string) {
    if (id) mesh.metadata = { interaction: id, label: label || id };
    return mesh;
  }

  function box(name: string, width: number, height: number, depth: number, x: number, y: number, z: number, surface: PBRMaterial, solid = false, id?: string, label?: string) {
    const mesh = MeshBuilder.CreateBox(name, { width, height, depth }, scene);
    const density = textureDensity(surface);
    if (density) {
      const positions = mesh.getVerticesData('position')!;
      const normals = mesh.getVerticesData('normal')!;
      const uvs: number[] = [];
      for (let vertex = 0; vertex < positions.length; vertex += 3) {
        const x = positions[vertex] + width / 2;
        const y = positions[vertex + 1] + height / 2;
        const z = positions[vertex + 2] + depth / 2;
        if (Math.abs(normals[vertex]) > 0.5) uvs.push(z * density, y * density);
        else if (Math.abs(normals[vertex + 1]) > 0.5) uvs.push(x * density, z * density);
        else uvs.push(x * density, y * density);
      }
      mesh.setVerticesData('uv', uvs);
    }
    mesh.position.set(x, y, z);
    mesh.material = surface;
    mesh.parent = group;
    mesh.receiveShadows = true;
    interactive(mesh, id, label);
    if (solid) obstacleGroup.push({ left: x - width / 2, right: x + width / 2, near: z - depth / 2, far: z + depth / 2 });
    return mesh;
  }


  function roundedBox(name: string, width: number, height: number, depth: number, radius: number, x: number, y: number, z: number, surface: PBRMaterial, solid = false, id?: string, label?: string) {
    const half = [width / 2, height / 2, depth / 2];
    const rounding = Math.min(radius, ...half) * 0.98;
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const density = textureDensity(surface);
    const axes = [
      [0, 1, 2, 1, 1], [0, 2, 1, -1, 1],
      [1, 2, 0, 1, 1], [1, 0, 2, -1, 1],
      [2, 0, 1, 1, 1], [2, 1, 0, -1, 1]
    ];
    function coordinates(size: number) {
      const result: number[] = [];
      for (let i = 0; i <= 4; i++) result.push(-size + rounding * i / 4);
      for (let i = 0; i <= 4; i++) result.push(size - rounding + rounding * i / 4);
      return result;
    }
    for (const [axis, uAxis, vAxis, direction] of axes) {
      const horizontal = coordinates(half[uAxis]);
      const vertical = coordinates(half[vAxis]);
      const start = positions.length / 3;
      for (const v of vertical) {
        for (const u of horizontal) {
          const point = [0, 0, 0];
          point[axis] = half[axis] * direction;
          point[uAxis] = u;
          point[vAxis] = v;
          const center = point.map((value, index) => Math.max(-half[index] + rounding, Math.min(half[index] - rounding, value)));
          const normal = new Vector3(point[0] - center[0], point[1] - center[1], point[2] - center[2]).normalize();
          positions.push(center[0] + normal.x * rounding, center[1] + normal.y * rounding, center[2] + normal.z * rounding);
          normals.push(normal.x, normal.y, normal.z);
          uvs.push((u + half[uAxis]) * (density || 1 / (2 * half[uAxis])), (v + half[vAxis]) * (density || 1 / (2 * half[vAxis])));
        }
      }
      for (let row = 0; row < vertical.length - 1; row++) {
        for (let column = 0; column < horizontal.length - 1; column++) {
          const first = start + row * horizontal.length + column;
          indices.push(first, first + horizontal.length, first + 1, first + 1, first + horizontal.length, first + horizontal.length + 1);
        }
      }
    }
    const mesh = new Mesh(name, scene);
    const geometry = new VertexData();
    geometry.positions = positions; geometry.indices = indices; geometry.normals = normals; geometry.uvs = uvs;
    geometry.applyToMesh(mesh);
    mesh.position.set(x, y, z); mesh.parent = group; mesh.material = surface; mesh.receiveShadows = true;
    interactive(mesh, id, label);
    if (solid) obstacleGroup.push({ left: x - width / 2, right: x + width / 2, near: z - depth / 2, far: z + depth / 2 });
    return mesh;
  }

  function piping(name: string, width: number, depth: number, x: number, y: number, z: number, surface: PBRMaterial) {
    const path = [new Vector3(x - width / 2, y, z - depth / 2), new Vector3(x + width / 2, y, z - depth / 2), new Vector3(x + width / 2, y, z + depth / 2), new Vector3(x - width / 2, y, z + depth / 2), new Vector3(x - width / 2, y, z - depth / 2)];
    const mesh = MeshBuilder.CreateTube(name, { path, radius: 0.006, tessellation: 8 }, scene);
    mesh.material = surface; mesh.parent = group; mesh.receiveShadows = true;
    return mesh;
  }

  function fabricSheet(name: string, width: number, depth: number, x: number, y: number, z: number, surface: PBRMaterial, drape = false) {
    const paths: Vector3[][] = [];
    for (let row = 0; row <= 24; row++) {
      const points: Vector3[] = [];
      for (let column = 0; column <= 56; column++) {
        const horizontal = column / 56;
        const vertical = row / 24;
        let height = Math.sin(horizontal * 27 + vertical * 7) * 0.0025 + Math.cos(vertical * 31 - horizontal * 14) * 0.0015;
        const crease = vertical - 0.22 - horizontal * 0.23;
        height += 0.009 * Math.exp(-crease * crease / 0.0018) * Math.sin(horizontal * Math.PI);
        if (drape && vertical > 0.84) height -= (vertical - 0.84) * 0.52;
        points.push(new Vector3(x + (horizontal - 0.5) * width, y + height, z + (vertical - 0.5) * depth));
      }
      paths.push(points);
    }
    const mesh = MeshBuilder.CreateRibbon(name, { pathArray: paths, sideOrientation: Mesh.DOUBLESIDE }, scene);
    const density = textureDensity(surface);
    if (density) {
      const positions = mesh.getVerticesData('position')!;
      const uvs: number[] = [];
      for (let vertex = 0; vertex < positions.length; vertex += 3) uvs.push((positions[vertex] - x + width / 2) * density, (positions[vertex + 2] - z + depth / 2) * density);
      mesh.setVerticesData('uv', uvs);
    }
    mesh.material = surface; mesh.parent = group; mesh.receiveShadows = true;
    return mesh;
  }

  function curtain(name: string, x: number, y: number, z: number, surface: PBRMaterial, mirrored = false) {
    const paths: Vector3[][] = [];
    for (let row = 0; row <= 22; row++) {
      const points: Vector3[] = [];
      const vertical = row / 22;
      for (let column = 0; column <= 30; column++) {
        const horizontal = column / 30;
        const fold = Math.sin(horizontal * Math.PI * 8) * 0.027;
        const spread = 0.22 + Math.abs(vertical - 0.54) * 0.22;
        points.push(new Vector3(x + fold, y + 0.59 - vertical * 1.18, z + (mirrored ? -1 : 1) * (horizontal - 0.5) * spread));
      }
      paths.push(points);
    }
    const mesh = MeshBuilder.CreateRibbon(name, { pathArray: paths, sideOrientation: Mesh.DOUBLESIDE }, scene);
    mesh.material = surface; mesh.parent = group; mesh.receiveShadows = true;
    return mesh;
  }

  function cylinder(name: string, diameter: number, height: number, x: number, y: number, z: number, surface: PBRMaterial, tessellation = 16, id?: string, label?: string) {
    const mesh = MeshBuilder.CreateCylinder(name, { diameter, height, tessellation }, scene);
    mesh.position.set(x, y, z);
    mesh.material = surface;
    mesh.parent = group;
    mesh.receiveShadows = true;
    interactive(mesh, id, label);
    return mesh;
  }

  function sphere(name: string, diameter: number, x: number, y: number, z: number, surface: PBRMaterial) {
    const mesh = MeshBuilder.CreateSphere(name, { diameter, segments: 12 }, scene);
    mesh.position.set(x, y, z);
    mesh.material = surface;
    mesh.parent = group;
    return mesh;
  }

  function sign(name: string, lines: string[], width: number, height: number, x: number, y: number, z: number, rotation = 0, background = '#193b43', foreground = '#f4ebcc', id?: string, label?: string, oneSided = true) {
    const texture = new DynamicTexture(name, { width: 1024, height: Math.max(128, Math.round(1024 * height / width)) }, scene, false);
    const context = texture.getContext() as unknown as CanvasRenderingContext2D;
    const size = texture.getSize();
    context.fillStyle = background;
    context.fillRect(0, 0, size.width, size.height);
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillStyle = foreground;
    lines.forEach((line, index) => {
      const fontSize = Math.min(size.height / (lines.length + 0.6), size.width / (line.length * 0.61 + 1));
      context.font = `500 ${fontSize}px Arial`;
      context.fillText(line, size.width / 2, size.height * (index + 0.5) / lines.length);
    });
    texture.update();
    const surface = new StandardMaterial(`${name} текст`, scene);
    surface.emissiveTexture = texture;
    surface.diffuseColor = Color3.Black();
    surface.emissiveColor = Color3.Black();
    surface.disableLighting = true;
    surface.backFaceCulling = oneSided;
    const mesh = MeshBuilder.CreatePlane(name, { width, height, sideOrientation: oneSided ? Mesh.FRONTSIDE : Mesh.DOUBLESIDE }, scene);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotation;
    mesh.parent = group;
    mesh.material = surface;
    interactive(mesh, id, label);
    return { mesh, texture, surface };
  }

  function person(name: string, x: number, z: number, shirtColor: string, trousersColor: string, id: string, sitting = false, female = false) {
    const oldGroup = group;
    const root = new TransformNode(name, scene);
    root.position.set(x, 0, z);
    root.parent = oldGroup;
    root.metadata = { interaction: id, label: `Поговорить · ${name}` };
    group = root;
    const shirt = material(`${name} одежда`, shirtColor);
    const trousers = material(`${name} брюки`, trousersColor);
    const skin = material(`${name} кожа`, female ? '#cda385' : '#c69a7c');
    const hair = material(`${name} волосы`, female ? '#593f2e' : '#4c4036');
    const eye = material('Глаза', '#272a29', 0.3);
    const shoe = material('Обувь пассажиров', '#302d28', 0.5);
    const bodyY = sitting ? 1.0 : 1.2;
    box(`${name} туловище`, 0.40, 0.54, 0.24, 0, bodyY, 0, shirt);
    const shoulders = sphere(`${name} плечи`, 0.43, 0, bodyY + 0.18, 0, shirt);
    shoulders.scaling.set(1, 0.62, 0.59);
    cylinder(`${name} шея`, 0.11, 0.12, 0, bodyY + 0.32, 0, skin);
    const head = sphere(`${name} лицо`, 0.27, 0, bodyY + 0.50, 0, skin);
    head.scaling.y = 1.12;
    const hairstyle = sphere(`${name} волосы`, 0.28, 0, bodyY + 0.58, -0.025, hair);
    hairstyle.scaling.set(1.03, female ? 0.95 : 0.62, 1);
    sphere(`${name} левый глаз`, 0.024, -0.054, bodyY + 0.51, 0.124, eye);
    sphere(`${name} правый глаз`, 0.024, 0.054, bodyY + 0.51, 0.124, eye);
    const nose = sphere(`${name} нос`, 0.042, 0, bodyY + 0.47, 0.14, skin);
    nose.scaling.set(0.7, 1.1, 0.9);
    box(`${name} рот`, 0.06, 0.009, 0.012, 0, bodyY + 0.415, 0.13, material('Губы', '#9b6c5e'));
    if (female) {
      const bun = sphere(`${name} причёска`, 0.16, 0, bodyY + 0.5, -0.16, hair);
      bun.scaling.y = 1.4;
    }
    function limb(namePart: string, side: number, leg: boolean) {
      const node = new TransformNode(`${name} ${namePart}`, scene);
      node.parent = root;
      node.position.set(side * (leg ? 0.11 : 0.255), leg ? bodyY - 0.28 : bodyY + 0.17, 0);
      group = node;
      if (leg) {
        box(`${namePart} ткань`, 0.155, 0.72, 0.18, 0, -0.36, 0, trousers);
        box(`${namePart} ботинок`, 0.17, 0.11, 0.28, 0, -0.75, 0.05, shoe);
        if (sitting) node.rotation.x = -Math.PI / 2;
      } else {
        cylinder(`${namePart} рукав`, 0.145, 0.40, 0, -0.15, 0, shirt, 12);
        const hand = sphere(`${namePart} кисть`, 0.105, 0, -0.40, 0, skin);
        hand.scaling.y = 1.4;
        if (sitting) node.rotation.x = -0.6;
      }
      group = root;
      return node;
    }
    const leftArm = limb('Левая рука', -1, false);
    const rightArm = limb('Правая рука', 1, false);
    const leftLeg = limb('Левая нога', -1, true);
    const rightLeg = limb('Правая нога', 1, true);
    group = oldGroup;
    root.getChildMeshes().forEach(mesh => interactive(mesh, id, `Поговорить · ${name}`));
    return { root, leftArm, rightArm, leftLeg, rightLeg, heading: 1, destination: new Vector3(x, 0, z), walking: false, stride: 0, pause: 4, home: new Vector3(x, 0, z) } as Person;
  }

  return { material, box, roundedBox, piping, fabricSheet, curtain, cylinder, sphere, sign, person, interactive, walls, stationWalls,
    cream, trim, wood, darkWood, blue, blueLight, floor, white, chrome, red, rubber, glass, lamp,
    setGroup(next: TransformNode | null, outside = false) { group = next; obstacleGroup = outside ? stationWalls : walls; }
  };
}
