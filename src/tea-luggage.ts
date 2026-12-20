import { Color3, Mesh, MeshBuilder, StandardMaterial, Vector3, VertexBuffer, type Scene, type TransformNode } from '@babylonjs/core';

// luggage.glb has a solid, bevelled canvas body. Only replace its flat top
// during unzipping. The original and the scanner copy share geometry.
function makeOpening(scene: Scene, bag: TransformNode) {
  const parts = bag.getChildMeshes();
  const body = parts.find(m => m.name === 'Duffel body');
  const seam = parts.find(m => m.name === 'Top zipper');
  const pull = parts.find(m => m.name === 'Zipper pull');
  if (!(body instanceof Mesh) || !seam || !pull) return;

  const shell = body.clone('Сумка с открывающимся верхом', body.parent, true);
  shell.makeGeometryUnique();
  const positions = shell.getVerticesData(VertexBuffer.PositionKind)!;
  const indices = shell.getIndices()!;
  const top = shell.getBoundingInfo().boundingBox.maximum.y;
  const sides: number[] = [];
  for (let i = 0; i < indices.length; i += 3) {
    const triangle = [indices[i], indices[i + 1], indices[i + 2]];
    if (triangle.some(j => positions[3 * j + 1] < top - 0.00001)) sides.push(...triangle);
  }
  shell.setIndices(sides);

  const lining = new StandardMaterial('Тёмная подкладка сумки', scene);
  lining.disableLighting = true;
  lining.emissiveColor = new Color3(0.012, 0.008, 0.006);
  lining.specularColor = Color3.Black();
  lining.backFaceCulling = false;
  const bottom = MeshBuilder.CreateBox('Дно кармана', { width: 0.42, depth: 0.15, height: 0.005 }, scene);
  bottom.parent = shell;
  bottom.position.y = top - 0.16;
  bottom.material = lining;

  const slider = MeshBuilder.CreateBox('Замок молнии', { width: 0.017, height: 0.007, depth: 0.012 }, scene);
  slider.parent = shell;
  slider.material = pull.material;
  const ring = pull.clone('Кольцо бегунка', slider, true)!;
  ring.position.set(0.011, 0.005, 0);

  // The two long edges of the removed face run from -205 to +205 mm.
  // Sweep the lips apart behind the slider, keeping both ends stitched.
  const halves = [-1, 1].map(sign => {
    const row = (z: number, y = top) => Array.from({ length: 65 }, (_, i) =>
      new Vector3(sign * (0.41 * i / 64 - 0.205), y, sign * z));
    const lip = row(0.001);
    const fabric = [row(0.07), lip];
    const inside = [lip, row(0.068, top - 0.16)];
    const brass = row(0.001, top + 0.001);
    const strip = (name: string, pathArray: Vector3[][]) => {
      const mesh = MeshBuilder.CreateRibbon(name, { pathArray, updatable: true }, scene);
      mesh.parent = shell;
      return mesh;
    };
    const flap = strip('Край сумки', fabric);
    flap.material = body.material;
    const liner = strip('Подкладка', inside);
    liner.material = lining;
    const zip = MeshBuilder.CreateTube('Кромка молнии', {
      path: brass, radius: 0.0015, tessellation: 6, updatable: true
    }, scene);
    zip.parent = shell;
    zip.material = seam.material;
    return (x: number, lift: number) => {
      for (let i = 0; i < lip.length; i++) {
        const point = lip[i];
        const gap = Math.sqrt(Math.max(0, (point.x - x - 0.004) * (0.19 - point.x)));
        point.z = sign * (0.001 + 0.29 * gap);
        point.y = top - 0.055 * gap;
        // The closed GLB seam curves down into the canvas at both ends.
        const buried = 0.002 - 0.47 * point.x * point.x;
        brass[i].set(point.x, point.y + buried * (1 - lift) + 0.001 * lift, point.z);
      }
      MeshBuilder.CreateRibbon('', { pathArray: fabric, instance: flap });
      MeshBuilder.CreateRibbon('', { pathArray: inside, instance: liner });
      MeshBuilder.CreateTube('', { path: brass, instance: zip });
    };
  });
  for (const mesh of shell.getChildMeshes()) mesh.isPickable = false;
  shell.setEnabled(false);
  return (amount: number) => {
    shell.setEnabled(amount > 0);
    for (const part of [body, seam, pull]) part.setEnabled(amount === 0);
    if (!amount) return;
    const lift = Math.min(1, amount / 0.12);
    const x = 0.19 - 0.38 * Math.max(0, amount - 0.12) / 0.88;
    slider.position.set(x, top - 0.012 + 0.015 * lift, 0);
    for (const update of halves) update(x, lift);
  };
}

const openings = new WeakMap<TransformNode, (amount: number) => void>();

// Register the extra meshes before the carriage builds its light and shadow lists.
export function prepareTeaLuggage(scene: Scene, shelfBag: TransformNode) {
  if (openings.has(shelfBag)) return;
  const animate = makeOpening(scene, shelfBag);
  if (animate) openings.set(shelfBag, animate);
}

export function createTeaLuggage(scene: Scene, shelfBag: TransformNode) {
  // Passenger actions may be constructed before the asynchronous GLB import.
  let previous = 0;
  return (openness: number) => {
    const amount = Math.max(0, Math.min(1, openness));
    if (amount === previous) return;
    prepareTeaLuggage(scene, shelfBag);
    const animate = openings.get(shelfBag);
    if (!animate) return;
    animate(amount);
    previous = amount;
  };
}
