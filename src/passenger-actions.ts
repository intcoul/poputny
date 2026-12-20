import { liftFrom } from './pickup-motion';
import { Quaternion, AbstractMesh, AssetContainer, StandardMaterial, UniversalCamera, Color3, Color4, ParticleSystem, DynamicTexture, MeshBuilder, PBRMaterial, Scene, SceneLoader, TransformNode, Vector3 } from '@babylonjs/core';
import '@babylonjs/loaders/glTF/index.js';
import '@babylonjs/core/Shaders/particles.vertex.js';
import '@babylonjs/core/Shaders/particles.fragment.js';
import { TIMES } from './content';
import { clock } from './game';

import { brewSeconds } from './tea-walk';
import { sipSeconds } from './conductor-tea';
import { morningActions, type MorningAction } from './morning-actions';

export type PassengerAction = MorningAction | 'drink' | 'brew-tea' | 'phone' | 'documents' | 'bag' | 'place-bag' | 'collect-bag' | 'stow-luggage' | 'collect-luggage' | 'smoke';

export function createPassengerActions(scene: Scene, camera: UniversalCamera, phoneScreen: StandardMaterial, beltBag: TransformNode, shelfBag: TransformNode) {
  const root = new TransformNode('Предметы в руках пассажира', scene);
  root.parent = camera;
  const items = {
    phone: new TransformNode('Взять телефон', scene),
    documents: new TransformNode('Паспорт и билет перед поездкой', scene),
    bag: new TransformNode('Собрать дорожную сумку', scene),
    smoke: new TransformNode('Сигарета в руке', scene)
  };
  for (const item of Object.values(items)) { item.parent = root; item.setEnabled(false); }
  const morning = morningActions(camera);
  const actionItems: Record<Exclude<PassengerAction, MorningAction | 'drink' | 'brew-tea' | 'stow-luggage' | 'collect-luggage'>, TransformNode> = { ...items, 'place-bag': beltBag, 'collect-bag': beltBag };
  const surfaces: PBRMaterial[] = [];
  const assets: AssetContainer[] = [];
  let zipper: AbstractMesh | undefined;
  let action: PassengerAction | null = null;
  let stage: 'raise' | 'use' | 'lower' = 'raise';
  let stageSeconds = 0;
  let finishAction: (() => void) | null = null;
  let rejectAction: ((error: Error) => void) | null = null;
  let disposed = false;
  const shelfPosition = shelfBag.position.clone();
  const carriedPosition = new Vector3();
  function moveShelfBag(t: number) {
    // Lift clear of the mattress in the aisle, slide across, then settle.
    const smooth = (x: number) => {
      const u = Math.max(0, Math.min(1, x));
      return u * u * (3 - 2 * u);
    };
    const clearance = 0.17; // above the metal guard, below the ceiling with handles upright
    const lift = smooth(t / 0.59);
    const slide = smooth((t - 0.47) / 0.46);
    const settle = smooth((t - 0.86) / 0.14);
    const {x, y, z} = shelfPosition;
    shelfBag.position.set(
      carriedPosition.x + (x - carriedPosition.x) * smooth(t / 0.83),
      carriedPosition.y + (y + clearance - carriedPosition.y) * lift - clearance * settle,
      carriedPosition.z + (z + 0.76 - carriedPosition.z) * lift - 0.76 * slide
    );
  }
  const raisedPosition = new Vector3();
  const loweredPosition = new Vector3();

  function material(name: string, color: string, roughness = 0.8, metallic = 0) {
    const surface = new PBRMaterial(name, scene);
    surface.albedoColor = Color3.FromHexString(color).toLinearSpace();
    surface.roughness = roughness;
    surface.metallic = metallic;
    surface.maxSimultaneousLights = 6;
    surfaces.push(surface);
    return surface;
  }

  function prop(mesh: AbstractMesh, parent: TransformNode, surface?: PBRMaterial) {
    mesh.parent = parent;
    if (surface) mesh.material = surface;
    mesh.isPickable = false;
    mesh.applyFog = false;
    mesh.renderingGroupId = 3;
    mesh.receiveShadows = false;
    return mesh;
  }

  function printedCard(name: string, width: number, height: number, background: string, foreground: string, lines: string[], parent: TransformNode) {
    const texture = new DynamicTexture(name, { width: 512, height: Math.round(512 * height / width) }, scene, true);
    const context = texture.getContext() as unknown as CanvasRenderingContext2D;
    const size = texture.getSize();
    context.fillStyle = background;
    context.fillRect(0, 0, size.width, size.height);
    context.strokeStyle = foreground;
    context.lineWidth = 4;
    context.strokeRect(16, 16, size.width - 32, size.height - 32);
    context.fillStyle = foreground;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.font = `${Math.round(Math.min(size.width / 7, size.height / (lines.length * 2.4)))}px serif`;
    lines.forEach((line, index) => context.fillText(line, size.width / 2, size.height * (index + 1) / (lines.length + 1), size.width - 48));
    texture.update();
    const surface = material(`${name} · печать`, '#ffffff');
    surface.albedoTexture = texture;
    return prop(MeshBuilder.CreatePlane(name, { width, height }, scene), parent, surface);
  }

  const bedsideDisplay = scene.meshes.find(mesh => mesh.material === phoneScreen);
  const bedsideBody = scene.getMeshByName('Phone');
  if (!bedsideDisplay || !bedsideBody) throw new Error('Не найден телефон на тумбочке.');
  const phoneBody = prop(MeshBuilder.CreateBox('Корпус телефона', { width: 0.092, height: 0.18, depth: 0.012 }, scene), items.phone);
  phoneBody.material = bedsideBody.material;
  const display = prop(MeshBuilder.CreatePlane('Экран взятого телефона', { width: 0.08, height: 0.16 }, scene), items.phone);
  display.material = phoneScreen;
  display.position.z = -0.007;

  const phoneStart = new Vector3(), liftArc = new Vector3();
  const flatPhone = Quaternion.Identity();
  const raisedPhone = Quaternion.FromEulerAngles(-0.12, -0.10, -0.06);
  const readingPhone = Quaternion.FromEulerAngles(-0.12, 0.06, -0.06);
  const startPhonePickup = () => {
    // Match the actual screen plane, including the player's current pitch and yaw.
    camera.getViewMatrix(true);
    const inverse = root.computeWorldMatrix(true).clone().invert();
    const screen = bedsideDisplay.computeWorldMatrix(true).multiply(inverse);
    screen.decompose(undefined, flatPhone);
    Vector3.TransformCoordinatesToRef(new Vector3(0, 0, -display.position.z), screen, phoneStart);
    Vector3.TransformNormalToRef(new Vector3(0, 0.22, 0), inverse, liftArc);
    items.phone.position.copyFrom(phoneStart);
    items.phone.rotationQuaternion = flatPhone.clone();
  };

  const passportLeather = material('Бордовый переплёт паспорта', '#632c35', 0.68);
  const passport = prop(MeshBuilder.CreateBox('Обложка паспорта', { width: 0.09, height: 0.125, depth: 0.008 }, scene), items.documents, passportLeather);
  // Keep the same left/right order as on the table so the papers never cross.
  passport.position.set(0.098, 0, 0);
  const cover = printedCard('Паспорт', 0.086, 0.121, '#632c35', '#cbbd78', ['ПАСПОРТ'], passport);
  cover.position.set(0, 0, -0.005);
  const ticket = printedCard('Бумажный билет', 0.18, 0.079, '#e8e1d2', '#3b4547', ['ЛЕСНОГОРСК — БЕЛОГОРЬЕ', `028     ${clock(TIMES.departure)}`, 'ВАГОН 07     МЕСТО 9'], items.documents);
  ticket.position.set(-0.042, -0.019, 0.008);
  ticket.rotation.z = 0.06;

  const skin = material('Кожа рук', '#ac8070');
  const sleeve = material('Рукав куртки', '#34323b');
  const paper = material('Бумага сигареты', '#e0d7bf');
  const filter = material('Пробковый фильтр', '#ae7940');
  const ember = material('Тлеющий кончик', '#41312c');
  const hand = prop(MeshBuilder.CreateSphere('Кисть', {diameter: 1, segments: 12}, scene), items.smoke, skin);
  hand.scaling.set(0.075, 0.037, 0.10);
  hand.position.set(0.025, -0.025, -0.025);
  const cuff = prop(MeshBuilder.CreateCylinder('Манжета', {height: 0.15, diameter: 0.065, tessellation: 12}, scene), items.smoke, sleeve);
  cuff.rotation.x = Math.PI / 2;
  cuff.position.set(0.04, -0.04, -0.13);
  for (const [name, x] of [['Указательный', -0.041], ['Средний', -0.013]] as const) {
    const finger = prop(MeshBuilder.CreateCapsule(name, {height: 0.085, radius: 0.009, tessellation: 10}, scene), items.smoke, skin);
    finger.rotation.x = Math.PI / 2;
    finger.position.set(x, -0.003, 0.018);
  }
  for (const [name, x, z] of [['Безымянный', 0.003, 0.015], ['Мизинец', 0.018, 0.002]] as const) {
    const finger = prop(MeshBuilder.CreateCapsule(name, {height: 0.055, radius: 0.008, tessellation: 10}, scene), items.smoke, skin);
    finger.rotation.x = Math.PI / 2;
    finger.position.set(x, -0.024, z);
  }
  const thumb = prop(MeshBuilder.CreateCapsule('Большой палец', {height: 0.058, radius: 0.011, tessellation: 10}, scene), items.smoke, skin);
  thumb.rotation.z = 1.1;
  thumb.position.set(-0.03, -0.033, 0.002);
  const cigarette = prop(MeshBuilder.CreateCylinder('Сигарета', {height: 0.085, diameter: 0.007, tessellation: 12}, scene), items.smoke, paper);
  cigarette.rotation.x = Math.PI / 2;
  cigarette.position.set(-0.027, 0, 0.06);
  const tip = prop(MeshBuilder.CreateSphere('Уголёк', {diameter: 0.0075, segments: 8}, scene), items.smoke, ember);
  tip.position.set(-0.027, 0, 0.104);
  const mouthpiece = prop(MeshBuilder.CreateCylinder('Фильтр', {height: 0.022, diameter: 0.0072, tessellation: 12}, scene), items.smoke, filter);
  mouthpiece.rotation.x = Math.PI / 2;
  mouthpiece.position.set(-0.027, 0, 0.025);
  const lighter = prop(MeshBuilder.CreateBox('Зажигалка', {width: 0.022, height: 0.055, depth: 0.012}, scene), items.smoke, sleeve);
  lighter.position.set(-0.035, -0.04, 0.106);
  const flame = prop(MeshBuilder.CreateSphere('Огонёк зажигалки', {diameter: 1, segments: 8}, scene), items.smoke, ember);
  flame.scaling.set(0.007, 0.022, 0.007);
  flame.position.set(-0.035, 0, 0.106);
  const smokeTexture = new DynamicTexture('Мягкий дым', 64, scene, false);
  const smokeContext = smokeTexture.getContext();
  const smokeGradient = smokeContext.createRadialGradient(32, 32, 0, 32, 32, 30);
  smokeGradient.addColorStop(0, 'rgba(210,215,220,0.45)');
  smokeGradient.addColorStop(1, 'rgba(210,215,220,0)');
  smokeContext.fillStyle = smokeGradient;
  smokeContext.fillRect(0, 0, 64, 64);
  smokeTexture.update();
  const smoke = new ParticleSystem('Дым сигареты', 80, scene);
  smoke.particleTexture = smokeTexture;
  smoke.emitter = tip;
  smoke.minEmitBox.setAll(0); smoke.maxEmitBox.setAll(0);
  smoke.direction1.set(-0.012, 0.045, 0.01);
  smoke.direction2.set(0.012, 0.075, 0.025);
  smoke.minSize = 0.012; smoke.maxSize = 0.04;
  smoke.minLifeTime = 1; smoke.maxLifeTime = 2.5;
  smoke.emitRate = 12;
  smoke.color1 = new Color4(0.7, 0.75, 0.8, 0.22);
  smoke.color2 = new Color4(0.6, 0.65, 0.7, 0.12);
  smoke.colorDead = new Color4(0.5, 0.55, 0.6, 0);
  smoke.blendMode = ParticleSystem.BLENDMODE_STANDARD;
  smoke.renderingGroupId = 3;

  const ready = SceneLoader.LoadAssetContainerAsync('/models/', 'luggage.glb', scene).then(luggage => {
    if (disposed) { luggage.dispose(); return; }
    assets.push(luggage);
    const bag = luggage.instantiateModelsToScene(name => `В руках · ${name}`, false, { doNotInstantiate: true });
    bag.rootNodes.forEach(node => { node.parent = items.bag; });
    items.bag.getChildMeshes().forEach(mesh => {
      mesh.isPickable = false; mesh.applyFog = false; mesh.renderingGroupId = 3; mesh.receiveShadows = false;
      if (mesh.material instanceof PBRMaterial) mesh.material.maxSimultaneousLights = 6;
    });
    zipper = items.bag.getChildMeshes().find(mesh => mesh.name.includes('Zipper pull'));
    items.bag.scaling.setAll(0.9);
  });

  function moveToward(position: Vector3, target: Vector3, distance: number) {
    const direction = target.subtract(position);
    const remaining = direction.length();
    if (remaining <= distance) { position.copyFrom(target); return true; }
    position.addInPlace(direction.scale(distance / remaining));
    return false;
  }

  // Start each held prop at its counterpart in the room, even when viewed obliquely.
  let lifts: ((t: number) => void)[] = [];
  type HomePickup = { passportLabel: TransformNode; ticketMesh: TransformNode; bagAnchor: TransformNode };
  async function play(nextAction: PassengerAction, home?: HomePickup): Promise<void> {
    if (disposed) throw new Error('Сцена действий уже закрыта.');
    if (action) throw new Error('Предыдущее действие ещё выполняется.');
    stageSeconds = 0;
    action = nextAction;
    try {
      await ready;
      // Keep the papers on the table until their close-up materials can draw.
      // The first pickup may need a new shader for the current room lighting.
      if (nextAction === 'documents') {
        await Promise.all(items.documents.getChildMeshes().map(mesh => mesh.material!.forceCompilationAsync(mesh)));
      }
    } catch (error) { action = null; throw error; }
    if (disposed) { action = null; throw new Error('Сцена действий уже закрыта.'); }
    if (nextAction === 'drink' || nextAction === 'brew-tea') {
      return new Promise<void>((resolve, reject) => { finishAction = resolve; rejectAction = reject; });
    }
    if (nextAction === 'wash' || nextAction === 'dress' || nextAction === 'wake' || nextAction === 'rise') {
      morning.begin(nextAction);
      return new Promise<void>((resolve, reject) => { finishAction = resolve; rejectAction = reject; });
    }
    if (nextAction === 'stow-luggage' || nextAction === 'collect-luggage') {
      camera.getViewMatrix(true);
      const inverseTrain = (shelfBag.parent as TransformNode).computeWorldMatrix(true).clone().invert();
      const hand = Vector3.TransformCoordinates(new Vector3(0.12, -0.95, 0.48), camera.getWorldMatrix());
      Vector3.TransformCoordinatesToRef(hand, inverseTrain, carriedPosition);
      carriedPosition.z = Math.max(shelfPosition.z + 0.68, carriedPosition.z);
      moveShelfBag(nextAction === 'stow-luggage' ? 0 : 1);
      shelfBag.setEnabled(true);
      return new Promise<void>((resolve, reject) => { finishAction = resolve; rejectAction = reject; });
    }
    const item = actionItems[nextAction];
    if (item !== beltBag) item.parent = root;
    item.rotation.set(0, 0, 0);
    if (nextAction === 'smoke') {
      item.position.set(0.22, -0.53, 0.40);
      raisedPosition.set(0.12, -0.17, 0.36);
      loweredPosition.set(0.25, -0.53, 0.40);
      lighter.setEnabled(true); flame.setEnabled(false);
      lighter.position.set(-0.035, -0.04, 0.106);
      ember.emissiveColor.set(0.1, 0.025, 0);
    } else if (nextAction === 'documents' || nextAction === 'phone') {
      if (nextAction === 'phone') startPhonePickup();
      else {
        item.position.set(0.16, -0.58, 0.55);
        item.rotation.set(-0.12, -0.10, -0.06);
      }
      if (nextAction === 'documents') raisedPosition.set(0, -0.083, 0.42);
      else raisedPosition.set(-0.06, -0.13, 0.42);
      loweredPosition.set(0.25, -0.62, 0.38);
    } else if (nextAction === 'bag') {
      item.scaling.setAll(0.9);
      item.getChildMeshes().forEach(mesh => { mesh.renderingGroupId = 3; });
      item.position.set(0, -0.92, 0.75);
      item.rotation.set(0.12, -0.15, 0);
      raisedPosition.set(0, -0.48, 0.75);
      loweredPosition.set(0.07, -0.92, 0.75);
      if (zipper) zipper.position.x = -0.19;
    } else {
      const resting = Vector3.Zero();
      const inverseParent = (item.parent as TransformNode).computeWorldMatrix(true).clone().invert();
      const handInWorld = Vector3.TransformCoordinates(new Vector3(0.25, -0.72, 0.55), camera.getWorldMatrix());
      const handPosition = Vector3.TransformCoordinates(handInWorld, inverseParent);
      if (nextAction === 'place-bag') {
        item.position.copyFrom(handPosition);
        raisedPosition.copyFrom(resting).addInPlace(new Vector3(0, 0.27, 0));
        loweredPosition.copyFrom(resting);
      } else {
        item.position.copyFrom(resting);
        raisedPosition.copyFrom(resting).addInPlace(new Vector3(0, 0.28, 0));
        loweredPosition.copyFrom(handPosition);
      }
    }
    if (home && (nextAction === 'documents' || nextAction === 'bag')) {
      camera.getViewMatrix(true);
      if (nextAction === 'documents') {
        item.position.copyFrom(raisedPosition);
        lifts.push(liftFrom(passport, home.passportLabel, new Vector3(0.13 / 0.09, 0.19 / 0.125, 1.8)));
        lifts.push(liftFrom(ticket, home.ticketMesh, new Vector3(0.2 / 0.18, 0.12 / 0.079, 1), true));
      } else {
        item.position.copyFrom(raisedPosition);
        lifts.push(liftFrom(item, home.bagAnchor, Vector3.One()));
      }
    }
    stage = 'raise';
    stageSeconds = 0;
    item.setEnabled(true);
    return new Promise<void>((resolve, reject) => { finishAction = resolve; rejectAction = reject; });
  }

  function update(seconds: number) {
    if (!action || !finishAction) return;
    const elapsed = Math.min(seconds, 0.1);
    if (action === 'drink' || action === 'brew-tea') {
      stageSeconds += elapsed;
      if (stageSeconds >= (action === 'drink' ? sipSeconds : brewSeconds)) complete();
      return;
    }
    if (action === 'wash' || action === 'dress' || action === 'wake' || action === 'rise') {
      if (morning.update(action, elapsed)) complete();
      return;
    }
    if (action === 'stow-luggage' || action === 'collect-luggage') {
      const placing = action === 'stow-luggage';
      const t = Math.min(1, (stageSeconds += elapsed) / 1.7);
      moveShelfBag(placing ? t : 1 - t);
      if (t === 1) {
        shelfBag.setEnabled(placing);
        shelfBag.position.copyFrom(shelfPosition);
        complete();
      }
      return;
    }
    const item = actionItems[action];
    if (action === 'phone') {
      const duration = stage === 'raise' ? 1.05 : stage === 'use' ? 0.7 : 0.74;
      const t = Math.min(1, (stageSeconds += elapsed) / duration);
      const u = t * t * (3 - 2 * t);
      if (stage === 'raise') {
        Vector3.LerpToRef(phoneStart, raisedPosition, u, item.position);
        liftArc.scaleAndAddToRef(4 * u * (1 - u), item.position);
        Quaternion.SlerpToRef(flatPhone, raisedPhone, u, item.rotationQuaternion!);
      } else if (stage === 'use') {
        Quaternion.SlerpToRef(raisedPhone, readingPhone, u, item.rotationQuaternion!);
      } else {
        Vector3.LerpToRef(raisedPosition, loweredPosition, u, item.position);
      }
      if (t === 1) {
        stageSeconds = 0;
        if (stage === 'lower') finish(item);
        else stage = stage === 'raise' ? 'use' : 'lower';
      }
      return;
    }
    if (stage === 'raise') {
      if (lifts.length) {
        const t = Math.min(1, (stageSeconds += elapsed) / 0.95);
        for (const lift of lifts) lift(t);
        if (t < 1) return;
        lifts = [];
      } else if (action === 'smoke') {
        stageSeconds += elapsed;
        const t = Math.min(1, stageSeconds / 3.2);
        const ease = t * t * (3 - 2 * t);
        item.position.set(0.22 - 0.10 * ease, -0.53 + 0.36 * ease, 0.40 - 0.04 * ease);
        if (t < 1) return;
      } else if (!moveToward(item.position, raisedPosition, elapsed * 0.9)) return;
      stage = 'use';
      stageSeconds = 0;
      return;
    }
    if (action === 'documents') {
      const t = Math.min(1, (stageSeconds += elapsed) / (stage === 'use' ? 0.68 : 0.72));
      const u = t * t * (3 - 2 * t);
      if (stage === 'use') {
        item.rotation.y = -0.10 + 0.16 * u;
        if (t === 1) { stage = 'lower'; stageSeconds = 0; }
      } else {
        Vector3.LerpToRef(raisedPosition, loweredPosition, u, item.position);
        item.rotation.x = -0.12 - 0.28 * u;
        if (t === 1) finish(item);
      }
      return;
    }
    if (stage === 'use') {
      stageSeconds += elapsed;
      if (action === 'bag' && zipper) zipper.position.x = Math.min(0.19, zipper.position.x + elapsed * 0.62);
      if (action === 'smoke') {
        flame.setEnabled(stageSeconds < 1.2);
        lighter.position.y = -0.04 - Math.min(1, Math.max(0, (stageSeconds - 1.2) / 1.2)) * 0.58;
        lighter.setEnabled(stageSeconds < 2.4);
        if (stageSeconds > 0.5 && !smoke.isStarted()) smoke.start();
        const drawing = stageSeconds > 3 && stageSeconds < 7 || stageSeconds > 9 && stageSeconds < 13;
        moveToward(item.position, drawing ? new Vector3(0.04, -0.09, 0.17) : raisedPosition, elapsed * 0.6);
        ember.emissiveColor.set(drawing ? 2.8 : 1.3, drawing ? 0.6 : 0.17, 0.015);
      }
      const duration = action === 'smoke' ? 16 : action === 'bag' ? 0.7 : 0.18;
      if (stageSeconds >= duration) stage = 'lower';
      return;
    }
    if (!moveToward(item.position, loweredPosition, elapsed * (action === 'smoke' ? 0.16 : 0.9))) return;
    finish(item);
  }

  function finish(item: TransformNode) {
    smoke.stop();
    smoke.reset();
    if (item === beltBag) {
      // Leave the same visible mesh resting on the conveyor after placement.
      item.position.setAll(0);
    } else {
      item.setEnabled(false);
      item.parent = root;
    }
    complete();
  }

  function complete() {
    action = null;
    const resolve = finishAction!;
    finishAction = null;
    rejectAction = null;
    resolve();
  }

  function stop() {
    if (action !== 'smoke') return;
    stage = 'lower';
    flame.setEnabled(false); lighter.setEnabled(false);
    smoke.stop();
    smoke.reset();
  }

  function dispose() {
    smoke.dispose();
    disposed = true;
    Object.values(items).forEach(item => { item.parent = root; });
    root.dispose();
    assets.forEach(asset => asset.dispose());
    surfaces.forEach(surface => surface.dispose(false, true));
    action = null;
    finishAction = null;
    rejectAction?.(new Error('Сцена действий закрыта.'));
    rejectAction = null;
  }

  return { ready, play, stop, update, morning, get holdingDocuments() { return items.documents.isEnabled(); }, get actionTime() { return stageSeconds; }, get busy() { return action !== null; }, get activeAction() { return action; }, get unfoldingBedding() { return false; }, dispose };
}
