import { PBRMaterial, Matrix, UniversalCamera, Vector3, Color3, DynamicTexture, Mesh, MeshBuilder, Scene, SceneLoader, StandardMaterial, TransformNode } from '@babylonjs/core';
import type { BrewPose } from './tea-walk';

function ease(t: number, a: number, b: number) {
  const u = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return u * u * (3 - 2 * u);
}

export const sipSeconds = 7.1;
export const swallowAt = 3.72;

export type TeaPhase = 'ready' | 'empty' | 'refill' | 'steeping';

const tray = new Vector3(0.63, 0.758, -8.82);

function propSurface(scene: Scene, name: string, color: string) {
  const material = new StandardMaterial(name, scene);
  material.diffuseColor = Color3.FromHexString(color);
  material.specularColor.setAll(0.08);
  material.emissiveColor = material.diffuseColor.scale(0.08);
  return material;
}

function kettleProps(scene: Scene, train: TransformNode) {
  const station = new TransformNode('Кипяток у титана', scene);
  station.parent = train;
  // Preserve the moving handle when the carriage batches its static meshes.
  const valve = scene.getMeshByName('Рукоятка');
  if (valve?.parent === train) valve.parent = station;

  const hot = propSurface(scene, 'Кипяток', '#c5e1eb');
  hot.alpha = 0.59;
  hot.emissiveColor.set(0.24, 0.29, 0.31);
  const water = MeshBuilder.CreateCylinder('Струя кипятка', { diameterTop: 0.011, diameterBottom: 0.008, height: 1, tessellation: 10 }, scene);
  water.parent = station;
  water.material = hot;
  water.isPickable = false;
  return (time: number, fill: number) => {
    const flow = ease(time, 2, 2.19) * (1 - ease(time, 5.8, 6));
    if (valve) valve.rotation.y = 1.45 * (ease(time, 1.91, 2.19) - ease(time, 5.74, 6));
    water.setEnabled(flow > 0);
    if (flow > 0) {
      const length = 0.957 - (tray.y + 0.010 + 0.078 * fill);
      water.position.set(tray.x, 0.957 - length / 2, tray.z);
      water.scaling.set(flow, length, flow);
    }
  };
}

function teaFromBag(scene: Scene, train: TransformNode) {
  function paper(name: string, color: string) {
    const material = new PBRMaterial(name, scene);
    material.albedoColor = Color3.FromHexString(color).toLinearSpace();
    material.metallic = 0;
    material.roughness = 0.96;
    material.specularIntensity = 0.18;
    return material;
  }
  function box(name: string, parent: TransformNode, material: PBRMaterial, size: number[], origin: number[]) {
    const [width, height, depth] = size;
    const mesh = MeshBuilder.CreateBox(name, { width, height, depth }, scene);
    mesh.position.set(origin[0], origin[1], origin[2]);
    mesh.parent = parent;
    mesh.material = material;
    mesh.isPickable = false;
  }

  const carton = new TransformNode('Упаковка чая из сумки', scene);
  carton.parent = train;
  const green = paper('Матовая бумага упаковки', '#456454');
  const edge = paper('Внутренний сгиб картона', '#a5976c');
  const ivory = paper('Бумажный чайный фильтр', '#d2c4a0');
  const leaves = paper('Чай в фильтре', '#746044');
  box('Дно упаковки', carton, edge, [0.108, 0.006, 0.068], [0, 0.003, 0]);
  for (const side of [-1, 1]) {
    box('Торец упаковки', carton, green, [0.005, 0.060, 0.068], [side * 0.052, 0.031, 0]);
    box('Стенка упаковки', carton, green, [0.100, 0.060, 0.005], [0, 0.031, side * 0.032]);
    box('Кант упаковки', carton, edge, [0.100, 0.007, 0.002], [0, 0.041, side * 0.035]);
  }
  const flap = new TransformNode('Крышка упаковки чая', scene);
  flap.parent = carton;
  flap.position.set(0, 0.062, 0.034);
  box('Сгиб крышки', flap, green, [0.109, 0.005, 0.070], [0, 0, -0.035]);
  for (const x of [-0.025, 0.001, 0.025]) {
    box('Пакетики в упаковке', carton, ivory, [0.006, 0.047, 0.037], [x, 0.027, 0]);
  }
  const sachet = new TransformNode('Пакетик чёрного чая', scene);
  sachet.parent = train;
  box('Бумажный фильтр', sachet, ivory, [0.011, 0.049, 0.034], [0, 0, 0]);
  box('Заварка', sachet, leaves, [0.013, 0.026, 0.032], [0, -0.010, 0]);
  box('Сгиб фильтра', sachet, ivory, [0.014, 0.005, 0.036], [0, 0.022, 0]);
  const rim = new Vector3();
  const inside = new Vector3();
  carton.setEnabled(false);
  sachet.setEnabled(false);

  return (brew: BrewPose | null, cup: Vector3, fill: number) => {
    const packing = brew?.packing;
    const time = packing?.time ?? 0;
    const showingCarton = !!packing && time > 3.32 && time < 6.66;
    carton.setEnabled(showingCarton);
    if (packing && showingCarton) {
      const out = ease(time, 3.32, 4.12) * (1 - ease(time, 6.13, 6.66));
      carton.position.copyFrom(packing.bag);
      carton.position.y += 0.14 + 0.32 * out;
      // Clear the handles vertically before sliding the carton toward the glass.
      carton.position.x -= 0.08 * ease(time, 3.86, 4.19) * (1 - ease(time, 6.04, 6.22));
      carton.rotation.y = 0.25 * out;
      flap.rotation.x = 1.61 * ease(time, 4.12, 4.53) * (1 - ease(time, 5.78, 6.13));
    }
    const showingSachet = !!brew && (packing ? time > 4.46 : fill < 0.76);
    sachet.setEnabled(showingSachet);
    if (!showingSachet) return;
    inside.set(cup.x + 0.004, cup.y + 0.043, cup.z + 0.004);
    if (!packing || time >= 5.97) {
      sachet.position.copyFrom(inside);
      sachet.rotation.setAll(0);
      return;
    }

    rim.set(cup.x + 0.004, cup.y + 0.145, cup.z + 0.004);
    const cross = ease(time, 4.91, 5.58);
    const dip = ease(time, 5.56, 5.97);
    sachet.position.copyFrom(carton.position);
    sachet.position.y += 0.032 + 0.101 * ease(time, 4.46, 4.92);
    Vector3.LerpToRef(sachet.position, rim, cross, sachet.position);
    sachet.position.y += 0.048 * Math.sin(cross * Math.PI);
    Vector3.LerpToRef(sachet.position, inside, dip, sachet.position);
    sachet.rotation.x = 0.18 * Math.sin(cross * Math.PI);
  };
}

