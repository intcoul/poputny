import { Color3, DynamicTexture, Mesh, MeshBuilder, PBRMaterial, Scene, TransformNode, Vector3 } from '@babylonjs/core';

export function createStationFurnishings(scene: Scene, station: TransformNode, seats: { position: Vector3; target: Vector3 }[]) {
  for (const mesh of station.getChildMeshes()) {
    if (mesh.metadata?.islandSeat) seats.push(mesh.metadata.islandSeat);
  }

  const batches = new Map<PBRMaterial, Mesh[]>();
  function finish(name: string, color: string, metallic = 0.25) {
    const m = new PBRMaterial(name, scene);
    m.albedoColor = Color3.FromHexString(color).toLinearSpace();
    m.metallic = metallic;
    m.roughness = 0.62;
    batches.set(m, []);
    return m;
  }
  const steel = finish('Тёмная эмаль стоек', '#455955');
  const rim = finish('Кромка из матового алюминия', '#969388', 0.55);
  const glass = finish('Ветрозащитное стекло', '#748b8b', 0);
  glass.alpha = 0.24;
  const milk = finish('Матовый рассеиватель навеса', '#dfd7c3', 0);
  milk.emissiveColor.set(0.25, 0.19, 0.11);
  const dial = finish('Циферблат вокзальных часов', '#ffffff', 0);
  const texture = new DynamicTexture('Время на перроне', 512, scene, true);
  dial.albedoTexture = dial.emissiveTexture = texture;
  dial.emissiveColor.set(0.24, 0.22, 0.16);

  function part(m: PBRMaterial, mesh: Mesh, x: number, y: number, z: number) {
    mesh.position.set(x, y, z);
    batches.get(m)!.push(mesh);
    return mesh;
  }
  function box(m: PBRMaterial, x: number, y: number, z: number, width: number, height: number, depth: number) {
    return part(m, MeshBuilder.CreateBox('Деталь', { width, height, depth }, scene), x, y, z);
  }

  // Both faces share the station clock, with the reverse face turned towards the other end of the platform.
  function clock(post: number, side: number, z: number) {
    const x = post + side * 0.91, y = 3.03;
    box(steel, post + side * 0.455, y + 0.57, z, 0.99, 0.07, 0.08);
    box(steel, x, y + 0.48, z, 0.07, 0.18, 0.08);
    box(steel, post + side * 0.21, y + 0.39, z, 0.54, 0.046, 0.05).rotation.z = side * 0.68;
    const shell = MeshBuilder.CreateCylinder('Корпус часов', { diameter: 0.86, height: 0.20, tessellation: 64 }, scene);
    part(steel, shell, x, y, z).rotation.x = Math.PI / 2;
    for (const face of [-1, 1]) {
      const bezel = MeshBuilder.CreateTorus('Обод', { diameter: 0.803, thickness: 0.018, tessellation: 48 }, scene);
      part(rim, bezel, x, y, z + face * 0.101).rotation.x = Math.PI / 2;
      const disc = MeshBuilder.CreateDisc('Циферблат', { radius: 0.394 }, scene);
      part(dial, disc, x, y, z + face * 0.102).rotation.y = face > 0 ? Math.PI : 0;
    }
  }
  clock(8.1, 1, 9);
  clock(-22.5, -1, 9);

  // Place uprights inside the existing bench footprint, leaving both approaches clear.
  const back = -22.21, z = -2;
  for (const dz of [-1, 0, 1]) {
    box(steel, back, 1.22, z + dz, 0.065, 2.37, 0.055);
    box(steel, back - 0.49, 2.38, z + dz, 1.13, 0.06, 0.055);
    box(steel, back - 0.22, 2.21, z + dz, 0.55, 0.04, 0.045).rotation.z = -0.61;
  }
  for (const dz of [-0.5, 0.5]) {
    box(glass, back, 1.65, z + dz, 0.012, 1.36, 0.95);
    box(rim, back + 0.003, 1.39, z + dz, 0.018, 0.022, 0.95);
  }
  for (const y of [0.97, 2.33]) box(steel, back, y, z, 0.045, 0.04, 2.02);
  box(steel, back - 0.49, 2.44, z, 1.36, 0.08, 2.65);
  for (let i = -6; i <= 6; i++) box(steel, back - 0.49, 2.49, z + i * 0.205, 1.36, 0.022, 0.035);
  box(rim, back - 1.17, 2.43, z, 0.025, 0.055, 2.66);
  box(milk, back - 0.66, 2.39, z, 0.08, 0.025, 1.34);

  for (const [material, meshes] of batches) {
    const mesh = Mesh.MergeMeshes(meshes, true, true)!;
    mesh.name = material.name;
    mesh.material = material;
    mesh.parent = station;
    mesh.receiveShadows = true;
    mesh.isPickable = false;
  }

  const ctx = texture.getContext() as CanvasRenderingContext2D;
  let lastMinute = -1;
  return (minute: number) => {
    const time = Math.floor(minute);
    if (time === lastMinute) return;
    lastMinute = time;
    ctx.save();
    ctx.fillStyle = '#efe9d3';
    ctx.fillRect(0, 0, 512, 512);
    ctx.translate(256, 256);
    ctx.fillStyle = '#172122';
    ctx.font = 'bold 40px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let mark = 0; mark < 60; mark++) {
      const a = mark * Math.PI / 30, hour = mark % 5 === 0;
      ctx.save();
      ctx.rotate(a);
      ctx.fillRect(hour ? -6 : -2, -238, hour ? 12 : 4, hour ? 31 : 12);
      ctx.restore();
      if (hour) ctx.fillText(String(mark / 5 || 12), 175 * Math.sin(a), -175 * Math.cos(a));
    }
    for (const [turn, width, length] of [[time / 720, 18, 127], [time / 60, 11, 204]]) {
      ctx.save();
      ctx.rotate(turn * 2 * Math.PI);
      ctx.fillRect(-width / 2, -length, width, length + 28);
      ctx.restore();
    }
    ctx.fillStyle = '#89432c';
    ctx.beginPath();
    ctx.arc(0, 0, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    texture.update();
  };
}
