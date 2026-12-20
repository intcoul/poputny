import { Color3, Mesh, MeshBuilder, PBRMaterial, Scene, Texture, TransformNode, Vector3 } from '@babylonjs/core';
import { tunnelStart } from './route.ts';

export function createRailwayPassage(scene: Scene, parent: TransformNode) {
  const start = tunnelStart;
  const length = 340;
  const tunnel = new TransformNode('Каменный тоннель на горном участке', scene);
  tunnel.parent = parent;
  const stone = new PBRMaterial('Скальный свод тоннеля', scene);
  stone.albedoTexture = new Texture('/textures/cliff-albedo.jpg', scene);
  stone.bumpTexture = new Texture('/textures/cliff-normal.jpg', scene);
  stone.bumpTexture.gammaSpace = false;
  stone.bumpTexture.level = 0.40;
  stone.albedoColor.set(0.68, 0.66, 0.60);
  stone.emissiveColor.set(0.015, 0.016, 0.014);
  stone.roughness = 0.94;
  stone.metallic = 0;
  stone.maxSimultaneousLights = 2;
  const lining = new PBRMaterial('Каменная кладка порталов', scene);
  lining.albedoTexture = new Texture('/textures/brick-albedo.jpg', scene);
  lining.bumpTexture = new Texture('/textures/brick-normal.jpg', scene);
  lining.bumpTexture.gammaSpace = false;
  lining.bumpTexture.level = 0.3;
  lining.albedoColor.set(0.44, 0.47, 0.45);
  lining.roughness = 0.92;
  lining.metallic = 0;
  const metal = new PBRMaterial('Кабель и служебные дорожки тоннеля', scene);
  metal.albedoColor.set(0.12, 0.14, 0.13);
  metal.roughness = 0.62;
  metal.metallic = 0.65;
  const lamp = new PBRMaterial('Тихие янтарные огни в тоннеле', scene);
  lamp.albedoColor = new Color3(0.58, 0.32, 0.10);
  lamp.emissiveColor.set(1.2, 0.44, 0.09);
  const parts: Mesh[] = [];
  function finish(mesh: Mesh, material: PBRMaterial) {
    mesh.parent = tunnel;
    mesh.material = material;
    mesh.isPickable = false;
    parts.push(mesh);
    return mesh;
  }
  function box(name: string, size: number[], position: number[], material: PBRMaterial) {
    const mesh = finish(MeshBuilder.CreateBox(name, { width: size[0], height: size[1], depth: size[2] }, scene), material);
    const positions = mesh.getVerticesData('position')!;
    const normals = mesh.getVerticesData('normal')!;
    const uvs: number[] = [];
    for (let vertex = 0; vertex < positions.length; vertex += 3) {
      const horizontal = Math.abs(normals[vertex]) > 0.5 ? positions[vertex + 2] : positions[vertex];
      const vertical = Math.abs(normals[vertex + 1]) > 0.5 ? positions[vertex + 2] : positions[vertex + 1];
      uvs.push(horizontal / 4, vertical / 4);
    }
    mesh.setVerticesData('uv', uvs);
    mesh.position.set(position[0], position[1], position[2]);
    return mesh;
  }
  const vault: Vector3[][] = [];
  const hillside: Vector3[][] = [];
  for (let row = 0; row <= 34; row++) {
    const ring: Vector3[] = [];
    const slope: Vector3[] = [];
    for (let segment = 0; segment <= 28; segment++) {
      const angle = segment / 28 * Math.PI;
      const roughness = row === 0 || row === 34 ? 0 : ((row * 13 + segment * 7) % 11) * 0.035;
      ring.push(new Vector3(Math.cos(angle) * (6.7 + roughness), 1.0 + Math.sin(angle) * (6.5 + roughness), row * 10));
      const width = Math.cos(angle) > 0 ? 12 : 52;
      const height = 13 + Math.min(row, 34 - row, 8) * 2.2;
      slope.push(new Vector3(Math.cos(angle) * width, -1.12 + Math.sin(angle) * height, row * 10));
    }
    vault.push(ring);
    hillside.push(slope);
  }
  const roof = finish(MeshBuilder.CreateRibbon('Непрерывный неровный каменный свод', { pathArray: vault, sideOrientation: Mesh.DOUBLESIDE }, scene), stone);
  const roofUvs = roof.getVerticesData('uv')!;
  for (let index = 0; index < roofUvs.length; index += 2) { roofUvs[index] *= 5; roofUvs[index + 1] *= length / 4; }
  roof.setVerticesData('uv', roofUvs);
  const outerRock = finish(MeshBuilder.CreateRibbon('Скальный массив над тоннелем', { pathArray: hillside, sideOrientation: Mesh.DOUBLESIDE }, scene), stone);
  const outerUvs = outerRock.getVerticesData('uv')!;
  for (let index = 0; index < outerUvs.length; index += 2) { outerUvs[index] *= 19; outerUvs[index + 1] *= length / 4; }
  outerRock.setVerticesData('uv', outerUvs);
  for (const row of [0, 34]) {
    const cliff = finish(MeshBuilder.CreateRibbon('Открытый срез скалы у портала', { pathArray: [vault[row], hillside[row]], sideOrientation: Mesh.DOUBLESIDE }, scene), stone);
    const positions = cliff.getVerticesData('position')!;
    const uvs: number[] = [];
    for (let vertex = 0; vertex < positions.length; vertex += 3) uvs.push(positions[vertex] / 4, positions[vertex + 1] / 4);
    cliff.setVerticesData('uv', uvs);
  }
  for (const side of [-1, 1]) {
    box('Основание стены тоннеля', [0.7, 2.5, length], [side * 7.0, -0.10, length / 2], stone);
    box('Служебная дорожка', [1.35, 0.20, length], [side * 5.6, -0.93, length / 2], lining);
    for (const height of [0.8, 1.05]) box('Кабель на стене тоннеля', [0.07, 0.05, length], [side * 6.63, height, length / 2], metal);
    for (let z = 12; z < length; z += 32) {
      box('Кронштейн служебной лампы', [0.18, 0.34, 0.26], [side * 6.62, 1.6, z], metal);
      box('Служебный огонь вдоль пути', [0.04, 0.10, 0.19], [side * 6.51, 1.62, z], lamp);
    }
  }
  for (const z of [0, length]) {
    const inner: Vector3[] = [], outer: Vector3[] = [];
    for (let segment = 0; segment <= 28; segment++) {
      const angle = segment / 28 * Math.PI;
      inner.push(new Vector3(Math.cos(angle) * 6.7, 1 + Math.sin(angle) * 6.5, z));
      outer.push(new Vector3(Math.cos(angle) * 10.5, 1 + Math.sin(angle) * 10.5, z));
    }
    finish(MeshBuilder.CreateRibbon('Каменное кольцо входного портала', { pathArray: [inner, outer], sideOrientation: Mesh.DOUBLESIDE }, scene), lining);
    for (const side of [-1, 1]) {
      box('Контрфорс входного портала', [3.8, 2.5, 2.5], [side * 8.6, -0.10, z], lining);
      box('Подпорное крыло портала', [13, 5.5, 1.3], [side * 16.8, 1.6, z + (z ? -1.3 : 1.3)], stone);
    }
  }
  for (const material of [stone, lining, metal, lamp]) {
    const merged = Mesh.MergeMeshes(parts.filter(mesh => mesh.material === material), true, true);
    if (merged) { merged.parent = tunnel; merged.isPickable = false; merged.name = `Горный тоннель · ${material.name}`; }
  }
  return {
    update(distance: number, passengerZ = 0) {
      tunnel.position.z = start - distance;
      tunnel.setEnabled(distance > start - 750 && distance < start + length + 750);
      const passengerDistance = distance + passengerZ;
      return passengerDistance > start + 7 && passengerDistance < start + length - 7;
    }
  };
}