export async function addTrainTea(scene: Scene, train: TransformNode, camera: UniversalCamera, table: Vector3) {
  const tea = await SceneLoader.ImportMeshAsync('', '/models/', 'tea.glb', scene);
  const glass = new TransformNode('Чай в подстаканнике', scene);
  // Batch the engraved ribs and studs before attaching the cup to the table.
  tea.meshes[0].parent = glass;
  tea.meshes[0].rotationQuaternion = null;
  tea.meshes[0].rotation.y = 0;
  for (const mesh of tea.meshes) {
    if (mesh.name.startsWith('Teaspoon')) mesh.setEnabled(false);
    mesh.isPickable = false;
  }

  // Seen from above, the shallow rim transmits more light than the centre.
  const surfaceTint = new DynamicTexture('Янтарная кромка чая', 128, scene, false);
  const tint = surfaceTint.getContext() as CanvasRenderingContext2D;
  const gradient = tint.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, 'rgba(38, 32, 23, 1)');
  gradient.addColorStop(0.72, 'rgba(66, 55, 38, 1)');
  gradient.addColorStop(0.94, 'rgba(102, 84, 51, 0.97)');
  gradient.addColorStop(1, 'rgba(164, 135, 79, 0.82)');
  tint.fillStyle = gradient;
  tint.fillRect(0, 0, 128, 128);
  surfaceTint.hasAlpha = true;
  surfaceTint.update();
  for (const mesh of tea.meshes) {
    const material = mesh.material;
    if (!(material instanceof PBRMaterial)) continue;
    if (material.name === 'Clear faceted glass') {
      material.alpha = 0.025;
      material.albedoColor.set(0.57, 0.60, 0.61);
    }
    const top = material.name === 'Tea surface';
    if (!top && material.name !== 'Amber black tea') continue;
    material.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
    material.backFaceCulling = true;
    material.indexOfRefraction = 1.33;
    material.alpha = top ? 0.985 : 0.96;
    material.specularIntensity = top ? 0.58 : 0.12;
    material.albedoColor = Color3.FromHexString(top ? '#eeeeec' : '#342a1e').toLinearSpace();
    if (top) {
      // Project the gradient over the whole 64 mm disc, independent of the imported UV atlas.
      const positions = mesh.getVerticesData('position')!;
      const uv: number[] = [];
      for (let i = 0; i < positions.length; i += 3) {
        uv.push(0.5 + positions[i] / 0.064, 0.5 + positions[i + 2] / 0.064);
      }
      mesh.setVerticesData('uv', uv);
    }
  }

  const batches = new Map<string, Mesh[]>();
  for (const mesh of tea.meshes) {
    if (!(mesh instanceof Mesh) || !mesh.material || !mesh.isEnabled()) continue;
    const key = mesh.material.uniqueId + ':' + mesh.getVerticesDataKinds().sort().join(',');
    if (!batches.has(key)) batches.set(key, []);
    batches.get(key)!.push(mesh);
  }
  for (const batch of batches.values()) {
    if (batch.length < 2) continue;
    const merged = Mesh.MergeMeshes(batch, true, true);
    if (merged) {
      merged.parent = glass;
      merged.isPickable = false;
    }
  }
  glass.parent = train;
  const cup = glass.clone('Чай в купе пассажира', train)!;
  const liquid = new TransformNode('Уровень чая', scene);
  liquid.parent = cup;
  liquid.position.y = 0.012;
  const kettle = kettleProps(scene, train);
  const prepareTea = teaFromBag(scene, train);
  const teaColors: { material: PBRMaterial; brewed: Color3; opacity: number }[] = [];
  for (const part of cup.getChildMeshes()) {
    if (part.name.includes('Teaspoon')) { part.setEnabled(false); continue; }
    if (part.material instanceof PBRMaterial && ['Amber black tea', 'Tea surface'].includes(part.material.name)) {
      // The conductor keeps a separate, always full glass.
      const original = part.material;
      const material = original.clone('Заварка пассажира')!;
      // DynamicTexture.clone() creates a blank, unready canvas. Bind the
      // uploaded tint after cloning so both glasses share the same texture.
      if (original.name === 'Tea surface') {
        original.albedoTexture = material.albedoTexture = surfaceTint;
        original.useAlphaFromAlbedoTexture = material.useAlphaFromAlbedoTexture = true;
      }
      part.material = material;
      teaColors.push({ material, brewed: material.albedoColor.clone(), opacity: material.alpha });
      part.setParent(liquid);
    }
    part.isPickable = false;
  }
  // A single invisible hit volume lets F work through the clear glass.
  const hit = MeshBuilder.CreateCylinder('Выпить чай', { diameter: 0.125, height: 0.135 }, scene);
  hit.parent = cup;
  hit.position.y = 0.0675;
  hit.material = new StandardMaterial('Область выбора стакана', scene);
  hit.material.alpha = 0;
  hit.material.disableDepthWrite = true;
  hit.metadata = { interaction: 'cabin-tea', label: 'Выпить чай' };

  const vapor = new DynamicTexture('Мягкий пар', 64, scene, false);
  const ctx = vapor.getContext() as CanvasRenderingContext2D;
  const fade = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  fade.addColorStop(0, 'rgba(255,255,255,0.55)');
  fade.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, 64, 64);
  vapor.hasAlpha = true;
  vapor.update();
  const steam = (parent: TransformNode) => Array.from({ length: 8 }, () => {
    const material = new StandardMaterial('Пар над чаем', scene);
    material.diffuseTexture = vapor;
    material.useAlphaFromDiffuseTexture = true;
    material.disableLighting = true;
    material.emissiveColor = new Color3(1, 0.92, 0.79);
    material.backFaceCulling = false;
    const mesh = MeshBuilder.CreatePlane('Струйка пара', { size: 1 }, scene);
    mesh.parent = parent;
    mesh.material = material;
    mesh.isPickable = false;
    mesh.billboardMode = Mesh.BILLBOARDMODE_Y;
    return { mesh, material };
  });
  const conductorSteam = steam(glass), passengerSteam = steam(cup);
  let elapsed = 0, startingPitch: number | null = null;
  glass.position.set(-1.13, 0.813, -10.21);
  // Work in carriage coordinates so the train's own motion creates no draft.
  const previousCup = new Vector3(), drift = new Vector3(), trail = new Vector3();
  function carriedSteam(seconds: number, fill: number, carrying: boolean) {
    if (carrying && fill > 0 && seconds > 0) {
      const dx = previousCup.x - cup.position.x, dz = previousCup.z - cup.position.z;
      const speed = Math.hypot(dx, dz) / seconds;
      const scale = 0.14 / (seconds * (0.65 + speed));
      const response = 1 - Math.exp(-seconds / 0.15);
      drift.x += (dx * scale - drift.x) * response;
      drift.z += (dz * scale - drift.z) * response;
      Vector3.LerpToRef(trail, drift, 1 - Math.exp(-seconds / 0.32), trail);
    } else {
      drift.setAll(0);
      trail.setAll(0);
    }
    previousCup.copyFrom(cup.position);
    vaporRise(passengerSteam, fill, carrying);
  }
  function vaporRise(wisps: typeof conductorSteam, strength: number, carrying = false) {
    wisps.forEach(({ mesh, material }, index) => {
      mesh.setEnabled(strength > 0);
      if (!strength) return;
      const rise = (elapsed / 2.6 + index / wisps.length) % 1;
      mesh.position.set(0, 0.116 + rise * 0.25, 0.018 * Math.sin(7 * rise + elapsed) * rise);
      // Older wisps follow the previous direction through a turn.
      let wind = 0;
      if (carrying) {
        const x = drift.x + (trail.x - drift.x) * rise;
        const z = drift.z + (trail.z - drift.z) * rise;
        const flutter = 0.19 * Math.sin(elapsed * 4.2 - rise * 6) + 0.11 * Math.sin(elapsed * 7 - rise * 9);
        wind = Math.min(1, Math.hypot(x, z) / 0.11);
        mesh.position.x += (x - z * flutter) * rise;
        mesh.position.z += (z + x * flutter) * rise;
        mesh.position.y -= wind * rise * 0.14;
      }
      mesh.scaling.set(0.023 + rise * 0.063, 0.09 - wind * 0.035, 1);
      material.alpha = strength * (0.25 - wind * 0.12) * Math.sin(Math.PI * rise);
    });
  }
  const weakTea = Color3.FromHexString('#bca268').toLinearSpace();
  function update(seconds: number, phase: TeaPhase, sip: number | null, brew: BrewPose | null, steepProgress = 0) {
    elapsed += seconds;
    const t = sip ?? 0;
    const waterTime = brew?.pourTime ?? 0;
    const fill = brew ? ease(waterTime, 2, 6)
      : phase === 'empty' || phase === 'refill' ? 0 : 1 - ease(t, 1.94, 5.16);
    const strength = brew ? 0.13 * fill : phase === 'steeping' ? 0.13 + 0.87 * ease(steepProgress, 0, 1) : 1;
    for (const { material, brewed, opacity } of teaColors) {
      Color3.LerpToRef(weakTea, brewed, strength, material.albedoColor);
      material.alpha = (0.18 + (opacity - 0.18) * strength) * Math.min(1, fill * 8);
    }
    liquid.setEnabled(fill > 0);
    liquid.scaling.y = Math.max(0.001, fill);
    hit.isPickable = sip === null && !brew;
    vaporRise(conductorSteam, 1);
    kettle(waterTime, fill);
    if (brew) {
      const { lift, atBoiler } = brew;
      const held = Vector3.TransformCoordinates(new Vector3(0.094, -0.167, 0.312),
        Matrix.RotationYawPitchRoll(camera.rotation.y, camera.rotation.x, 0)).addInPlace(camera.position);
      Vector3.LerpToRef(table, held, lift, cup.position);
      cup.position.y += 0.065 * Math.sin(Math.PI * lift);
      // Lower the rim before sliding the glass underneath the tap.
      Vector3.LerpToRef(cup.position, tray, atBoiler, cup.position);
      const arc = Math.sin(Math.PI * atBoiler);
      cup.position.x += 0.071 * arc;
      cup.position.y -= 0.088 * arc;
      cup.rotation.setAll(0);
      prepareTea(brew, cup.position, fill);
      carriedSteam(seconds, fill, true);
      return;
    }
    prepareTea(null, cup.position, fill);
    carriedSteam(seconds, fill, false);
    if (sip === null || t >= sipSeconds) {
      if (startingPitch !== null) camera.rotation.x = startingPitch;
      startingPitch = null;
      cup.position.copyFrom(table);
      cup.rotation.setAll(0);
      return;
    }
    startingPitch ??= camera.rotation.x;
    const lift = ease(t, 0.08, 1.68) * (1 - ease(t, 5.48, sipSeconds));
    const tilt = ease(t, 1.62, 4.92) * (1 - ease(t, 5.12, 5.74));
    const swallow = Math.sin(Math.PI * ease(t, swallowAt, swallowAt + 0.42));
    camera.rotation.x = startingPitch + (0.09 - startingPitch) * lift - 0.11 * tilt + 0.021 * swallow;
    // Keep the rim near the mouth as the base tips upward. Both positions
    // are local to the carriage, independent of its offset from the station.
    const yaw = Math.atan2(Math.sin(camera.rotation.y), Math.cos(camera.rotation.y));
    const rim = Vector3.TransformCoordinates(new Vector3(0.018, -0.055, 0.18 - 0.045 * tilt),
      Matrix.RotationYawPitchRoll(yaw, camera.rotation.x, 0)).addInPlace(camera.position);
    cup.rotation.set(-0.84 * tilt, yaw * lift, 0);
    const base = rim.subtract(Vector3.TransformNormal(new Vector3(0, 0.112, 0),
      Matrix.RotationYawPitchRoll(cup.rotation.y, cup.rotation.x, 0)));
    Vector3.LerpToRef(table, base, lift, cup.position);
    cup.position.y += 0.09 * Math.sin(Math.PI * lift);
  }
  update(0, 'ready', null, null);
  return update;
}
