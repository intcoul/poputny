import { passingMix, type PassingTrain } from './passing-audio';
import { railBallast } from './rail-ballast.ts';
import { drawnCurtain } from './coach-profile.ts';
import { beltStart, beltEnd, curtainPositions, stripAngle, stripLength } from './conveyor';
import { buildTurnout, firstSleeper, sleeperPitch, trackPose } from './station-turnout';
import { createStationFurnishings } from './station-furnishings';
import { berthMotion, cameraPose, restaurantSeatMotion } from './berth-motion';
import { createTrainSway } from './train-sway';
import { Color3, Color4, ColorCurves, DirectionalLight, Engine, HemisphericLight, Matrix, Quaternion, Mesh, MeshBuilder, SpotLight, Scene, SceneLoader, SceneInstrumentation, ShadowGenerator, HDRCubeTexture, ImageProcessingConfiguration, SSAO2RenderingPipeline, DefaultRenderingPipeline, Texture, PBRMaterial, DynamicTexture, StandardMaterial, TransformNode, UniversalCamera, Vector3, Vector4, Node, Ray, AbstractMesh } from '@babylonjs/core';
import type { Material } from '@babylonjs/core';
import { createBuilders, type Person, type Obstacle } from './world-builders';
import '@babylonjs/loaders/glTF';
import { createPrologue, taxiPassengerSeat } from './prologue';
import { createHomeMorning } from './home-morning';
import { createUnderpass } from './station-underpass';
import { createIslands } from './station-islands';
import { mainPlatformSections, platformPlace, stationFloor, stationTrack, trackX, restoredPlatformX } from './station-walk';
import { addStationDetails } from './station-details';
import { createStationHall } from './station-hall';
import { createStationBoard } from './station-board';
import { shoreBay, shoreExit, shoreSeat, shoreDeparture, shoreOriginZ, cityApproachLane, insideTaxi, bayApproach, taxiRideSeconds, cityJoin, joinSeconds, leavingBay, pickupProgress, pickupSpeed, courtyardPickup, stationPickupLength, stationOrigin, taxiBay } from './taxi-parking';
import { createStationTowns, inStationTown } from './station-towns';
import { createStationApproach } from './station-approach';
import { cabinCenter, tableDepth, berthOffset as ownBerthOffset, berthDepth as ownBerthDepth, cabinFurnitureBlocks, cabinStepZ } from './cabin-passage';
import { poseConductor } from './seated-conductor';
import { addTrainTea, swallowAt } from './conductor-tea';
import { carBounds, createVestibules, jointCenters, jointHalf, restaurantRows } from './train-vestibules';
import { addTrainExterior } from './train-exterior';
import { createTrainInteriorDetails } from './train-interior-details';
import { addTrainVistas, trainLandscapeCharacter } from './train-vistas';
import { createRailwayPassage } from './railway-passages';
import { createFutureLandmark } from './future-landmark';
import { addMoon } from './moon';
import { addGritFilter } from './grit-filter';
import { nearestRouteStation, trainRouteCruiseSpeed, trainRouteDistance, trainRouteSpeed, trainRouteMinute, trainRouteBiome } from './route';
import { createRouteTerrain, routeTerrainHeight, routeRiverBanks, stationYard } from './route-terrain';
import { createDeparture } from './departure';
import { createPassengerActions, type PassengerAction } from './passenger-actions';
import { teaPackingSeconds, teaWalk } from './tea-walk';
import { createTeaLuggage, prepareTeaLuggage } from './tea-luggage';
import { shoreWalk } from './shore-walk';
import { createBeach } from './beach';
import { createAmbientTrain } from './ambient-train';
import type { GameWorld, WorldCallbacks, WorldPose, WorldSnapshot } from './world-contract';
import { STOPS, TIMES } from './content';
import { clock, trainClockRate } from './game';

export async function createWorld(canvas: HTMLCanvasElement, callbacks: WorldCallbacks): Promise<GameWorld> {
  const engine = new Engine(canvas, true, { preserveDrawingBuffer: true, stencil: true, antialias: true });
  engine.setHardwareScalingLevel(Math.max(1.2, window.innerWidth / 1280, window.innerHeight / 800));
  const scene = new Scene(engine);
  scene.clearColor = new Color4(0.005, 0.007, 0.006, 1);
  scene.fogMode = Scene.FOGMODE_EXP2;
  scene.fogDensity = 0.001;
  scene.fogColor = Color3.FromHexString('#131b1c');
  scene.ambientColor = new Color3(0.004, 0.005, 0.005);
  scene.imageProcessingConfiguration.exposure = 1.10;
  scene.imageProcessingConfiguration.contrast = 1.10;
  scene.imageProcessingConfiguration.toneMappingEnabled = true;
  scene.imageProcessingConfiguration.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
  const retroColors = new ColorCurves();
  retroColors.shadowsHue = 265;
  retroColors.shadowsDensity = 36;
  retroColors.shadowsExposure = 4;
  retroColors.midtonesHue = 190;
  retroColors.midtonesDensity = 14;
  retroColors.highlightsHue = 32;
  retroColors.highlightsDensity = 12;
  retroColors.globalSaturation = 6;
  scene.imageProcessingConfiguration.colorCurves = retroColors;
  scene.imageProcessingConfiguration.colorCurvesEnabled = true;
  const nightEnvironment = new HDRCubeTexture('/environment/night.hdr', scene, 128, false, true, false, true);
  scene.environmentTexture = nightEnvironment;
  scene.environmentIntensity = 0.10;
  const camera = new UniversalCamera('Взгляд пассажира', new Vector3(7.7, 1.7, -9.8), scene);
  // Recompute the horizon on every turn, even after an animation has stopped rolling.
  camera.updateUpVectorFromRotation = true;
  camera.inputs.clear();
  camera.minZ = 0.045;
  camera.maxZ = 3200;
  camera.fov = 1.08;
  camera.setTarget(new Vector3(0, 1.5, 7));
  const film = new DefaultRenderingPipeline('Объектив', true, scene, [camera]);
  film.fxaaEnabled = true;
  film.grainEnabled = true;
  film.grain.intensity = 44;
  film.grain.animated = true;
  film.bloomEnabled = true;
  film.bloomThreshold = 1.05;
  film.bloomWeight = 0.15;
  film.bloomKernel = 32;
  const contact = new SSAO2RenderingPipeline('Контактные тени', scene, { ssaoRatio: 0.35, blurRatio: 0.5 }, [camera]);
  contact.radius = 0.38;
  contact.totalStrength = 0.8;
  contact.base = 0;
  contact.samples = 6;
  contact.expensiveBlur = false;
  addGritFilter(camera, engine);
  const daylight = new HemisphericLight('Свет неба', new Vector3(0, 1, 0.1), scene);
  daylight.intensity = 0.20;
  daylight.diffuse.set(0.72, 0.76, 0.78);
  daylight.renderPriority = -2;
  daylight.groundColor = new Color3(0.09, 0.10, 0.11);
  const sun = new DirectionalLight('Лунный свет', new Vector3(-0.55, -0.55, 0.6).normalize(), scene);
  sun.position.set(-12, 16, -8);
  sun.autoUpdateExtends = false;
  sun.orthoLeft = -14; sun.orthoRight = 14; sun.orthoBottom = -12; sun.orthoTop = 12;
  sun.shadowMinZ = 0.1; sun.shadowMaxZ = 60;
  sun.intensity = 3.2;
  sun.renderPriority = -1;
  sun.diffuse = Color3.FromHexString('#a5adb5');
  const fixtureLights = [
    new SpotLight('Ближайший плафон', new Vector3(-0.45, 2.53, 0.7), new Vector3(0, -1, 0), 2.5, 1, scene),
    new SpotLight('Соседний плафон', new Vector3(0.9, 2.53, 2), new Vector3(0, -1, 0), 2.5, 1, scene)
  ];
  const fixturePositions: Vector3[] = [];
  for (const light of fixtureLights) {
    light.diffuse = new Color3(1, 0.74, 0.43);
    light.intensity = 18; light.range = 5.5;
    light.renderPriority = 3;
    light.shadowMinZ = 0.1; light.shadowMaxZ = 7;
  }
  const fixtureShadow = new ShadowGenerator(512, fixtureLights[0]);
  fixtureShadow.usePercentageCloserFiltering = true;
  fixtureShadow.filteringQuality = ShadowGenerator.QUALITY_LOW;
  fixtureShadow.bias = 0.0007;
  fixtureShadow.normalBias = 0.008;
  fixtureShadow.forceBackFacesOnly = true;
  const readingLights = [-1, 1].map(side => {
    const light = new SpotLight(`Бра у полки ${side}`, new Vector3(-1.40, 1.495, 0.7 + side * 1.11), new Vector3(0.18, -1, -side * 0.22), 2.45, 1.2, scene);
    light.diffuse.set(1, 0.73, 0.43);
    light.intensity = 6;
    light.renderPriority = 4;
    light.range = 2.8;
    light.shadowMinZ = 0.08;
    light.shadowMaxZ = 3;
    light.setEnabled(false);
    return light;
  });
  const restaurantLights = [-1, 1].map(side => {
    const light = new SpotLight(`Настольный свет ресторана ${side}`, new Vector3(side * 1.28, 0.99, 40), new Vector3(0, -1, 0), 2.65, 1, scene);
    light.diffuse.set(1, 0.76, 0.42);
    light.intensity = 1.8;
    light.range = 1.8;
    light.renderPriority = 4;
    light.setEnabled(false);
    return light;
  });
  const passingWindowLight = new SpotLight('Отсвет путевого фонаря в купе', new Vector3(-11.8, 3.15, 0), new Vector3(1, -0.13, 0).normalize(), 2.45, 1.2, scene);
  passingWindowLight.diffuse.set(1, 0.71, 0.38);
  passingWindowLight.intensity = 35;
  passingWindowLight.range = 32;
  passingWindowLight.renderPriority = 2;
  passingWindowLight.setEnabled(false);
  const shadows = new ShadowGenerator(1024, sun);
  shadows.usePercentageCloserFiltering = true;
  shadows.filteringQuality = ShadowGenerator.QUALITY_LOW;
  shadows.bias = 0.0002;
  shadows.normalBias = 0.012;
  shadows.darkness = 0.08;
  shadows.forceBackFacesOnly = true;
  const b = createBuilders(scene);
  const { box, roundedBox, piping, curtain, cylinder, sphere, sign, material } = b;
  b.lamp.emissiveColor.set(2.1, 1.35, 0.55);
  const readingShades = [-1, 1].map(side => b.lamp.clone(`Тёплое стекло бра ${side}`));
  const platformShade = b.lamp.clone('Медовый плафон перрона');
  const greenPlatformShade = b.lamp.clone('Старый зеленоватый плафон');
  greenPlatformShade.emissiveColor.set(1.3, 1.65, 0.93);
  const worldRoot = new TransformNode('Вокзал и железная дорога', scene);
  const beach = createBeach(scene, worldRoot);
  const train = new TransformNode('Поезд 028 · Попутный', scene);
  let trainDepartureOffset = 0;
  const station = new TransformNode('Вокзал', scene);
  const platformLight = new SpotLight('Свет ближайшего плафона перрона', new Vector3(6.2, 3.78, -4), new Vector3(0, -1, 0), 2.5, 1.2, scene);
  platformLight.parent = station;
  platformLight.diffuse = new Color3(1, 0.76, 0.43);
  platformLight.intensity = 35;
  platformLight.range = 19;
  platformLight.renderPriority = 3;
  const nextPlatformLight = new SpotLight('Свет соседнего плафона перрона', new Vector3(6.2, 3.78, 9), new Vector3(0, -1, 0), 2.5, 1.2, scene);
  nextPlatformLight.parent = station;
  nextPlatformLight.diffuse.set(1, 0.76, 0.43);
  nextPlatformLight.intensity = 35;
  nextPlatformLight.range = 19;
  nextPlatformLight.renderPriority = 3;
  const lampDrift = [
    { light: readingLights[0], shade: readingShades[0], intensity: 6, brightness: 1, target: 1, remaining: 1.7 },
    { light: readingLights[1], shade: readingShades[1], intensity: 6, brightness: 1, target: 1, remaining: 3.9 },
    { light: platformLight, shade: platformShade, intensity: 35, brightness: 1, target: 1, remaining: 5.2 }
  ];
  const landscape = new TransformNode('Мир за окном', scene);
  for (const root of [train, station, landscape]) root.parent = worldRoot;
  passingWindowLight.parent = worldRoot;
  for (const light of [...fixtureLights, ...restaurantLights, ...readingLights]) light.parent = train;
  const sleepers = new TransformNode('Шпалы вдоль пути', scene);
  sleepers.parent = landscape;
  const windowCurtain = new TransformNode('Штора вашего купе', scene);
  windowCurtain.parent = train;
  windowCurtain.position.set(-1.46, 2.29, 0.7);
  let curtainAmount = 0.015;
  // Eyes rest just in front of the upright lower pillow or above the flat upper pillow.
  const pillowView = {
    lie: new Vector3(-1.14, 0.95, cabinCenter + ownBerthOffset - 0.18),
    upper: new Vector3(-1.25, 2.20, cabinCenter + ownBerthOffset - 0.13)
  };
  const ownLuggage = new TransformNode('Личная сумка на верхней полке', scene);
  ownLuggage.parent = train;
  ownLuggage.setEnabled(false);
  ownLuggage.position.set(-0.40, 1.944, cabinCenter - ownBerthOffset);
  const bedding = new TransformNode('Расстеленная постель', scene);
  bedding.parent = train;
  const staff: Person[] = [];
  const sceneryChunks: TransformNode[] = [];
  const chunkSegments: number[] = [];
  const sceneryModels: { node: TransformNode; index: number; side: number; scale: Vector3 }[] = [];
  const nearFoliageObjects: TransformNode[] = [];
  const villageObjects: TransformNode[] = [];
  const trackLampChunks: TransformNode[] = [];
  const lineSupports: TransformNode[] = [];
  const forestObjects: TransformNode[] = [];
  const cityObjects: TransformNode[] = [];
  const riverObjects: TransformNode[] = [];
  const fieldObjects: TransformNode[] = [];
  let active = false;
  let preparingScene = false;
  let preparedScene = '';
  let boardingInYard = false;
  let readyMeshes: AbstractMesh[] = [];
  let renderedReadyFrame = false;
  const shaderSettings = new Map<Material, boolean>();
  let location: WorldSnapshot['location'] = 'station';
  let focusedId: string | null = null;
  let focusedLabel = '';
  let focusedPosition: Vector3 | null = null;
  let lastInteraction: { id: string; position: Vector3 | null } | null = null;
  const stationSeats: { position: Vector3; target: Vector3 }[] = [];
  const restaurantSeats: { position: Vector3; target: Vector3 }[] = [];
  type Cabin = { id: string; center: number; own: boolean; door: TransformNode; width: number; open: boolean; obstacle: Obstacle };
  const cabins: Cabin[] = [];
  const ceilingLamps = new Map<Vector3, { id: string; shade: PBRMaterial; cabin: Cabin }>();
  const switchIvory = material('Слоновая кость выключателя', '#e3d6b9');
  switchIvory.emissiveColor.set(0.13, 0.115, 0.085);
  const locator = material('Янтарная метка выключателя', '#e9ab5b');
  locator.emissiveColor.set(1.15, 0.46, 0.09);
  const compartmentSeats: { position: Vector3; target: Vector3; own: boolean; cabin: Cabin }[] = [];
  let view: 'walk' | 'sit' | 'lie' | 'upper' | 'board' = 'walk';
  const walkingPosition = camera.position.clone();
  const walkingRotation = camera.rotation.clone();
  let currentPlace = 'Перрон';
  let lastStation = '';
  let distanceSinceStep = 0;
  let walkingCameraOffset = 0;
  let footHeight = 0;
  let homeArea: WorldSnapshot['homeArea'] = 'apartment';
  let latestSnapshot: WorldSnapshot | null = null;
  let trainDoorOpen = false;
  const keys = new Set<string>();
  const tableVeneer = b.wood.clone('Тёплый матовый шпон столика');
  tableVeneer.albedoColor.set(0.84, 0.69, 0.49);
  tableVeneer.roughness = 0.56;
  tableVeneer.clearCoat.isEnabled = true;
  tableVeneer.clearCoat.intensity = 0.22;
  tableVeneer.clearCoat.roughness = 0.32;
  const linenMaterial = material('Дорожный плед', '#514b41', 0.95);
  linenMaterial.bumpTexture = new Texture('/textures/linen-normal.jpg', scene);
  linenMaterial.bumpTexture.level = 0.55;
  linenMaterial.sheen.isEnabled = true; linenMaterial.sheen.intensity = 0.3;
  const curtainMaterial = material('Плотная оконная ткань', '#9c927c', 0.90);
  curtainMaterial.bumpTexture = new Texture('/textures/linen-normal.jpg', scene);
  curtainMaterial.bumpTexture.level = 0.4;
  curtainMaterial.sheen.isEnabled = true; curtainMaterial.sheen.intensity = 0.45;
  const compartmentPanels = material('Тёплые панели купе', '#c7bdab', 0.72);
  const compartmentUpholstery = material('Матовая обивка купе', '#484e48', 0.95);
  compartmentUpholstery.bumpTexture = b.blue.bumpTexture;
  compartmentUpholstery.metallicTexture = b.blue.metallicTexture;
  compartmentUpholstery.useRoughnessFromMetallicTextureAlpha = false;
  compartmentUpholstery.useRoughnessFromMetallicTextureGreen = true;
  compartmentUpholstery.useMetallnessFromMetallicTextureBlue = false;
  compartmentUpholstery.sheen.isEnabled = true;
  compartmentUpholstery.sheen.intensity = 0.18;
  const compartmentPiping = material('Кант матовой обивки', '#77756a', 0.9);
  const windowProfile = material('Тёплый сатинированный профиль окна', '#ac9875', 0.40, 0.60);
  const blindFabric = material('Полотно рулонной шторы', '#aaa798', 0.95);
  const interior = createTrainInteriorDetails(scene, train, b, compartmentPanels);
  const asphalt = material('Асфальт платформы', '#666f69');
  const concrete = material('Бетон платформы', '#a9aaa0');
  const ballast = railBallast(scene, 'Каменная насыпь', 600, 4.75);
  asphalt.albedoTexture = new Texture('/textures/asphalt-albedo.jpg', scene);
  asphalt.bumpTexture = new Texture('/textures/asphalt-normal.jpg', scene);
  asphalt.bumpTexture.level = 0.35;
  asphalt.bumpTexture.gammaSpace = false;
  asphalt.metallicTexture = new Texture('/textures/asphalt-roughness.jpg', scene);
  asphalt.metallicTexture.gammaSpace = false;
  asphalt.useRoughnessFromMetallicTextureAlpha = false;
  asphalt.useRoughnessFromMetallicTextureGreen = true;
  asphalt.useMetallnessFromMetallicTextureBlue = false;
  for (const texture of [asphalt.albedoTexture, asphalt.bumpTexture, asphalt.metallicTexture] as Texture[]) {
    texture.uScale = 49;
    texture.vScale = 6;
    texture.anisotropicFilteringLevel = 8;
  }
  asphalt.albedoColor.set(0.46, 0.48, 0.45);
  asphalt.roughness = 0.56;
  asphalt.clearCoat.isEnabled = true;
  asphalt.clearCoat.intensity = 0.18;
  asphalt.clearCoat.roughness = 0.28;
  const paleYellow = material('Тактильная линия', '#d5b964');
  const grass = material('Земля вдоль пути', '#899278');
  const groundColor = new Texture('/textures/ground-albedo.jpg', scene);
  const groundNormal = new Texture('/textures/ground-normal.jpg', scene);
  const groundRoughness = new Texture('/textures/ground-roughness.jpg', scene);
  for (const texture of [groundColor, groundNormal, groundRoughness]) { texture.uScale = 100; texture.vScale = 100; }
  groundNormal.gammaSpace = false; groundNormal.level = 0.24; groundRoughness.gammaSpace = false;
  grass.albedoTexture = groundColor; grass.bumpTexture = groundNormal; grass.metallicTexture = groundRoughness;
  grass.useRoughnessFromMetallicTextureAlpha = false; grass.useRoughnessFromMetallicTextureGreen = true; grass.useMetallnessFromMetallicTextureBlue = false;
  grass.albedoColor.set(0.72, 0.83, 0.62);
  const vergeTexture = groundColor.clone();
  vergeTexture.uScale = 13;
  vergeTexture.vScale = 4.6;

  const building = material('Штукатурка зданий', '#bdb6a2');
  const roofMaterial = material('Матовая кровля домов', '#626b65');

  const compartmentCenters = [[-6.5, -2.9, 0.7, 4.3, 7.9], [17.7, 21.3, 24.9, 28.5]];
  // Keep the player's blind independent of the other passengers' curtains.
  const drawnWindows = new Set([compartmentCenters[0][1], compartmentCenters[0][4], compartmentCenters[1][1], compartmentCenters[1][2]]);

  b.setGroup(train);
  for (const start of [-12, 12, 36]) {
    const { near: bodyNear, far: bodyFar } = carBounds(start);
    const center = (bodyNear + bodyFar) / 2;
    box('Пол вагона', 3.55, 0.20, bodyFar - bodyNear, 0, -0.10, center, b.floor);
    box('Светлый потолок', 3.55, 0.12, bodyFar - bodyNear, 0, 2.7, center, b.cream);
    box('Подрамник вагона', 3.05, 0.18, bodyFar - bodyNear, 0, -0.22, center, b.rubber);
    for (const wheelZ of [start + 3, start + 4.1, start + 19.9, start + 21]) {
      for (const side of [-1, 1]) {
        const wheel = cylinder('Колесо', 0.72, 0.18, side * 0.78, -0.39, wheelZ, b.rubber, 16);
        wheel.rotation.z = Math.PI / 2;
        const hub = cylinder('Ступица', 0.3, 0.22, side * 0.78, -0.39, wheelZ, b.chrome, 12);
        hub.rotation.z = Math.PI / 2;
      }
    }
    for (const side of [-1, 1]) {
      const entrySide = start === -12 && side === 1;
      const sections = entrySide ? [[bodyNear, -11.25], [-10.15, bodyFar]] : [[bodyNear, bodyFar]];
      for (const [near, far] of sections) {
        const length = far - near;
        const sectionCenter = (near + far) / 2;
        box('Подоконная стенка', 0.16, 0.82, length, side * 1.75, 0.41, sectionCenter, b.cream, true);
        if (side === -1 && start === -12 && near < 1.575 && far > -0.175) {
          const openingNear = Math.max(near, -0.175);
          const openingFar = Math.min(far, 1.575);
          if (openingNear > near) box('Панель над окном', 0.16, 0.65, openingNear - near, side * 1.75, 2.38, (near + openingNear) / 2, b.cream);
          box('Панель над окном своей полки', 0.16, 0.25, openingFar - openingNear, side * 1.75, 2.565, (openingNear + openingFar) / 2, b.cream);
          if (far > openingFar) box('Панель над окном', 0.16, 0.65, far - openingFar, side * 1.75, 2.38, (openingFar + far) / 2, b.cream);
        } else box('Панель над окном', 0.16, 0.65, length, side * 1.75, 2.38, sectionCenter, b.cream);
        box('Накладка под окнами', 0.04, 0.10, length, side * 1.65, 0.86, sectionCenter, windowProfile);
        box('Плинтус вагона', 0.07, 0.10, length, side * 1.69, 0.07, sectionCenter, b.chrome);
        box('Наружная красная полоса', 0.06, 0.20, length, side * 1.81, 0.5, sectionCenter, b.red);
      }
      if (entrySide) box('Панель над боковой дверью', 0.16, 0.455, 1.1, 1.75, 2.4775, -10.7, b.cream);
      let windowCenters = start === -12 ? [-10.63, ...compartmentCenters[0]] : start === 12 ? [14.9, ...compartmentCenters[1], 31.25] : [...restaurantRows];
      if (entrySide) windowCenters = windowCenters.filter(center => center > -9.4);
      if (start === 12 && side === -1) windowCenters = windowCenters.filter(center => center < 30);
      function fillWindowWall(from: number, to: number) {
        for (const [sectionStart, sectionEnd] of sections) {
          const near = Math.max(from, sectionStart);
          const far = Math.min(to, sectionEnd);
          if (far > near) box('Простенок между оконными проёмами', 0.17, 1.25, far - near, side * 1.75, 1.43, (near + far) / 2, b.cream);
        }
      }
      let wallStart = bodyNear;
      for (const windowZ of windowCenters) {
        if (start === 12 && side === 1 && windowZ === 14.9) {
          fillWindowWall(wallStart, windowZ - 0.27);
          wallStart = windowZ + 0.27;
          continue;
        }
        fillWindowWall(wallStart, windowZ - 0.875);
        wallStart = windowZ + 0.875;
        const homeWindow = side === -1 && Math.abs(windowZ - 0.7) < 0.01;
        const frameX = side * 1.66;
        if (!homeWindow) {
          roundedBox('Верхний профиль окна', 0.085, 0.075, 1.84, 0.014, frameX, 2.04, windowZ, b.trim);
          roundedBox('Нижний профиль окна', 0.11, 0.075, 1.84, 0.014, frameX, 0.86, windowZ, b.trim);
          roundedBox('Передний профиль окна', 0.085, 1.18, 0.065, 0.012, frameX, 1.45, windowZ - 0.88, b.trim);
          roundedBox('Задний профиль окна', 0.085, 1.18, 0.065, 0.012, frameX, 1.45, windowZ + 0.88, b.trim);
          box('Резиновое уплотнение сверху', 0.018, 0.018, 1.72, side * 1.61, 1.993, windowZ, b.rubber);
          box('Резиновое уплотнение снизу', 0.018, 0.018, 1.72, side * 1.61, 0.904, windowZ, b.rubber);
          for (const edge of [-1, 1]) {
            box('Боковое уплотнение', 0.018, 1.09, 0.018, side * 1.61, 1.45, windowZ + edge * 0.838, b.rubber);
            roundedBox('Замок форточки', 0.055, 0.11, 0.05, 0.012, side * 1.59, 1.91, windowZ + edge * 0.70, b.chrome);
            const screw = cylinder('Винт оконной рамы', 0.016, 0.012, side * 1.61, 1.79, windowZ + edge * 0.876, b.chrome, 10);
            screw.rotation.z = Math.PI / 2;
          }
        }
        box('Стекло', 0.012, homeWindow ? 1.43 : 1.15, 1.75, side * 1.72, homeWindow ? 1.59 : 1.45, windowZ, b.glass, false, homeWindow ? 'window' : start === 36 ? 'restaurant-seat' : undefined, homeWindow ? 'Посмотреть в окно' : 'Сесть у окна');
        if (side === 1) {
          roundedBox('Поручень вдоль коридора', 0.035, 0.035, 1.57, 0.012, 1.54, 1.03, windowZ, b.chrome);
          for (const edge of [-1, 1]) roundedBox('Крепление поручня к стене', 0.12, 0.035, 0.035, 0.009, 1.60, 1.03, windowZ + edge * 0.65, b.chrome);
        }
        if (!homeWindow) box('Форточка', 0.04, 0.025, 1.75, frameX, 1.83, windowZ, b.chrome);
        if (homeWindow) {
          interior.windowFrame(windowZ, windowProfile);
          box('Шпон под окном купе', 0.055, 0.10, 2.45, -1.62, 0.82, windowZ, tableVeneer);
          interior.woodGrain(roundedBox('Подоконник купе', 0.18, 0.055, 1.86, 0.022, -1.60, 0.85, windowZ, tableVeneer));
          roundedBox('Кассета рулонной шторы', 0.18, 0.18, 1.87, 0.035, -1.59, 2.41, windowZ, compartmentPanels);
          roundedBox('Сложенная рулонная штора', 0.07, 0.23, 1.73, 0.018, -1.48, 2.42, windowZ, blindFabric);
          for (const foldY of [2.34, 2.40, 2.46]) {
            const fold = cylinder('Мягкий сгиб шторы', 0.035, 1.74, -1.43, foldY, windowZ, blindFabric, 16);
            fold.rotation.x = Math.PI / 2;
          }
          const clothRows: Vector3[][] = [];
          for (let row = 0; row <= 8; row++) {
            const points: Vector3[] = [];
            for (let column = 0; column <= 20; column++) points.push(new Vector3(column % 2 * 0.006, -row * 0.1775, -0.87 + column * 0.087));
            clothRows.push(points);
          }
          const cloth = MeshBuilder.CreateRibbon('Полотно оконной шторы', { pathArray: clothRows, sideOrientation: Mesh.DOUBLESIDE }, scene);
          cloth.material = blindFabric;
          cloth.parent = windowCurtain;
          cloth.scaling.y = curtainAmount;
          cloth.receiveShadows = true;
          b.interactive(cloth, 'window-curtain', 'Опустить штору');
          b.setGroup(windowCurtain);
          const blindRail = cylinder('Нижняя планка шторы', 0.035, 1.77, 0, -1.42 * curtainAmount, 0, b.trim, 16, 'window-curtain', 'Штора у окна');
          blindRail.rotation.x = Math.PI / 2;
          b.setGroup(train);
          cylinder('Шнур управления шторой', 0.008, 0.34, -1.44, 1.88, windowZ + 0.93, b.white, 8, 'window-curtain', 'Опустить штору');
          roundedBox('Ручка шнура шторы', 0.025, 0.07, 0.025, 0.008, -1.44, 1.70, windowZ + 0.93, windowProfile, false, 'window-curtain', 'Опустить штору');
        }
        if (side === -1) {
          roundedBox('Рамка конвектора', 0.06, 0.34, 1.42, 0.015, -1.64, 0.38, windowZ, b.trim);
          box('Тень за решёткой отопления', 0.015, 0.27, 1.34, -1.601, 0.38, windowZ, b.rubber);
          for (let fin = 0; fin < 5; fin++) {
            const louver = box('Наклонная ламель решётки отопления', 0.038, 0.018, 1.30, -1.578, 0.275 + fin * 0.05, windowZ, b.cream);
            louver.rotation.z = -0.32;
          }
          for (const edge of [-1, 1]) box('Стойка съёмной решётки отопления', 0.025, 0.27, 0.018, -1.58, 0.38, windowZ + edge * 0.43, b.trim);
          if (!homeWindow) {
            if (drawnWindows.has(windowZ)) {
              for (const edge of [-1, 1]) {
                const panel = MeshBuilder.CreateRibbon('Задёрнутая штора купе', {
                  pathArray: drawnCurtain(edge), sideOrientation: Mesh.DOUBLESIDE
                }, scene);
                panel.position.set(-1.52, 0, windowZ);
                panel.parent = train;
                panel.material = curtainMaterial;
                panel.receiveShadows = true;
                panel.isPickable = false;
              }
            } else {
              curtain('Собранная штора слева', -1.54, 1.46, windowZ - 0.76, curtainMaterial);
              curtain('Собранная штора справа', -1.54, 1.46, windowZ + 0.76, curtainMaterial, true);
              roundedBox('Подхват шторы', 0.06, 0.055, 0.26, 0.012, -1.49, 1.41, windowZ - 0.76, b.blueLight);
              roundedBox('Подхват шторы', 0.06, 0.055, 0.26, 0.012, -1.49, 1.41, windowZ + 0.76, b.blueLight);
            }
            const rail = cylinder('Карниз штор', 0.021, 1.85, -1.50, 2.08, windowZ, b.chrome, 12);
            rail.rotation.x = Math.PI / 2;
          }
        }
      }
      fillWindowWall(wallStart, bodyFar);
    }
    for (let z = Math.max(start + 2, bodyNear + 0.42); z < bodyFar - 0.34; z += 4) {
      fixturePositions.push(new Vector3(0.9, 2.53, z));
      roundedBox('Корпус потолочного светильника', 0.48, 0.065, 0.68, 0.025, 0.9, 2.62, z, b.trim);
      roundedBox('Рассеиватель потолочного светильника', 0.41, 0.025, 0.60, 0.012, 0.9, 2.58, z, b.lamp);
      box('Решётка вентиляции', 0.32, 0.02, 0.40, -0.3, 2.62, z, b.trim);
    }
    for (const edge of [bodyNear, bodyFar]) {
      if (edge > 59) continue;
      box('Тамбурная перегородка', 2.35, 2.6, 0.1, -0.55, 1.3, edge, compartmentPanels, true);
      if (edge < 0) box('Верх двери тамбура', 0.98, 0.4, 0.12, 1.15, 2.45, edge, b.cream);
      box('Порог перехода', 0.98, 0.02, 0.25, 1.15, 0.015, edge, b.chrome);
    }
  }
  box('Закрытая дверь в начало состава', 0.9, 2.35, 0.09, 1.13, 1.18, -11.86, compartmentPanels, true);
  const vestibules = createVestibules(scene, train, b);
  box('Ровный порог боковой двери', 0.96, 0.08, 1.10, 2.23, -0.04, -10.7, b.chrome);
  for (const z of [-11.285, -10.115]) roundedBox('Боковой наличник входной двери', 0.12, 2.30, 0.055, 0.012, 1.80, 1.15, z, windowProfile);
  roundedBox('Верхний наличник входной двери', 0.12, 0.06, 1.22, 0.012, 1.80, 2.28, -10.7, windowProfile);
  const trainEntryDoor = new TransformNode('Боковая дверь вагона', scene);
  trainEntryDoor.parent = train;
  trainEntryDoor.position.set(1.75, 0, -11.25);
  trainEntryDoor.metadata = { interaction: 'train-door', label: 'Боковая дверь вагона' };
  b.setGroup(trainEntryDoor);
  roundedBox('Нижняя панель боковой двери', 0.09, 1.00, 1.06, 0.018, 0.055, 0.51, 0.55, compartmentPanels, false, 'train-door', 'Открыть дверь вагона');
  roundedBox('Верхняя панель боковой двери', 0.09, 0.25, 1.06, 0.018, 0.055, 2.11, 0.55, compartmentPanels, false, 'train-door', 'Открыть дверь вагона');
  for (const z of [0.08, 1.02]) roundedBox('Стойка окна входной двери', 0.09, 1.00, 0.12, 0.015, 0.055, 1.50, z, compartmentPanels, false, 'train-door', 'Открыть дверь вагона');
  box('Стекло входной двери', 0.015, 0.95, 0.82, 0.055, 1.50, 0.55, b.glass, false, 'train-door', 'Открыть дверь вагона');
  box('Красная полоса входной двери', 0.015, 0.20, 1.06, 0.108, 0.50, 0.55, b.red, false, 'train-door', 'Открыть дверь вагона');
  for (const x of [-0.01, 0.13]) {
    roundedBox('Накладка ручки входной двери', 0.018, 0.20, 0.065, 0.01, x, 1.10, 0.92, b.chrome, false, 'train-door', 'Открыть дверь вагона');
    roundedBox('Ручка входной двери', 0.065, 0.035, 0.17, 0.012, x, 1.10, 0.86, b.chrome, false, 'train-door', 'Открыть дверь вагона');
  }
  b.setGroup(train);

  const teaTable = new Vector3(-1.16, 0.843, cabinCenter + 0.16);
  function compartment(center: number, number: number, isHome = false) {
    const wallOffset = isHome ? 1.25 : 1.68;
    const berthOffset = isHome ? ownBerthOffset : 1.12;
    const berthDepth = isHome ? ownBerthDepth : 0.70;
    const upperBerthHeight = isHome ? 1.76 : 1.91;
    const seatSurface = isHome ? compartmentUpholstery : b.blue;
    const seamSurface = isHome ? compartmentPiping : b.blueLight;
    const door = new TransformNode(`Раздвижная дверь купе ${number}`, scene);
    door.parent = train;
    const doorWidth = isHome ? 1.14 : 1.48;
    const id = `compartment-door-${center < 12 ? '07' : '08'}-${number}`;
    door.metadata = { interaction: id, label: 'Дверь купе' };
    const obstacle = { left: 0.67, right: 0.75, near: center, far: center };
    const cabin: Cabin = { id, center, own: isHome, door, width: doorWidth, open: isHome, obstacle };
    cabins.push(cabin);
    b.walls.push(obstacle);
    door.position.set(0.71, 0, center + (isHome ? doorWidth + 0.05 : 0));
    b.setGroup(door);
    roundedBox('Нижняя филёнка раздвижной двери', 0.055, 1.13, doorWidth, 0.018, 0, 0.565, 0, compartmentPanels, false, id, 'Дверь купе');
    roundedBox('Верхняя филёнка раздвижной двери', 0.055, 0.28, doorWidth, 0.015, 0, 1.98, 0, compartmentPanels, false, id, 'Дверь купе');
    for (const side of [-1, 1]) roundedBox('Боковая обвязка двери купе', 0.055, 0.76, 0.075, 0.014, 0, 1.49, side * (doorWidth / 2 - 0.0375), compartmentPanels, false, id, 'Дверь купе');
    box('Стекло раздвижной двери', 0.018, 0.72, doorWidth - 0.15, 0, 1.49, 0, b.glass, false, id, 'Дверь купе');
    for (const side of [-1, 1]) roundedBox('Утопленная ручка купейной двери', 0.012, 0.17, 0.045, 0.009, side * 0.034, 1.02, -doorWidth / 2 + 0.12, b.trim, false, id, 'Дверь купе');
    for (const side of [-1, 1]) {
      box('Нижний торцевой профиль двери', 0.012, 0.055, doorWidth - 0.04, side * 0.033, 0.04, 0, b.trim, false, id, 'Дверь купе');
      const lock = cylinder('Личинка дверного замка', 0.03, 0.012, side * 0.04, 0.90, -doorWidth / 2 + 0.12, b.chrome, 12);
      lock.rotation.z = Math.PI / 2;
      b.interactive(lock, id, 'Дверь купе');
      for (const y of [0.13, 2.04]) {
        const screw = cylinder('Винт обвязки купейной двери', 0.015, 0.008, side * 0.032, y, doorWidth / 2 - 0.08, b.chrome, 8);
        screw.rotation.z = Math.PI / 2;
      }
    }
    b.setGroup(train);
    roundedBox('Верхняя направляющая двери купе', 0.06, 0.035, doorWidth * 2 + 0.08, 0.008, 0.71, 2.15, center + doorWidth / 2, b.trim);
    roundedBox('Внутренняя ручка двери купе', 0.065, 0.18, 0.11, 0.012, 0.57, 1.12, center + (isHome ? -0.48 : doorWidth / 2 + 0.06), b.chrome, false, id, 'Закрыть дверь купе');
    const fixture = new Vector3(-0.45, 2.53, center);
    const switchId = id.replace('compartment-door-', 'ceiling-light-');
    const shade = b.lamp.clone('Потолочный плафон ' + id);
    fixturePositions.push(fixture);
    ceilingLamps.set(fixture, { id: switchId, shade, cabin });
    // Facing the door from the window, the right berth is on the −Z side.
    const switchZ = center - doorWidth / 2 - 0.17;
    roundedBox('Рамка выключателя', 0.033, 0.22, 0.17, 0.012, 0.587, 1.40, switchZ, b.trim, false, switchId);
    roundedBox('Клавиша общего света', 0.034, 0.174, 0.131, 0.011, 0.56, 1.40, switchZ, switchIvory, false, switchId);
    roundedBox('Световая метка', 0.005, 0.012, 0.052, 0.002, 0.542, 1.445, switchZ, locator, false, switchId);
    roundedBox('Рамка плафона купе', 0.48, 0.065, 0.68, 0.025, -0.45, 2.62, center, b.trim);
    roundedBox('Молочное стекло плафона', 0.41, 0.025, 0.60, 0.012, -0.45, 2.58, center, shade);
    for (const edge of [-1, 1]) {
      box('Перегородка купе', 2.30, 2.6, 0.09, -0.54, 1.30, center + edge * wallOffset, compartmentPanels, true);
      roundedBox('Алюминиевый торец перегородки', 0.035, 2.52, 0.055, 0.009, 0.62, 1.26, center + edge * wallOffset, b.trim);
      box('Стык панелей перегородки', 0.008, 2.42, 0.008, -0.48, 1.30, center + edge * (wallOffset - 0.05), isHome ? windowProfile : b.darkWood);
      interior.wallPanel(center, edge, wallOffset);
      for (const supportX of [-1.31, 0.20]) roundedBox('Крепление верхней полки', 0.055, 0.20, 0.09, 0.012, supportX, upperBerthHeight - 0.13, center + edge * (wallOffset - 0.14), b.chrome);
      const own = isHome && edge === 1;
      const id = own ? 'berth' : 'seat';
      const label = own ? 'Ваша полка · место 9' : `Сесть на нижнюю полку · место ${number + (edge === 1 ? 0 : 2)}`;
      compartmentSeats.push({ position: new Vector3(-1.10, 1.27, center + edge * berthOffset), target: new Vector3(-1.5, 1.25, center), own, cabin });
      box('Основание нижней полки', 2.07, 0.15, berthDepth - 0.01, -0.58, 0.39, center + edge * berthOffset, isHome ? b.trim : b.darkWood, !isHome, id, label);
      roundedBox('Мягкая нижняя полка', 2.08, 0.16, berthDepth, 0.065, -0.58, 0.54, center + edge * berthOffset, seatSurface, false, id, label);
      piping('Кант нижней полки', 1.98, berthDepth - 0.10, -0.58, 0.597, center + edge * berthOffset, seamSurface);
      const shelfId = isHome ? (own ? 'upper-berth' : 'luggage-shelf') : undefined;
      const shelfLabel = own ? 'Залезть на верхнюю полку' : 'Положить сумку на верхнюю полку';
      roundedBox('Основание верхней полки', 2.08, 0.10, berthDepth - 0.04, 0.018, -0.58, upperBerthHeight, center + edge * berthOffset, isHome ? windowProfile : b.wood, false, shelfId, shelfLabel);
      roundedBox('Верхняя полка', 2.06, 0.15, berthDepth - 0.02, 0.055, -0.58, upperBerthHeight + 0.105, center + edge * berthOffset, seatSurface, false, shelfId, shelfLabel);
      piping('Кант верхней полки', 1.98, berthDepth - 0.10, -0.58, upperBerthHeight + 0.155, center + edge * berthOffset, seamSurface);
      interior.upperBerth(center, edge, berthOffset, berthDepth, upperBerthHeight, isHome);
      for (const side of [-1, 1]) {
        const edgeZ = center + edge * berthOffset + side * (berthDepth / 2 - 0.045);
        roundedBox('Продольная рамка основания полки', 2.02, 0.045, 0.035, 0.007, -0.58, upperBerthHeight - 0.045, edgeZ, b.trim, false, shelfId, shelfLabel);
        box('Нижняя кромка обивки сиденья', 1.96, 0.012, 0.012, -0.58, 0.486, edgeZ, seamSurface);
      }
      for (const supportX of [-1.29, 0.17]) {
        box('Монтажная пластина полки', 0.12, 0.24, 0.018, supportX, upperBerthHeight - 0.14, center + edge * (wallOffset - 0.07), b.trim);
        for (const boltY of [upperBerthHeight - 0.21, upperBerthHeight - 0.07]) {
          const bolt = cylinder('Головка винта крепления полки', 0.022, 0.012, supportX, boltY, center + edge * (wallOffset - 0.085), b.chrome, 6);
          bolt.rotation.x = Math.PI / 2;
        }
        const support = roundedBox('Подкос верхней полки', 0.035, 0.34, 0.035, 0.005, supportX, upperBerthHeight - 0.18, center + edge * (berthOffset + 0.12), b.trim);
        support.rotation.x = edge * 0.65;
        const hinge = cylinder('Ось откидной полки', 0.045, 0.17, supportX, upperBerthHeight - 0.025, center + edge * (wallOffset - 0.13), b.chrome, 12);
        hinge.rotation.z = Math.PI / 2;
      }
      for (const seamX of [-1.15, -0.02]) {
        box('Поперечный шов матраса', 0.006, 0.005, berthDepth - 0.14, seamX, upperBerthHeight + 0.181, center + edge * berthOffset, seamSurface);
      }
      const fittingsZ = center + edge * (wallOffset - 0.07);
      roundedBox('Пластина крючка для одежды', 0.055, 0.13, 0.018, 0.008, 0.22, 1.40, fittingsZ, b.trim);
      const hookArm = cylinder('Вылет крючка для одежды', 0.018, 0.085, 0.22, 1.37, fittingsZ - edge * 0.045, b.chrome, 8);
      hookArm.rotation.x = Math.PI / 2;
      cylinder('Загиб крючка для одежды', 0.018, 0.045, 0.22, 1.39, fittingsZ - edge * 0.085, b.chrome, 8);
      sphere('Закругление крючка', 0.028, 0.22, 1.418, fittingsZ - edge * 0.085, b.chrome);
      roundedBox('Рамка кармана для личных вещей', 0.42, 0.035, 0.035, 0.008, -0.62, 1.44, fittingsZ - edge * 0.04, b.trim);
      for (const pocketX of [-0.81, -0.43]) box('Боковая планка сетчатого кармана', 0.018, 0.23, 0.03, pocketX, 1.33, fittingsZ - edge * 0.025, b.trim);
      for (let thread = 0; thread < 7; thread++) box('Вертикальная нить кармана', 0.004, 0.20, 0.006, -0.79 + thread * 0.057, 1.33, fittingsZ - edge * 0.04, b.rubber);
      for (let thread = 0; thread < 4; thread++) box('Поперечная нить кармана', 0.38, 0.004, 0.006, -0.62, 1.24 + thread * 0.055, fittingsZ - edge * 0.044, b.rubber);
      roundedBox('Мягкая спинка', 2.05, 0.44, 0.09, 0.025, -0.58, 0.88, center + edge * (wallOffset - 0.10), seatSurface);
      for (const seamX of [-1.12, -0.58, -0.04]) box('Строчка спинки', 0.003, 0.36, 0.005, seamX, 0.88, center + edge * (wallOffset - 0.15), seamSurface);
      cylinder('Поручень верхней полки', 0.025, 0.25, 0.36, upperBerthHeight + 0.25, center + edge * (berthOffset - 0.25), b.chrome, 8);
      if (isHome) {
        const switchId = edge === 1 ? 'reading-light' : 'opposite-light';
        roundedBox('Клавиша бра', 0.065, 0.075, 0.025, 0.008, -1.24, 1.44, center + edge * 1.18, b.trim, false, switchId);
        roundedBox('Крепление бра', 0.12, 0.16, 0.045, 0.018, -1.40, 1.55, center + edge * 1.18, windowProfile, false, switchId);
        roundedBox('Кожух лампы для чтения', 0.20, 0.09, 0.13, 0.025, -1.40, 1.57, center + edge * 1.12, compartmentPanels, false, switchId);
        roundedBox('Тёплый рассеиватель бра', 0.15, 0.014, 0.08, 0.006, -1.40, 1.518, center + edge * 1.11, readingShades[edge === -1 ? 0 : 1], false, switchId);
        roundedBox('Розетка у изголовья', 0.035, 0.13, 0.11, 0.008, -1.635, 1.36, center + edge * 1.10, compartmentPanels);
        for (const socketZ of [-0.018, 0.018]) {
          const socket = cylinder('Контакт розетки', 0.012, 0.007, -1.613, 1.36, center + edge * 1.10 + socketZ, b.rubber, 8);
          socket.rotation.z = Math.PI / 2;
        }
        roundedBox('Усиленный торец верхней полки', 0.055, 0.17, berthDepth - 0.04, 0.02, 0.45, upperBerthHeight + 0.09, center + edge * berthOffset, windowProfile, false, shelfId, shelfLabel);
      }
    }
    box('Наддверная панель', 0.09, 0.50, doorWidth, 0.64, 2.35, center, compartmentPanels);
    for (const side of [-1, 1]) roundedBox('Наличник входа в купе', 0.035, 2.15, 0.035, 0.008, 0.70, 1.075, center + side * (isHome ? 0.59 : 0.77), windowProfile);
    roundedBox('Верхний наличник купе', 0.035, 0.035, isHome ? 1.2 : 1.57, 0.008, 0.70, 2.15, center, windowProfile);
    // The player's compartment uses sideways clearance in cabinFurnitureBlocks.
    const tableZ = center;
    interior.woodGrain(roundedBox('Столик у окна', 0.78, 0.065, tableDepth, 0.025, -1.20, 0.81, tableZ, tableVeneer, !isHome,
      isHome ? 'cabin-tea' : 'table', isHome ? 'Выпить чай' : 'Сесть на нижнюю полку у окна'));
    piping('Стальная кромка столика', 0.74, tableDepth - 0.04, -1.20, 0.803, tableZ, b.chrome);
    roundedBox('Настенное крепление столика', 0.045, 0.46, tableDepth - 0.14, 0.012, -1.605, 0.53, tableZ, b.trim);
    for (const side of [-1, 1]) {
      const bracket = roundedBox('Откидной кронштейн столика', 0.032, 0.66, 0.035, 0.007, -1.31, 0.49, tableZ + side * (tableDepth / 2 - 0.12), b.chrome);
      bracket.rotation.z = -0.55;
      const hinge = cylinder('Шарнир столика', 0.06, 0.055, -1.15, 0.765, tableZ + side * (tableDepth / 2 - 0.12), b.trim, 16);
      hinge.rotation.x = Math.PI / 2;
    }
    sign('Номер купе', [`${number} – ${number + 3}`], 0.62, 0.21, 0.70, 2.29, center, -Math.PI / 2, '#717570');
    if (isHome) {
      box('Розетка', 0.07, 0.11, 0.09, 0.57, 0.92, center + 0.85, b.cream);
      for (const edge of [-1, 1]) {
        const berthZ = center + edge * berthOffset;
        b.setGroup(edge === 1 ? bedding : train);
        roundedBox('Матрас в хлопковом чехле', 2.02, 0.055, 0.715, 0.025, -0.58, 0.617, berthZ, interior.cotton);
        if (!isHome || edge !== 1) roundedBox('Сложенный дорожный плед', 0.66, 0.045, 0.64, 0.018, 0.04, 0.681, berthZ, interior.blanket);
        interior.dressBerth(edge === 1 ? bedding : train, berthZ, edge);
      }
      b.setGroup(train);
      const teaRingMaterial = material('След чайного стакана на ламинате', '#96896d', 1);
      const teaRing = MeshBuilder.CreateTorus('Слабый круг от стакана', { diameter: 0.10, thickness: 0.0017, tessellation: 36 }, scene);
      teaRing.position.copyFrom(teaTable);
      teaRing.position.y += 0.001;
      teaRing.parent = train;
      teaRing.material = teaRingMaterial;
      teaRing.isPickable = false;
    } else {
      const pillow = roundedBox('Чистая подушка в пустом купе', 0.48, 0.14, 0.39, 0.065, -1.18, 0.70, center + 1.11, b.white);
      pillow.rotation.y = 0.08;
      roundedBox('Сложенное бельё в пустом купе', 0.43, 0.09, 0.30, 0.018, -0.75, 0.66, center - 1.12, b.white);
      roundedBox('Убранный плед на верхней полке', 0.52, 0.08, 0.42, 0.018, -0.45, upperBerthHeight + 0.14, center + 1.12, linenMaterial);
    }
  }

  const tableLayouts = [
    ['mug', null, null, 'journal', 'flask'],
    [null, 'fruit', 'pair', 'reading']
  ] as const;
  // Build the corridor wall continuously from the service partition to the
  // vestibule, leaving just the actual door openings, including the narrower one.
  for (const [index, centers] of compartmentCenters.entries()) {
    centers.forEach((center, number) => {
      compartment(center, number * 4 + 1, center === cabinCenter);
      const layout = tableLayouts[index][number];
      if (layout && center !== cabinCenter) interior.passengerTable(center, layout);
    });
    let start = index === 0 ? -8.25 : carBounds(12).near;
    function wallTo(end: number) {
      box('Обшивка коридора между дверями', 0.08, 2.64, end - start, 0.64, 1.32, (start + end) / 2, compartmentPanels, true);
    }
    if (index === 1) {
      wallTo(14.37);
      start = 15.43;
    }
    for (const cabin of cabins.filter(candidate => centers.includes(candidate.center))) {
      wallTo(cabin.center - cabin.width / 2);
      start = cabin.center + cabin.width / 2;
    }
    wallTo(index === 0 ? carBounds(-12).far : 30.1);
  }
  fixturePositions.push(new Vector3(-0.63, 2.53, 14.9));
  roundedBox('Плафон пустого служебного купе', 0.37, 0.035, 0.49, 0.012, -0.63, 2.59, 14.9, b.lamp);
  sign('Купейный вагон', ['ВАГОН 08'], 0.60, 0.22, 0.70, 2.24, 14.90, -Math.PI / 2, '#717570');
  const carriageTimetable = STOPS.map((stop, index) => {
    let time = clock(stop.arrival);
    if (index === 0) time = clock(stop.departure);
    else if (stop.arrival !== stop.departure) time += ` — ${clock(stop.departure)}`;
    return `${stop.name.toUpperCase()} ${time}`;
  });
  sign('Расписание в вагоне', ['ПОЕЗД 028', ...carriageTimetable], 0.7, 1.0, 0.70, 1.55, -7.7, -Math.PI / 2, '#e4d7b9', '#29424a');
  box('Передняя перегородка служебного купе', 2.20, 2.60, 0.08, -0.52, 1.3, -9.4, compartmentPanels, true);
  box('Боковая перегородка у кресла проводницы', 0.08, 2.60, 0.46, 0.64, 1.3, -11.63, compartmentPanels, true);
  box('Боковая перегородка у столика проводницы', 0.08, 2.60, 0.98, 0.64, 1.3, -9.89, compartmentPanels, true);
  box('Наддверная панель служебного купе', 0.08, 0.45, 1.02, 0.64, 2.375, -10.89, compartmentPanels);
  for (const z of [-11.40, -10.38]) roundedBox('Наличник служебного купе', 0.04, 2.15, 0.035, 0.006, 0.70, 1.075, z, windowProfile);
  roundedBox('Направляющая двери проводницы', 0.055, 0.04, 2.10, 0.009, 0.71, 2.18, -10.36, b.trim);
  const serviceDoor = new TransformNode('Раздвижная дверь проводницы', scene);
  serviceDoor.parent = train;
  serviceDoor.position.x = 0.026;
  b.setGroup(serviceDoor);
  box('Глухая створка служебного купе', 0.055, 2.15, 1.03, 0.69, 1.075, -10.89, tableVeneer, true);
  roundedBox('Ручка служебной двери', 0.018, 0.16, 0.045, 0.008, 0.725, 1.05, -11.27, b.trim);
  sign('Табличка на двери проводника', ['Проводник'], 0.57, 0.15, 0.723, 1.65, -10.89, -Math.PI / 2, '#615847', '#f1dfbc');
  b.setGroup(train);
  fixturePositions.push(new Vector3(-0.55, 2.53, -10.75));
  roundedBox('Светильник служебного купе', 0.37, 0.035, 0.49, 0.012, -0.55, 2.59, -10.75, b.lamp);
  roundedBox('Столик проводницы у окна', 0.66, 0.065, 0.64, 0.018, -1.29, 0.78, -10.04, tableVeneer, true);
  piping('Кромка столика проводницы', 0.62, 0.60, -1.29, 0.777, -10.04, windowProfile);
  for (const z of [-10.25, -9.84]) {
    const support = roundedBox('Кронштейн служебного столика', 0.035, 0.53, 0.035, 0.005, -1.38, 0.49, z, b.trim);
    support.rotation.z = -0.48;
  }
  // The armrests line up with the seated model’s forearms.
  const chairX = -1.16;
  roundedBox('Кресло проводницы', 0.45, 0.13, 0.50, 0.045, chairX, 0.48, -11.35, compartmentUpholstery, true);
  roundedBox('Спинка кресла проводницы', 0.45, 0.64, 0.09, 0.035, chairX, 0.83, -11.61, compartmentUpholstery);
  for (const side of [-1, 1]) {
    const x = chairX + (side > 0 ? 0.26 : -0.24);
    roundedBox('Подлокотник кресла', 0.077, 0.056, 0.43, 0.018, x, 0.712, -11.35, compartmentUpholstery);
    for (const z of [-11.52, -11.20]) box('Стойка подлокотника', 0.026, 0.16, 0.03, x, 0.614, z, windowProfile);
  }
  for (const x of [chairX - 0.17, chairX + 0.17]) {
    box('Ножка служебного кресла', 0.035, 0.42, 0.035, x, 0.21, -11.35, b.trim);
  }
  roundedBox('Полочка для служебных вещей', 0.35, 0.045, 1.12, 0.012, -1.43, 1.97, -10.15, tableVeneer);
  for (const z of [-10.57, -9.73]) box('Крепление служебной полочки', 0.035, 0.18, 0.035, -1.55, 1.87, z, b.trim);
  box('Папка накладных на полке', 0.26, 0.055, 0.21, -1.43, 2.02, -10.36, b.darkWood);
  roundedBox('Сложенное полотенце проводницы', 0.23, 0.06, 0.28, 0.012, -1.42, 2.02, -9.93, b.white);
  cylinder('Термос проводницы', 0.11, 0.26, -1.50, 0.948, -9.85, b.chrome, 20);
  cylinder('Пробка термоса', 0.09, 0.045, -1.50, 1.100, -9.85, b.rubber, 16);
  cylinder('Дно термоса', 0.115, 0.025, -1.50, 0.825, -9.85, b.rubber, 16);
  roundedBox('Журнал дежурства', 0.23, 0.025, 0.27, 0.005, -1.28, 0.825, -9.91, b.white);
  box('Корешок журнала дежурства', 0.025, 0.029, 0.27, -1.40, 0.825, -9.91, b.red);
  const deskPencil = cylinder('Карандаш у журнала', 0.007, 0.16, -1.08, 0.820, -9.89, b.wood, 6);
  deskPencil.rotation.x = Math.PI / 2;
  const conductor = b.person('Анна Павловна', chairX, -11.35, '#3d5465', '#27383f', 'conductor', false, true);
  conductor.root.rotation.y = 0;
  conductor.root.metadata = null;
  staff.push(conductor);
  box('Закрытое хозяйственное отделение', 2.27, 2.60, 5.26, -0.495, 1.30, 32.73, compartmentPanels, true);
  for (const z of [30.24, 31.40, 33.24, 35.27]) roundedBox('Вертикальный стык хозяйственных панелей', 0.018, 2.42, 0.012, 0.004, 0.652, 1.28, z, b.trim);
  for (const z of [31.18]) {
    roundedBox('Утопленная ручка хозяйственного шкафа', 0.025, 0.14, 0.035, 0.007, 0.66, 1.10, z, b.trim);
    for (let vent = 0; vent < 7; vent++) box('Прорезь вентиляции хозяйственного шкафа', 0.012, 0.012, 0.44, 0.66, 0.30 + vent * 0.035, z, b.rubber);
  }
  sign('Хозяйственное отделение', ['СЛУЖЕБНОЕ', 'ПОСТЕЛЬНОЕ БЕЛЬЁ'], 0.90, 0.32, 0.67, 1.84, 30.82, -Math.PI / 2, '#c7bdab', '#594f3e', undefined, undefined, true);

  for (const z of restaurantRows) {
    for (const side of [-1, 1]) {
      const x = side * 1.08;
      box('Стол в ресторане', 0.89, 0.08, 1.03, x, 0.79, z, tableVeneer, true, 'restaurant-seat', 'Сесть за стол');
      cylinder('Опора стола', 0.07, 0.73, x, 0.38, z, b.chrome, 12);
      for (const edge of [-1, 1]) {
        restaurantSeats.push({ position: new Vector3(x, 1.24, z + edge * 0.9), target: new Vector3(x, 0.95, z) });
        box('Сиденье ресторана', 0.87, 0.13, 0.52, x, 0.48, z + edge * 0.90, b.blue, true, 'restaurant-seat', 'Сесть у окна');
        box('Спинка ресторана', 0.87, 0.66, 0.13, x, 0.84, z + edge * 1.17, b.blue);
        cylinder('Ножка дивана', 0.05, 0.4, x, 0.21, z + edge * 0.90, b.chrome, 8);
      }
      const lampX = x + side * 0.20;
      cylinder('Основание настольной лампы ресторана', 0.18, 0.025, lampX, 0.845, z, b.chrome, 20);
      cylinder('Ножка настольной лампы ресторана', 0.018, 0.19, lampX, 0.95, z, b.chrome, 12);
      const shade = MeshBuilder.CreateCylinder('Медовый абажур у окна ресторана', { diameterTop: 0.13, diameterBottom: 0.25, height: 0.15, tessellation: 24 }, scene);
      shade.position.set(lampX, 1.06, z);
      shade.parent = train;
      shade.material = b.lamp;
      shade.isPickable = false;
      cylinder('Ободок абажура', 0.255, 0.012, lampX, 0.985, z, b.trim, 24);
      piping('Кромка столешницы ресторана', 0.85, 0.99, x, 0.80, z, b.chrome);
      cylinder('Опорная пята стола', 0.32, 0.035, x, 0.03, z, b.trim, 16);
      for (const place of [-1, 1]) {
        roundedBox('Сложенная салфетка ресторана', 0.17, 0.012, 0.19, 0.004, x, 0.839, z + place * 0.30, b.white);
        box('Сгиб льняной салфетки', 0.17, 0.004, 0.008, x, 0.848, z + place * 0.30, b.cream);
      }
    }
  }
  b.setGroup(station, true);
  for (const [left, right, near, far] of mainPlatformSections(2.1, 13.9, -27, 71)) {
    const x = (left + right) / 2, z = (near + far) / 2;
    box('Платформа', right - left, 1.02, far - near, x, -0.52, z, concrete);
    box('Покрытие перрона', right - left, 0.045, far - near, x, 0.015, z, asphalt);
  }
  const underpass = createUnderpass(scene, station);
  const islands = createIslands(scene, station);
  b.stationWalls.push(...islands.obstacles);
  box('Жёлтая линия безопасности', 0.19, 0.012, 96, 2.94, 0.047, 22, paleYellow);
  for (let z = -25; z < 70; z += 2.5) box('Край платформы', 0.30, 0.10, 1.8, 2.2, -0.02, z, b.cream);
  for (const z of [-4, 9, 22, 35, 48, 61]) {
    box('Колонна навеса', 0.16, 4.0, 0.16, 8.1, 2.0, z, b.trim, true);
    box('Поперечная балка навеса', 9.6, 0.17, 0.18, 7.6, 3.97, z, b.trim);
    box('Светильник перрона', 1.05, 0.045, 0.22, 6.2, 3.82, z, z === 35 ? greenPlatformShade : z === 9 ? platformShade : b.lamp);
  }
  const haloTexture = new DynamicTexture('Мягкий ореол ночного плафона', { width: 128, height: 128 }, scene, false);
  const haloContext = haloTexture.getContext() as unknown as CanvasRenderingContext2D;
  const haloGradient = haloContext.createRadialGradient(64, 64, 0, 64, 64, 64);
  haloGradient.addColorStop(0, 'rgba(255, 230, 185, 0.22)');
  haloGradient.addColorStop(0.22, 'rgba(255, 214, 153, 0.10)');
  haloGradient.addColorStop(1, 'rgba(255, 207, 138, 0)');
  haloContext.fillStyle = haloGradient;
  haloContext.fillRect(0, 0, 128, 128);
  haloTexture.hasAlpha = true;
  haloTexture.update();
  const haloMaterial = new StandardMaterial('Тонкая дымка вокруг ламп', scene);
  haloMaterial.emissiveTexture = haloTexture;
  haloMaterial.opacityTexture = haloTexture;
  haloMaterial.diffuseColor = Color3.Black();
  haloMaterial.specularColor = Color3.Black();
  haloMaterial.disableLighting = true;
  haloMaterial.disableDepthWrite = true;
  haloMaterial.alphaMode = Engine.ALPHA_ADD;
  const stationHalos = new TransformNode('Ореолы плафонов перрона', scene);
  stationHalos.parent = station;
  for (const z of [-4, 9, 22, 35, 48, 61]) {
    const halo = MeshBuilder.CreatePlane('Ореол станционного плафона', { width: 1.5, height: 0.72 }, scene);
    halo.parent = stationHalos;
    halo.position.set(6.2, 3.75, z);
    halo.billboardMode = Mesh.BILLBOARDMODE_ALL;
    halo.material = haloMaterial;
    halo.isPickable = false;
    halo.applyFog = false;
  }
  box('Крыша навеса', 10, 0.12, 78, 7.6, 4.10, 27, material('Крыша перрона', '#516363'));
  for (let z = -11; z < 66; z += 2) box('Швы кровли', 9.9, 0.02, 0.045, 7.6, 4.18, z, b.trim);
  box('Здание вокзала', 7.0, 6.0, 34, 17.6, 3, -4, material('Фасад вокзала', '#d7c8a6'), true);
  box('Цоколь вокзала', 0.10, 1.2, 34, 14.04, 0.6, -4, b.darkWood);
  for (const z of [-17, -10, -3, 4, 11]) {
    box('Рама окна вокзала', 0.08, 2.8, 1.9, 14.0, 2.8, z, b.cream);
    box('Окно вокзала', 0.10, 2.55, 1.65, 13.94, 2.8, z, material('Тёмные окна вокзала', '#426775', 0.2));
    box('Оконный переплёт', 0.12, 2.55, 0.07, 13.87, 2.8, z, b.cream);
  }
  const stationSign = sign('Название станции', ['ЛЕСНОГОРСК'], 8.0, 0.70, 13.84, 5.2, -3, Math.PI / 2, '#193d43');
  box('Корпус номера пути', 0.84, 1.09, 0.014, 6.0, 3.10, -3.61, b.trim);
  for (const x of [5.72, 6.28]) box('Подвес номера пути', 0.024, 0.42, 0.024, x, 3.84, -3.61, b.trim);
  sign('Путь 1', ['1', 'ПУТЬ'], 0.8, 1.05, 6.0, 3.10, -3.62, 0, '#f0e4c6', '#29424a', undefined, undefined, true);
  sign('Путь 1 обратная сторона', ['1', 'ПУТЬ'], 0.8, 1.05, 6.0, 3.10, -3.6, Math.PI, '#f0e4c6', '#29424a', undefined, undefined, true);
  const stationHall = createStationHall(scene, station);
  stationSeats.push(...stationHall.seats);
  stationHall.lights.forEach(light => { light.diffuse.set(1, 0.82, 0.58); light.intensity = 14; light.renderPriority = 3; });
  b.stationWalls.push(...stationHall.obstacles);
  const securityCheckpoint = new TransformNode('Досмотр багажа в вокзале', scene);
  securityCheckpoint.parent = station;
  b.setGroup(securityCheckpoint, true);
  box('Рамка досмотра слева', 0.2, 2.6, 0.45, 6.65, 1.3, -23, b.trim, true);
  box('Рамка досмотра справа', 0.2, 2.6, 0.45, 8.35, 1.3, -23, b.trim, true);
  box('Рамка досмотра сверху', 1.9, 0.2, 0.45, 7.5, 2.65, -23, b.trim);
  box('Основание интроскопа', 1.18, 0.73, 1.9, 9.6, 0.365, -23, b.cream, true);
  for (const side of [-1, 1]) {
    box('Боковая панель интроскопа', 0.14, 0.86, 1.9, 9.6 + side * 0.53, 1.22, -23, b.cream, true);
    box('Направляющая конвейера', 0.045, 0.12, 4.2, 9.6 + side * 0.48, 0.81, -22.85, b.trim);
  }
  box('Верхняя панель интроскопа', 1.2, 0.12, 1.9, 9.6, 1.70, -23, b.cream);
  box('Лента внутри интроскопа', 0.88, 0.08, 2.0, 9.6, 0.82, -23, b.rubber);
  box('Приёмная лента интроскопа', 0.88, 0.08, 1.0, 9.6, 0.82, -24.45, b.rubber, true, 'security-drop', 'Поставить сумку на ленту');
  box('Выходная лента интроскопа', 0.88, 0.08, 1.2, 9.6, 0.82, -21.45, b.rubber, true);
  for (const z of [-24.84, -24.3, -21.7, -20.96]) {
    const roller = cylinder('Ролик конвейера', 0.12, 0.87, 9.6, 0.76, z, b.chrome, 16);
    roller.rotation.z = Math.PI / 2;
  }
  for (const z of [-24.5, -21.2]) {
    for (const x of [9.21, 9.99]) box('Опора конвейера', 0.065, 0.75, 0.065, x, 0.375, z, b.trim);
  }
  sign('Интроскоп маркировка', ['ДОСМОТР', 'РЕНТГЕН'], 0.42, 0.22, 10.207, 1.3, -23, -Math.PI / 2, '#d9dddb', '#29383b');
  const inspectionBag = new TransformNode('Сумка на досмотре', scene);
  inspectionBag.parent = securityCheckpoint;
  inspectionBag.position.set(9.6, 0.86, beltStart);
  inspectionBag.setEnabled(false);
  // The belt moves the parent. Picking up and setting down the same bag only
  // changes its local offset, which is zero while it rides through the scanner.
  const beltBag = new TransformNode('Перенос сумки на досмотре', scene);
  beltBag.parent = inspectionBag;
  let beltStage: WorldSnapshot['securityStage'] | undefined;
  const securityBeltMarks = new TransformNode('Рифление движущейся ленты', scene);
  securityBeltMarks.parent = securityCheckpoint;
  b.setGroup(securityBeltMarks);
  for (let z = -24.85; z < -21.05; z += 0.22) box('Поперечная насечка ленты', 0.85, 0.005, 0.012, 9.6, 0.863, z, b.trim, false, z < -23.95 ? 'security-drop' : undefined, 'Поставить сумку на ленту');
  const scannerCurtains: { root: TransformNode; strip: number }[] = [];
  for (const z of curtainPositions) {
    for (let strip = 0; strip < 7; strip++) {
      const hinge = new TransformNode('Подвес резиновой шторки', scene);
      hinge.parent = securityCheckpoint;
      hinge.position.set(9.6 + (strip - 3) * 0.126, 1.64, z);
      b.setGroup(hinge);
      box('Полоса защитной шторки', 0.123, stripLength, 0.018, 0, -stripLength / 2, 0, b.rubber);
      scannerCurtains.push({ root: hinge, strip });
    }
  }
  b.setGroup(station, true);
  const departureBoard = createStationBoard(scene, station);
  box('Ножка табло', 0.12, 1.6, 0.12, 9.1, 0.8, -14.9, b.chrome, true);
  box('Ножка табло', 0.12, 1.6, 0.12, 10.9, 0.8, -14.9, b.chrome, true);
  for (const z of [-11.8, 2, 26, 43, 57]) {
    const facing = z === -11.8 ? 1 : -1;
    stationSeats.push({ position: new Vector3(10.2, 1.24, z), target: new Vector3(10.2, 1.35, z + facing * 4) });
    box('Лавочка', 1.8, 0.12, 0.5, 10.2, 0.45, z, b.wood, true, 'bench', 'Сесть на скамью');
    box('Спинка лавочки', 1.8, 0.45, 0.06, 10.2, 0.75, z - facing * 0.24, b.wood, false, 'bench', 'Сесть на скамью');
    box('Ножка лавочки', 0.08, 0.40, 0.44, 9.55, 0.21, z, b.trim);
    box('Ножка лавочки', 0.08, 0.40, 0.44, 10.85, 0.21, z, b.trim);
    cylinder('Урна', 0.42, 0.65, 11.7, 0.325, z, b.trim, 12);
  }
  const carriageRoutePlate = sign('Маршрутная табличка', ['028 · ПОПУТНЫЙ', 'ЛЕСНОГОРСК — БЕЛОГОРЬЕ', 'ВАГОН 07'], 2.0, 0.52, 1.855, 1.56, -8.8, -Math.PI / 2, '#f0e4c6', '#364248');
  carriageRoutePlate.mesh.parent = train;
  const platformConductor = b.person('Проводница', 3.08, -9.15, '#3d5465', '#27383f', 'conductor', false, true); platformConductor.root.rotation.y = Math.PI / 2; platformConductor.root.metadata = { interaction: 'conductor', label: 'Показать паспорт проводнице' }; staff.push(platformConductor);
  box('Цветочная клумба', 2.2, 0.25, 1.2, 10.5, 0.13, 63, b.darkWood, true);
  for (let i = 0; i < 12; i++) sphere('Станционный цветок', 0.18, 9.7 + Math.random() * 1.6, 0.4, 62.6 + Math.random() * 0.8, i % 2 ? b.red : paleYellow);

  const updateClocks = createStationFurnishings(scene, station, stationSeats);
  const stationDetails = addStationDetails(scene, station);
  const turnout = buildTurnout(scene, station, b.chrome, b.darkWood, b.trim, stationDetails.yardBallast);
  b.stationWalls.push(...stationDetails.obstacles);
  const cityApproach = createStationApproach(scene, station);
  const stationTowns = createStationTowns(scene, station);

  b.setGroup(landscape);
  box('Дальнее основание ландшафта', 1000, 0.5, 1200, 0, -8, 0, grass);
  box('Железнодорожная насыпь', 9.5, 0.10, 1200, -2.2, -0.96, 0, ballast);
  for (const x of [-0.78, 0.78, -5.28, -3.72]) box('Рельс', 0.07, 0.12, 1200, x, -0.81, 0, b.chrome);
  const wireHangers = new TransformNode('Подвесы контактной сети', scene);
  wireHangers.parent = landscape;
  for (const track of [0, -4.5]) {
    box('Контактный провод над путём', 0.018, 0.018, 1200, track, 5.8, 0, b.trim);
    box('Несущий трос над путём', 0.016, 0.016, 1200, track, 6.35, 0, b.trim);
  }
  b.setGroup(wireHangers);
  for (const track of [0, -4.5]) {
    for (let z = -300; z < 330; z += 12) box('Подвес контактного провода', 0.014, 0.55, 0.014, track, 6.075, z, b.trim);
  }
  b.setGroup(sleepers);
  for (let z = firstSleeper; z < 430; z += sleeperPitch) {
    for (const track of [0, -4.5]) box('Шпала', 2.3, 0.10, 0.19, track, -0.92, z, b.darkWood);
  }
  b.setGroup(landscape);
  const skyTexture = new DynamicTexture('Редкие звёзды ночного неба', { width: 2048, height: 1024 }, scene, false);
  const skyContext = skyTexture.getContext();
  const nightGradient = skyContext.createLinearGradient(0, 0, 0, 1024);
  nightGradient.addColorStop(0, '#080c14');
  nightGradient.addColorStop(0.48, '#232a31');
  nightGradient.addColorStop(0.58, '#171e24');
  nightGradient.addColorStop(1, '#080c14');
  skyContext.fillStyle = nightGradient;
  skyContext.fillRect(0, 0, 2048, 1024);
  for (let star = 0; star < 680; star++) {
    const brightness = 95 + Math.floor(Math.random() * 105);
    skyContext.fillStyle = `rgb(${brightness},${brightness},${brightness})`;
    skyContext.beginPath();
    skyContext.arc(Math.random() * 2048, 38 + Math.random() * 440, star % 13 === 0 ? 0.85 : 0.48, 0, Math.PI * 2);
    skyContext.fill();
  }
  skyTexture.level = 0.72;
  skyTexture.update(false);
  const skyMaterial = new StandardMaterial('Тёмное звёздное небо', scene);
  skyMaterial.disableLighting = true;
  skyMaterial.diffuseColor = Color3.Black();
  skyMaterial.specularColor = Color3.Black();
  skyMaterial.emissiveTexture = skyTexture;
  const sky = MeshBuilder.CreateSphere('Небесный свод', { diameter: 5500, segments: 24, sideOrientation: Mesh.BACKSIDE }, scene);
  sky.material = skyMaterial;
  sky.infiniteDistance = true;
  sky.isPickable = false;
  sky.applyFog = false;
  addMoon(scene);

  const treeImage = new Texture('/textures/tree-billboard.png', scene);
  treeImage.hasAlpha = true;
  const treeMaterial = new StandardMaterial('Настоящая листва', scene);
  treeMaterial.diffuseColor = Color3.Black();
  treeMaterial.specularColor = Color3.Black();
  treeMaterial.twoSidedLighting = true;
  treeMaterial.maxSimultaneousLights = 2;
  treeMaterial.opacityTexture = treeImage;
  treeMaterial.transparencyMode = 1;
  treeMaterial.alphaCutOff = 0.5;
  treeMaterial.disableLighting = true;
  treeMaterial.emissiveTexture = treeImage.clone();
  treeMaterial.emissiveTexture.level = 0.26;
  treeMaterial.emissiveColor = Color3.Black();
  treeMaterial.backFaceCulling = false;
  const treeSource = MeshBuilder.CreatePlane('Фотографическая крона прототип', { width: 6.2, height: 6.2, sideOrientation: Mesh.DOUBLESIDE }, scene);
  treeSource.material = treeMaterial;
  treeSource.isVisible = false;
  treeSource.isPickable = false;
  const shrubSource = MeshBuilder.CreatePlane('Кустарник у насыпи', { width: 4, height: 2.2, sideOrientation: Mesh.DOUBLESIDE, frontUVs: new Vector4(0.08, 0.42, 0.92, 1), backUVs: new Vector4(0.08, 0.42, 0.92, 1) }, scene);
  shrubSource.material = treeMaterial;
  shrubSource.isVisible = false;
  shrubSource.isPickable = false;
  const foliageBatches = new Map<string, { parent: TransformNode; source: Mesh; matrices: Matrix[] }>();
  function addFoliage(source: Mesh, parent: TransformNode, x: number, y: number, z: number, size: number, rotation: number) {
    const key = `${parent.uniqueId}:${source.uniqueId}`;
    let batch = foliageBatches.get(key);
    if (!batch) {
      batch = { parent, source, matrices: [] };
      foliageBatches.set(key, batch);
    }
    batch.matrices.push(Matrix.Compose(new Vector3(size, size, size), Quaternion.RotationYawPitchRoll(rotation, 0, 0), new Vector3(x, y, z)));
  }
  function tree(parent: TransformNode, x: number, z: number, size: number, birch: boolean) {
    for (const rotation of [0, Math.PI / 2]) {
      addFoliage(treeSource, parent, x, size * 2.95 - 1.15, z, size, rotation + (birch ? 0.2 : 0));
    }
  }
  function shrub(parent: TransformNode, x: number, z: number, size: number) {
    for (const rotation of [0.35, Math.PI / 2 + 0.35]) addFoliage(shrubSource, parent, x, size * 1.05 - 1.15, z, size, rotation);
  }
  const firImage = new Texture('/textures/fir-billboard.png', scene);
  firImage.hasAlpha = true;
  const firMaterial = treeMaterial.clone('Хвойный подлесок');
  firMaterial.emissiveTexture = firImage.clone();
  firMaterial.emissiveTexture.level = 0.23;
  firMaterial.opacityTexture = firImage;
  firMaterial.diffuseColor = Color3.Black();
  const firUVs = new Vector4(27 / 1024, 281 / 1024, 994 / 1024, 743 / 1024);
  const firSource = MeshBuilder.CreatePlane('Дальний хвойный подлесок', { width: 8, height: 3.8, sideOrientation: Mesh.DOUBLESIDE, frontUVs: firUVs, backUVs: firUVs }, scene);
  firSource.material = firMaterial;
  firSource.isVisible = false;
  firSource.isPickable = false;
  const fieldGreen = material('Трава на полях', '#718052');
  const fieldGold = material('Сухая трава на полях', '#8a8560');
  const fieldSoil = material('Утоптанная земля', '#6d6b55');
  for (const surface of [fieldGreen, fieldGold, fieldSoil]) surface.albedoTexture = vergeTexture;
  const villageWalls = [material('Штукатурка деревенских домов', '#c5baa0'), material('Деревянные дома', '#8d7860'), material('Кирпичные дома', '#a37558')];
  const villageWindows = material('Стекло тёмных деревенских окон', '#1a2421', 0.5);
  const villageLitWindows = material('Одинокий свет деревенских окон', '#9e8154', 0.75);
  villageLitWindows.emissiveColor = new Color3(0.24, 0.14, 0.045);
  const cityWindows = material('Городские окна', '#304750', 0.4);
  const cityLitWindows = material('Свет в окнах ночного города', '#b4a085');
  cityLitWindows.emissiveColor = new Color3(0.55, 0.35, 0.12);
  const fencePaint = material('Старый забор', '#858f7c');
  callbacks.loading?.('Готовим пейзажи за окном…');
  const firAsset = await SceneLoader.LoadAssetContainerAsync('/models/', 'fir.glb', scene);
  for (let chunkIndex = 0; chunkIndex < 9; chunkIndex++) {
    const chunk = new TransformNode('Отрезок пути', scene);
    chunk.parent = landscape; chunk.position.z = -260 + chunkIndex * 65;
    sceneryChunks.push(chunk);
    const forest = new TransformNode('Лес вдоль пути', scene); forest.parent = chunk; forestObjects.push(forest);
    const city = new TransformNode('Городские кварталы', scene); city.parent = chunk; cityObjects.push(city);
    const rivers = new TransformNode('Речной пейзаж', scene); rivers.parent = chunk; riverObjects.push(rivers);
    const fields = new TransformNode('Поля вдоль пути', scene); fields.parent = chunk; fieldObjects.push(fields);
    const nearFoliage = new TransformNode('Ближние деревья и кусты', scene); nearFoliage.parent = chunk; nearFoliageObjects.push(nearFoliage);
    const village = new TransformNode('Деревня за полем', scene); village.parent = fields; villageObjects.push(village);
    for (let i = 0; i < 100; i++) {
      const side = i % 2 ? -1 : 1;
      const x = side * ((side === 1 ? 32 : 9) + Math.pow(Math.random(), 1.6) * 95);
      tree(forest, x, Math.random() * 65 - 32, 0.8 + Math.random() * 1.3, i % 3 === 0);
    }
    for (let i = 0; i < 65; i++) {
      const side = i % 2 ? -1 : 1;
      const size = 0.8 + Math.random() * 0.8;
      addFoliage(firSource, forest, side * ((side === 1 ? 32 : 9) + Math.random() * 44), -1.15 + size * 1.9, Math.random() * 65 - 32, size, side * Math.PI / 2 + Math.random() * 0.45);
    }
    for (let i = 0; i < 18; i++) {
      const side = i % 2 ? -1 : 1;
      tree(forest, side * ((side === 1 ? 30 : 10) + Math.random() * 12), Math.random() * 65 - 32, 0.28 + Math.random() * 0.30, true);
    }
    for (let i = 0; i < 4; i++) {
      const side = i % 2 ? -1 : 1;
      const fir = firAsset.instantiateModelsToScene(name => `Ель у насыпи ${name}`, false);
      fir.rootNodes.forEach(root => {
        const node = root as TransformNode;
        node.parent = forest;
        node.position.set(side * ((side === 1 ? 28 : 8.5) + Math.random() * 5), -1.15, -23 + i * 16);
        sceneryModels.push({ node, index: chunkIndex, side, scale: node.scaling.clone() });
        node.scaling.scaleInPlace(0.65 + Math.random() * 0.45);
        node.rotation.y = Math.random() * Math.PI * 2;
        node.getChildMeshes().forEach(mesh => { mesh.isPickable = false; mesh.receiveShadows = false; });
      });
    }
    b.setGroup(chunk);
    for (const side of [-1, 1]) {
      for (let z = -30; z < 32; z += 10.5) {
        for (let cluster = 0; cluster < 3; cluster++) {
          const x = side === -1 ? -13 - cluster * 5 - Math.random() * 3 : 32 + cluster * 5 + Math.random() * 3;
          tree(nearFoliage, x, z + cluster * 2.1, 0.8 + Math.random() * 0.85, true);
        }
      }
      for (let z = -31; z < 32; z += 4) {
        shrub(nearFoliage, side === -1 ? -8.5 - Math.random() * 2 : 28 + Math.random() * 2, z, 0.55 + Math.random() * 0.55);
        shrub(nearFoliage, side === -1 ? -17 - Math.random() * 4 : 40 + Math.random() * 4, z + 1.7, 0.9 + Math.random() * 0.6);
      }
      for (let z = -31; z < 32; z += 4.2) {
        tree(fields, side * (105 + Math.random() * 10), z, 1.45 + Math.random() * 0.8, true);
        addFoliage(firSource, fields, side * (117 + Math.random() * 10), -1.15 + 1.4 * 1.9, z + 2, 1.4, side * Math.PI / 2);
      }
    }
    const supports = new TransformNode('Опоры на перегоне', scene);
    supports.parent = chunk;
    lineSupports.push(supports);
    b.setGroup(supports);
    for (const side of [-1, 1]) {
      const poleX = side === -1 ? -6.3 : 17.0;
      cylinder('Опора контактной сети', 0.15, 8.5, poleX, 3.15, 0, b.trim, 6);
      box('Поперечина контактной сети', side === -1 ? 7.5 : 2, 0.08, 0.08, side === -1 ? -2.6 : 16.1, 7.15, 0, b.trim);

    }
    b.setGroup(chunk);
    if ([1, 4, 8].includes(chunkIndex)) {
      const trackLamp = new TransformNode('Путевой фонарь', scene);
      trackLamp.parent = chunk;
      trackLampChunks.push(trackLamp);
      b.setGroup(trackLamp);
      cylinder('Редкий путевой фонарь', 0.11, 4.30, -12.1, 1.03, 0, b.trim, 10);
      box('Кронштейн путевого светильника', 0.55, 0.055, 0.055, -11.92, 3.17, 0, b.trim);
      roundedBox('Тёплый плафон у насыпи', 0.24, 0.07, 0.31, 0.012, -11.8, 3.15, 0, b.lamp);
      const halo = MeshBuilder.CreatePlane('Ореол путевого фонаря', { width: 0.95, height: 0.95 }, scene);
      halo.parent = trackLamp;
      halo.position.set(-11.8, 3.15, 0);
      halo.billboardMode = Mesh.BILLBOARDMODE_ALL;
      halo.material = haloMaterial;
      halo.isPickable = false;
      halo.applyFog = false;
    }
    b.setGroup(fields);
    for (const side of [-1, 1]) {
      if (chunkIndex % 2 === 0) {
        b.setGroup(village);
        for (let houseIndex = 0; houseIndex < 3; houseIndex++) {
          const x = side * (38 + houseIndex % 2 * 16);
          const z = -22 + houseIndex * 21;
          const height = 3.4 + houseIndex * 0.3;
          box('Дом за полем', 7, height, 8, x, height / 2 - 1.1, z, villageWalls[(chunkIndex + houseIndex) % villageWalls.length]);
          const roof = MeshBuilder.CreatePolyhedron('Скатная крыша дома', {
            custom: {
              vertex: [[-3.9, 0, -4.5], [-3.9, 0, 4.5], [-3.9, 1.6, 0], [3.9, 0, -4.5], [3.9, 0, 4.5], [3.9, 1.6, 0]],
              face: [[0, 1, 2], [3, 5, 4], [0, 2, 5, 3], [2, 1, 4, 5], [1, 0, 3, 4]]
            }
          }, scene);
          roof.parent = village;
          roof.position.set(x, height - 1.1, z);
          roof.material = roofMaterial;
          roof.isPickable = false;
          for (const offset of [-2.4, 0, 2.4]) {
            box('Наличник деревенского окна', 0.10, 1.25, 1.2, x - side * 3.55, 1.05, z + offset, b.white);
            box('Деревенское окно', 0.12, 0.95, 0.9, x - side * 3.61, 1.05, z + offset, offset === 0 && houseIndex === 1 ? villageLitWindows : villageWindows);
          }
          box('Дымоход дома', 0.5, 1.4, 0.6, x + 1.5, height + 1.1, z + 1, building);
          box('Огород у дома', 10, 0.035, 6, x - side * 9, -1.08, z, fieldGreen);
          for (const fenceZ of [z - 6, z + 6]) box('Забор огорода', 12, 1, 0.08, x - side * 6, -0.60, fenceZ, fencePaint);
          box('Сарай у огорода', 3.5, 2.3, 4, x + side * 7, 0.05, z + 5, villageWalls[1]);
          box('Кровля сарая', 3.8, 0.14, 4.3, x + side * 7, 1.27, z + 5, roofMaterial);
          tree(village, x + side * 5, z - 4, 1.1, true);
        }
        b.setGroup(fields);
      }
    }
    b.setGroup(city);
    for (let i = 0; i < 12; i++) {
      const side = i % 2 ? -1 : 1;
      const height = 6 + (i + chunkIndex) % 4 * 3;
      const x = side * (38 + i % 3 * 18);
      const z = -24 + Math.floor(i / 2) * 10;
      box('Городской дом', 7, height, 8, x, height / 2 - 1.1, z, building);
      box('Крыша городского дома', 7.3, 0.25, 8.3, x, height - 1, z, roofMaterial);
      box('Дорожка у дома', 3, 0.025, 11, x - side * 6, -1.10, z, fieldSoil);
      tree(city, x - side * 8, z - 4, 0.8 + i % 3 * 0.2, true);
      for (let floor = 0; floor < Math.floor(height / 3); floor++) {
        for (let window = 0; window < 3; window++) {
          const lit = (chunkIndex * 7 + i * 3 + floor + window) % 11 === 0;
          box('Окна городских домов', 0.02, 1.25, 1.1, x - side * 3.51, 1 + floor * 2.8, z - 2.2 + window * 2.2, lit ? cityLitWindows : cityWindows);
        }
      }
    }
    b.setGroup(rivers);
    for (let z = -29; z < 32; z += 7) tree(rivers, -203 - Math.random() * 8, z, 1.2 + Math.random() * 0.6, true);

  }
  const foliageBuffers: { mesh: Mesh; parent: TransformNode; index: number; kind: string; data: Float32Array; capacity: number }[] = [];
  for (const { parent, source, matrices } of foliageBatches.values()) {
    const foliage = source.clone(`${parent.name} · листва`, parent)!;
    foliage.makeGeometryUnique();
    foliage.isVisible = true;
    foliage.receiveShadows = false;
    const data = new Float32Array(matrices.length * 16);
    matrices.forEach((matrix, index) => matrix.copyToArray(data, index * 16));
    foliage.thinInstanceSetBuffer('matrix', data, 16, false);
    const chunk = sceneryChunks.includes(parent.parent as TransformNode) ? parent.parent : parent.parent?.parent;
    const index = sceneryChunks.indexOf(chunk as TransformNode);
    foliageBuffers.push({ mesh: foliage, parent, index, kind: source === firSource ? 'fir' : source === shrubSource ? 'shrub' : 'tree', data, capacity: matrices.length });
  }
  treeSource.dispose();
  firSource.dispose();
  shrubSource.dispose();
  b.setGroup(landscape);
  box('Контактный провод', 0.025, 0.025, 700, 0, 6.3, 0, b.rubber);
  const routeTerrain = createRouteTerrain(scene, sceneryChunks);
  const trainVistas = addTrainVistas(scene, sceneryChunks, routeTerrainHeight);
  const railwayPassage = createRailwayPassage(scene, landscape);
  const futureLandmark = createFutureLandmark(scene, landscape, routeTerrainHeight);
  const engineModel = addTrainExterior(scene, train);
  const ambientTrain = createAmbientTrain(scene, worldRoot, engineModel);
  train.getChildMeshes().filter(mesh => (mesh.material?.alpha ?? 1) >= 1).forEach(mesh => shadows.addShadowCaster(mesh));
  station.getChildMeshes().filter(mesh => (mesh.material?.alpha ?? 1) >= 1).forEach(mesh => shadows.addShadowCaster(mesh));
  staff.forEach(person => person.root.getChildMeshes().forEach(mesh => shadows.addShadowCaster(mesh)));
  bedding.getChildMeshes().forEach(mesh => { mesh.metadata = { interaction: 'berth', label: 'Ваша полка' }; });
  bedding.setEnabled(true);
  b.setGroup(null);

  const prologue = createPrologue(scene);
  const homeMorning = createHomeMorning(scene, prologue.home, camera);
  const departure = createDeparture(scene, prologue.home, prologue.driverReady);
  const passengerActions = createPassengerActions(scene, camera, prologue.phoneScreen, beltBag, ownLuggage);
  callbacks.loading?.('Готовим квартиру и дорогу к вокзалу…');
  await Promise.all([prologue.ready, departure.ready, passengerActions.ready]);
  const returnTaxi = prologue.taxiVehicle.clone('Такси у выхода с конечной станции', station)!;
  // A cloned cabin light, even at zero intensity, changes the shader on every
  // outdoor mesh when the parked car appears. Only the occupied cab needs it.
  for (const light of [...scene.lights]) {
    if (light.isDescendantOf(returnTaxi)) light.dispose();
    else if (light.isDescendantOf(prologue.taxiVehicle)) light.includedOnlyMeshes = prologue.taxiVehicle.getChildMeshes();
  }
  returnTaxi.position.set(taxiBay.x, 0, taxiBay.z);
  const parkedTaxiGlass = (scene.getMaterialByName('Opaque exterior window glass') as PBRMaterial).clone('Тонированные стекла ожидающего такси')!;
  parkedTaxiGlass.alpha = 0.82;
  parkedTaxiGlass.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
  returnTaxi.getChildMeshes().forEach(mesh => {
    mesh.isPickable = false;
    mesh.metadata = null;
    if (mesh.name.includes('window') || mesh.name.includes('glass')) mesh.material = parkedTaxiGlass;
    if (mesh.name.includes('Rear passenger seat') || mesh.name.includes('Rear seat back')) {
      mesh.isPickable = true;
      mesh.metadata = { interaction: 'return-taxi-door', label: 'Сесть в такси' };
    }
  });
  const returnTaxiDoor = returnTaxi.getChildTransformNodes().find(node => node.name.includes('Правая задняя дверь такси'));
  for (const mesh of returnTaxiDoor?.getChildMeshes() ?? []) {
    mesh.isPickable = true;
    mesh.metadata = { interaction: 'return-taxi-door', label: 'Открыть заднюю дверь такси' };
  }
  returnTaxi.setEnabled(false);
  const beachTaxi = returnTaxi.clone('Такси у ночного пляжа', beach.root)!;
  beachTaxi.position.set(shoreBay.x, 0, shoreBay.z);
  const beachTaxiDoor = beachTaxi.getChildTransformNodes().find(node => node.name.includes('Правая задняя дверь такси'));
  beachTaxi.getChildMeshes().forEach(mesh => { mesh.isPickable = false; mesh.metadata = null; });
  beachTaxi.setEnabled(false);
  let neighbour: PassingTrain | null = null;
  let listenerSpeed = 0;
  function getPassingTrainMix() {
    if (!neighbour || (location !== 'station' && location !== 'train')) return null;
    camera.getViewMatrix(true);
    const eye = camera.globalPosition.subtract(worldRoot.position);
    const shelter = location === 'train' ? 'carriage' : currentPlace === 'Подземный переход' ? 'tunnel'
      : currentPlace === 'Зал вокзала' ? 'hall' : 'outside';
    return passingMix(neighbour.x - eye.x, -eye.y, neighbour.z - eye.z,
      camera.getDirection(Vector3.Right()), neighbour.speed, listenerSpeed, shelter);
  }

  function getExteriorTaxi() {
    if (!latestSnapshot) return null;
    let car: TransformNode;
    let speed: number;
    if (location === 'home' && homeArea === 'courtyard' && departure.car.isEnabled()) {
      car = departure.car;
      speed = courtyardPickup(latestSnapshot.taxiArrivalProgress).speed;
    } else if (location === 'station' && returnTaxi.isEnabled()) {
      car = returnTaxi;
      speed = pickupSpeed(latestSnapshot.returnTaxiArrivalProgress, stationPickupLength) / Math.cos(car.rotation.y);
    } else if (location === 'station' && stationDepartureSeconds < 18) {
      car = prologue.taxiVehicle;
      speed = leavingBay(stationDepartureSeconds - 1.1).speed;
    } else return null;
    const position = car.getAbsolutePosition();
    const dx = position.x - camera.globalPosition.x, dz = position.z - camera.globalPosition.z;
    const distance = Math.hypot(dx, dz);
    const pan = (dx * Math.cos(camera.rotation.y) - dz * Math.sin(camera.rotation.y)) / Math.max(2, distance);
    return { distance, pan, speedKmh: speed * 3.6 };
  }

  let beachTaxiDeparted = false;
  let stationDepartureSeconds = Infinity;
  const wheelAxles = (car: TransformNode) => car.getChildTransformNodes().filter(node => node.name.includes('Taxi wheel axle'));
  const departingWheels = wheelAxles(prologue.taxiVehicle);
  const pickupWheels = wheelAxles(returnTaxi);
  const beachWheels = wheelAxles(beachTaxi);
  // Attach after cloning so each car lights only the ground in its own scene.
  const roadMaterials = new Set<Material>();
  const lowBeamIntensity = 1200;
  function addLowBeams(car: TransformNode, surfaces: AbstractMesh[], front = 3, height = 0.60, offset = 0.63) {
    const beams: SpotLight[] = [];
    for (const mesh of surfaces) if (mesh.material) roadMaterials.add(mesh.material);
    for (const side of [-1, 1]) {
      const beam = new SpotLight('Ближний свет такси', new Vector3(side * offset, height, front),
        new Vector3(side * 0.055, -0.055, 1).normalize(), 0.88, 1, scene);
      beam.parent = car;
      beam.innerAngle = 0.32;
      beam.diffuse.set(1, 0.87, 0.66);
      beam.intensity = lowBeamIntensity;
      beam.range = 38;
      beam.renderPriority = 5;
      beam.includedOnlyMeshes = [...surfaces];
      beams.push(beam);
    }
    return beams;
  }
  // Keep the same light slots and shader before and after dispatch. Otherwise
  // the previous ground shader can briefly interpret a spotlight as daylight.
  const yardBeams = addLowBeams(departure.taxiPose, prologue.courtyardSurfaces, 2.2, 0.68, 0.60);
  for (const beam of yardBeams) beam.intensity = 0;
  // All three exterior views share one persistent pair. Switching a car on
  // must never reorder the road's light slots during a visible frame.
  const beamPose = new TransformNode('Положение фар на маршруте', scene);
  beamPose.rotationQuaternion = Quaternion.Identity();
  const routeBeams = addLowBeams(beamPose, [
    ...prologue.headlightSurfaces, ...cityApproach.headlightSurfaces, ...beach.headlightSurfaces
  ]);
  const cars = [prologue.taxiVehicle, returnTaxi, beachTaxi];
  scene.onBeforeActiveMeshesEvaluationObservable.add(() => {
    const car = cars.find(candidate => candidate.isEnabled());
    if (car) {
      car.computeWorldMatrix(true).decompose(undefined, beamPose.rotationQuaternion!, beamPose.position);
      beamPose.computeWorldMatrix(true);
    }
    for (const beam of routeBeams) beam.intensity = car ? lowBeamIntensity : 0;
  });
  for (const name of ['Radio faceplate', 'Radio display']) {
    const mesh = scene.getMeshByName(name);
    if (mesh) mesh.metadata = { interaction: 'taxi-radio', label: 'Радио' };
  }
  const apartmentDoor = new TransformNode('Петля квартирной двери', scene);
  apartmentDoor.parent = prologue.home;
  apartmentDoor.position.set(0.81, 0, 3.48);
  const doorLeaf = scene.getMeshByName('Apartment front door')!;
  doorLeaf.parent = apartmentDoor;
  doorLeaf.position.subtractInPlace(apartmentDoor.position);
  const homePhone = prologue.home.getChildMeshes().filter(mesh => mesh.metadata?.interaction === 'home-phone');
  for (const mesh of prologue.home.getChildMeshes()) {
    if (mesh.name !== 'Baseboard' || mesh.position.z < 3) continue;
    const surface = mesh.material;
    mesh.dispose();
    for (const [width, x] of [[4.33, -1.335], [1.43, 2.785]]) {
      const trim = MeshBuilder.CreateBox('Плинтус рядом с дверью', { width, height: 0.09, depth: 0.04 }, scene);
      trim.parent = prologue.home; trim.position.set(x, 0.045, 3.4); trim.material = surface; trim.receiveShadows = true;
    }
  }
  const stairwell = scene.getTransformNodeByName('Лестница и выход из дома');
  const apartmentShadowLights = scene.lights.filter(light => light.isDescendantOf(prologue.home) && light.getShadowGenerator());
  let apartmentRendering = true;
  for (const room of [prologue.home, prologue.taxi]) {
    for (const mesh of room.getChildMeshes()) {
      const insideStairwell = !!stairwell && mesh.isDescendantOf(stairwell);
      // The moon shadow map follows the camera. Keep its moving boundary
      // off the courtyard, including the buildings opposite the window.
      const courtyard = mesh.isDescendantOf(prologue.apartmentExterior);
      if ((mesh.material?.alpha ?? 1) >= 1 && !mesh.metadata?.distantCity && !insideStairwell && !courtyard) shadows.addShadowCaster(mesh);
      mesh.receiveShadows = !insideStairwell && !courtyard;
    }
  }
  await Promise.all([
    SceneLoader.ImportMeshAsync('', '/models/', 'luggage.glb', scene).then(result => {
      const root = result.meshes[0];
      root.parent = ownLuggage; root.position.set(0, 0, 0);
      result.meshes.forEach(mesh => { mesh.metadata = { interaction: 'luggage', label: 'Забрать сумку' }; });
      const scanningBag = root.clone('Ваш багаж на ленте', beltBag)!;
      scanningBag.position.set(0, 0, 0);
      scanningBag.metadata = { interaction: 'security-pickup', label: 'Забрать сумку после досмотра' };
      scanningBag.getChildMeshes().forEach(mesh => {
        mesh.metadata = { interaction: 'security-pickup', label: 'Забрать сумку после досмотра' };
        shadows.addShadowCaster(mesh);
      });
      prepareTeaLuggage(scene, ownLuggage);
    }),
    SceneLoader.LoadAssetContainerAsync('/models/', 'pillow.glb', scene).then(asset => {
      const upper = new TransformNode('Подушка верхней полки у окна', scene);
      upper.parent = train;
      upper.position.set(-1.30, 1.99, cabinCenter + ownBerthOffset);
      upper.scaling.set(0.73, 1.15, 1.11);
      const topPillow = asset.instantiateModelsToScene(name => 'Верхняя полка ' + name, false, { doNotInstantiate: true });
      topPillow.rootNodes.forEach(node => { node.parent = upper; });
      upper.getChildMeshes().forEach(mesh => {
        mesh.receiveShadows = true;
        mesh.metadata = { interaction: 'upper-berth', label: 'Залезть на верхнюю полку' };
        shadows.addShadowCaster(mesh);
      });
      for (const edge of [-1, 1]) {
        const placement = new TransformNode('Подушка у окна', scene);
        placement.parent = edge === 1 ? bedding : train;
        placement.position.set(-1.37, 0.91, 0.7 + edge * 0.86);
        placement.rotation.z = -1.32;
        placement.scaling.set(0.73, 1.15, 1.11);
        const pillow = asset.instantiateModelsToScene(name => `Купе ${name}`, false, { doNotInstantiate: true });
        pillow.rootNodes.forEach(node => { node.parent = placement; });
        placement.getChildMeshes().forEach(mesh => {
          mesh.receiveShadows = true;
          mesh.metadata = edge === 1 ? { interaction: 'berth', label: 'Ваша полка' } : { interaction: 'seat', label: 'Сесть на нижнюю полку' };
          shadows.addShadowCaster(mesh);
        });
      }
    })
  ]);
  callbacks.loading?.('Проводница готовит вагон к ночной поездке…');
  const staffAsset = await SceneLoader.LoadAssetContainerAsync('/models/', 'harper.glb', scene);
  updateCabinDoors(0);
  const updateTea = await addTrainTea(scene, train, camera, teaTable);
  const ownCabin = cabins.find(cabin => cabin.own)!;
  const openTeaLuggage = createTeaLuggage(scene, ownLuggage);
  let brewingWalk: ReturnType<typeof teaWalk> | null = null;
  let restoreClosedDoor = false;
  for (const person of [conductor, platformConductor]) {
    person.root.getChildMeshes().forEach(mesh => mesh.setEnabled(false));
    const model = staffAsset.instantiateModelsToScene(name => `${person.root.name} ${name}`, false, { doNotInstantiate: true });
    for (const node of model.rootNodes) {
      node.parent = person.root;
      for (const mesh of node.getChildMeshes()) {
        if (mesh instanceof Mesh) poseConductor(mesh, person === conductor);
        mesh.metadata = person.root.metadata;
        mesh.receiveShadows = true;
        shadows.addShadowCaster(mesh);
      }
    }
    model.animationGroups.find(animation => /idle/i.test(animation.name))?.start(true);
  }
  b.setGroup(null);
  const shadowCasters = new Set(shadows.getShadowMap()?.renderList || []);
  const parentNodes = [train, station, landscape, sleepers, wireHangers, bedding, securityCheckpoint, securityBeltMarks, ...vestibules.bridges, ...cabins.map(cabin => cabin.door), ...[...vestibules.doors.values()].map(door => door.leaf), ...sceneryChunks, ...trackLampChunks, ...forestObjects, ...cityObjects, ...riverObjects, ...fieldObjects, ...villageObjects];
  for (const parent of parentNodes) {
    const batches = new Map<string, Mesh[]>();
    for (const child of parent.getChildren()) {
      if (!(child instanceof Mesh) || child.instances.length || child.hasThinInstances || !child.material || child.metadata?.interaction === 'bench') continue;
      const section = parent === train ? Math.floor((child.getBoundingInfo().boundingBox.center.z + child.position.z) / 6) : 0;
      const key = `${child.material.uniqueId}:${child.metadata?.interaction || ''}:${child.isPickable}:${section}`;
      const meshes = batches.get(key) || [];
      meshes.push(child);
      batches.set(key, meshes);
    }
    parent.computeWorldMatrix(true);
    const inverse = Matrix.Invert(parent.getWorldMatrix());
    for (const meshes of batches.values()) {
      if (meshes.length < 2) continue;
      const castsShadow = meshes.some(mesh => shadowCasters.has(mesh));
      const metadata = meshes[0].metadata;
      const pickable = meshes[0].isPickable;
      const merged = Mesh.MergeMeshes(meshes, true, true, undefined, false, false);
      if (!merged) continue;
      merged.bakeTransformIntoVertices(inverse);
      merged.parent = parent;
      merged.name = `${parent.name} · ${merged.material?.name || 'детали'}`;
      merged.metadata = metadata;
      merged.isPickable = pickable;
      merged.receiveShadows = true;
      if (castsShadow) shadows.addShadowCaster(merged);
    }
  }

  const foldedBlanket = MeshBuilder.CreateBox('Сложенный плед на вашей полке', { width: 0.66, height: 0.055, depth: 0.64 }, scene);
  foldedBlanket.parent = bedding;
  foldedBlanket.position.set(0.04, 0.73, 1.56);
  foldedBlanket.material = interior.blanket;
  foldedBlanket.metadata = { interaction: 'berth-blanket', label: 'Развернуть плед' };
  const spreadBlanket = MeshBuilder.CreateBox('Плед на вашей полке', { width: 1.55, height: 0.045, depth: 0.68 }, scene);
  spreadBlanket.parent = bedding;
  spreadBlanket.position.set(-0.46, 0.73, 1.56);
  spreadBlanket.material = interior.blanket;
  spreadBlanket.metadata = { interaction: 'berth-blanket', label: 'Сложить плед' };
  spreadBlanket.setEnabled(false);

  const hallMeshes = [...stationHall.root.getChildMeshes(), ...securityCheckpoint.getChildMeshes(), ...departureBoard.mesh.getChildMeshes(), ...stationDetails.root.getChildMeshes()];
  stationHall.lights.forEach(light => { light.includedOnlyMeshes = hallMeshes; });
  const exteriorTrain = scene.getTransformNodeByName('Наружная конструкция состава')!;
  const stationMeshes = station.getChildMeshes();
  const cityMeshes = prologue.taxiCity.getChildMeshes().map(mesh => ({ mesh, opacity: mesh.visibility }));
  let cityVisibility = 1;
  let stationVisibility = 1;
  platformLight.includedOnlyMeshes = [...stationMeshes.filter(mesh => !mesh.isDescendantOf(stationHall.root) && !mesh.isDescendantOf(underpass.root)), ...exteriorTrain.getChildMeshes()];
  nextPlatformLight.includedOnlyMeshes = platformLight.includedOnlyMeshes;

  // The locomotive faces −Z. Reflect the route only after batching local
  // geometry so the rear window sees sleepers and platforms receding toward +Z.
  landscape.scaling.z = -1;
  const trainMeshes = train.getChildMeshes();
  // Keep outdoor lighting out of the apartment even when the sun shadow map moves.
  const apartmentMeshes = [...prologue.roomMeshes, ...homeMorning.roomMeshes];
  prologue.spill.includedOnlyMeshes = apartmentMeshes;
  daylight.excludedMeshes = [...departure.landingMeshes, ...apartmentMeshes];
  sun.excludedMeshes = [...underpass.root.getChildMeshes(), ...trainMeshes, ...prologue.courtyardSurfaces, ...daylight.excludedMeshes];
  const sideRoomMaterials = new Set(homeMorning.roomMeshes.map(mesh => mesh.material));
  // Match the old shaded ground across the whole yard. Local lamps still
  // illuminate the entrance, pavement and taxi normally.
  const yardMoon = new DirectionalLight('Рассеянный свет во дворе', sun.direction.clone(), scene);
  yardMoon.parent = prologue.home;
  yardMoon.diffuse.copyFrom(sun.diffuse);
  yardMoon.intensity = sun.intensity * shadows.darkness;
  yardMoon.renderPriority = sun.renderPriority;
  yardMoon.includedOnlyMeshes = prologue.courtyardSurfaces;
  const trainCasters = trainMeshes.filter(mesh => (mesh.material?.alpha ?? 1) >= 1);
  const trainMaterials = new Set(trainMeshes.map(mesh => mesh.material));
  for (const mesh of trainMeshes) mesh.computeWorldMatrix(true);
  // The walking model crosses into the same pool of light as the seated pose.
  const fixtureMeshes = [...trainMeshes, ...platformConductor.root.getChildMeshes()];
  for (const light of fixtureLights) light.includedOnlyMeshes = fixtureMeshes;
  for (const light of readingLights) light.includedOnlyMeshes = trainMeshes.filter(mesh => {
    const bounds = mesh.getBoundingInfo().boundingBox;
    return bounds.maximumWorld.z > -1 && bounds.minimumWorld.z < 2.5;
  });
  passingWindowLight.includedOnlyMeshes = readingLights[0].includedOnlyMeshes;
  for (const light of restaurantLights) light.includedOnlyMeshes = trainMeshes.filter(mesh => mesh.getBoundingInfo().boundingBox.maximumWorld.z > 36);
  const interiorMaterials = new Set([...trainMeshes, ...stationHall.root.getChildMeshes()].map(mesh => mesh.material));
  let shadowedFixture: Vector3 | null = null;
  for (const surface of scene.materials) {
    if (surface instanceof PBRMaterial || surface instanceof StandardMaterial) surface.maxSimultaneousLights = trainMaterials.has(surface) || sideRoomMaterials.has(surface) || roadMaterials.has(surface) ? 6 : 4;
    if (interiorMaterials.has(surface)) surface.fogEnabled = false;
    if (surface instanceof PBRMaterial && trainMaterials.has(surface)) surface.environmentIntensity = Math.min(surface.environmentIntensity, 0.32);
    if (surface instanceof PBRMaterial && surface.name.includes('Soft undyed cotton')) {
      surface.specularIntensity = 0.25;
      if (surface.bumpTexture) surface.bumpTexture.level = 0.12;
    }
  }
  treeMaterial.maxSimultaneousLights = 2;
  firMaterial.maxSimultaneousLights = 2;
  const curtainCloth = scene.getMeshByName('Полотно оконной шторы')!;
  const curtainRail = scene.getMeshByName('Нижняя планка шторы')!;
  worldRoot.position.set(stationOrigin.x, 0, stationOrigin.z);

  function homeFloorHeight(x: number, z: number) {
    if (Math.abs(footHeight) < 0.25) {
      const roomFloor = homeMorning.floorHeight(x, z);
      if (roomFloor !== null) return roomFloor;
    }
    return departure.floorHeight(x, z, footHeight);
  }

  function blockedByTaxi(x: number, z: number) {
    if (returnTaxi.isEnabled() && insideTaxi(x, z, returnTaxi.position, returnTaxi.rotation.y)) return true;
    if (stationDepartureSeconds < 18) {
      const pose = leavingBay(stationDepartureSeconds - 1.1);
      return insideTaxi(x, z, pose, pose.yaw);
    }
    return false;
  }

  function canStand(x: number, z: number) {
    if (location === 'beach') return false;
    if (location === 'home') {
      if (homeFloorHeight(x, z) === null) return false;
      if (footHeight > -0.25 && z > 3.2 && z < 3.7 && apartmentDoor.rotation.y > -0.9) return false;
      if (departure.areaAt(x, z, footHeight) !== 'apartment') return true;
      return ![...prologue.obstacles, ...homeMorning.obstacles].some(wall => x > wall.left - 0.17 && x < wall.right + 0.17 && z > wall.near - 0.17 && z < wall.far + 0.17);
    }
    if (location === 'taxi') {
      const door = scene.getTransformNodeByName('Правая задняя дверь такси');
      return latestSnapshot?.taxiStatus === 'stopped' && latestSnapshot.taxiDoorOpen && !!door && door.rotation.y < -0.65 && x >= -0.05 && x <= 1.6 && z >= -1.10 && z <= -0.16;
    }
    const doorX = location === 'station' ? x - train.position.x : x;
    const doorway = trainDoorOpen && trainEntryDoor.rotation.y > 1.25 && z > -11.07 && z < -10.33 && doorX >= 1.0 && doorX <= 2.9;
    if (location === 'train' && !doorway && (x < -1.48 || x > 1.48 || z < -11.55 || z > 59.45)) return false;
    if (location === 'station' && !doorway) {
      const floor = stationFloor(x, z, footHeight, stationTrack(latestSnapshot?.stationName ?? ''));
      if (floor === null) return false;
      if (floor < -1 || (floor < 0 && z < 28)) return true;
      if (stationDetails.blocksArchBase(x, z)) return false;
      if (stationTowns.blocks(x, z)) return false;
      if (!stationTowns.active() && Math.abs(x - 12.92) < 0.25 && [-46.5, -39.5, -34].some(post => Math.abs(z - post) < 0.25)) return false;
      if (blockedByTaxi(x, z)) return false;
    }
    if (location === 'station' && latestSnapshot?.securityStage === 'unscanned' && x > 6.85 && x < 8.15 && camera.position.z <= -23 && z > -23) return false;
    if (location === 'train' && cabinFurnitureBlocks(x, z)) return false;
    const obstacles = location === 'train' ? b.walls : b.stationWalls;
    return !obstacles.some(wall => x > wall.left - 0.17 && x < wall.right + 0.17 && z > wall.near - 0.17 && z < wall.far + 0.17);
  }

  function tryMove(x: number, z: number) {
    if (!canStand(x, z)) return false;
    const exitsStation = location === 'station' && latestSnapshot?.phase === 'arrived' && !latestSnapshot.leftFinalStation &&
      x > 6.1 && x < 8.9 && camera.position.z >= -29.12 && z < -29.12;
    if (exitsStation && latestSnapshot?.luggageStowed) return false;
    if (location === 'station' && !latestSnapshot?.securityGatePassed && x > 6.85 && x < 8.15 && camera.position.z <= -23 && z > -23) callbacks.passedSecurityGate();
    // Start the onboard clock only after the passenger has cleared the door.
    const doorX = x - train.position.x;
    if (location === 'station' && doorX >= 1 && doorX <= 1.43 && z > -11.07 && z < -10.33 && trainDoorOpen) {
      if (!callbacks.crossedTrainDoor('board')) return false;
      showPlatformConductor(false);
      trainDoorOpen = false;
      // Both sides share a world pose. Inside the carriage the camera follows the train.
      camera.parent = train;
      x = doorX;
      location = preparedScene = 'train'; currentPlace = ''; setFocus(null);
    } else if (location === 'train' && x > 2.1) {
      if (!callbacks.crossedTrainDoor('leave')) return false;
      camera.parent = worldRoot;
      x += train.position.x;
      location = preparedScene = 'station'; currentPlace = ''; setFocus(null);
    }
    if (location === 'home') footHeight = homeFloorHeight(x, z)!;
    if (location === 'station') footHeight = stationFloor(x, z, footHeight, stationTrack(latestSnapshot?.stationName ?? '')) ?? 0;
    camera.position.x = x;
    camera.position.z = z;
    if (exitsStation) callbacks.interact('journey-exit');
    if (location === 'taxi' && x > 1.25 && callbacks.exitedTaxi()) {
      if (latestSnapshot?.goingToBeach) {
        // The entire shore is already visible. Keep it on screen while the
        // next update transfers both camera and car to shore coordinates.
        preparedScene = 'beach';
        return true;
      }
      camera.getViewMatrix(true);
      const position = camera.globalPosition.clone();
      camera.parent = worldRoot;
      camera.position.copyFrom(position.subtract(worldRoot.position));
      camera.rotation.y += prologue.taxiVehicle.rotation.y;
      camera.position.y = 1.64;
      footHeight = 0; location = 'station'; view = 'walk'; currentPlace = ''; setFocus(null);
      // The platform is already visible from the car. Keep the exit pose and the loaded scene.
      preparedScene = 'station';
      stationDepartureSeconds = 0;
    }
    return true;
  }

  function reportPlace() {
    if (location === 'beach') { currentPlace = 'Ночной пляж'; return; }
    if (location === 'home') {
      const area = departure.areaAt(camera.position.x, camera.position.z, footHeight);
      if (area !== homeArea) { homeArea = area; callbacks.homeAreaChanged(area); }
      callbacks.homePosition?.(camera.position.x, camera.position.z, footHeight);
    }
    const stationPlace = camera.position.x < 0 ? platformPlace(camera.position.x, footHeight) : camera.position.z < -29 ? 'Перед входом в вокзал' : camera.position.z < -13 ? 'Зал вокзала' : platformPlace(camera.position.x, footHeight);
    const apartmentPlace = camera.position.x > 3.4 ? camera.position.z < 0 ? 'Ванная' : 'Гардеробная' : 'Квартира';
    const place = location === 'home' ? ({ apartment: apartmentPlace, stairwell: 'Лестничная клетка', courtyard: 'Двор у подъезда' }[homeArea]) : location === 'taxi' ? 'Такси' : location === 'station' ? stationPlace : camera.position.x < 0.65 && camera.position.z > -0.55 && camera.position.z < 1.95 ? 'Купе 9–12' : camera.position.z > 36 ? 'Вагон-ресторан' : camera.position.z > carBounds(12).near ? 'Купейный вагон' : camera.position.z < -9.3 ? 'У проводницы' : 'Вагон 07';
    if (place !== currentPlace) { currentPlace = place; callbacks.moved(place); }
  }

  function setFocus(id: string | null, label = '', position: Vector3 | null = null) {
    focusedPosition = position?.clone() || null;
    if (focusedId === id && focusedLabel === label) return;
    focusedId = id;
    focusedLabel = label;
    callbacks.focus(id, label);
  }

  function interactionFor(node: Node | null) {
    while (node && !node.metadata?.interaction) node = node.parent;
    if (!node) return null;
    const id = node.metadata.interaction as string;
    if (id === 'train-door') {
      if (trainDoorOpen || (location === 'station' && latestSnapshot && !latestSnapshot.documentsChecked)) return null;
      return { id, label: 'Открыть дверь вагона' };
    }
    if (id === 'conductor' && (location !== 'station' || latestSnapshot?.documentsChecked)) return null;
    if (id === 'restaurant-seat' && (location !== 'train' || view !== 'walk')) return null;
    if (location !== 'taxi' && id.startsWith('taxi-')) return null;
    if (id.startsWith('ceiling-light-')) {
      if (latestSnapshot && (location !== 'train' || camera.position.x > 0.61)) return null;
      const on = latestSnapshot?.cabinLights[id] !== false;
      return { id, label: on ? 'Выключить свет в купе' : 'Включить свет в купе' };
    }
    const vestibule = vestibules.doors.get(id);
    if (vestibule) return { id, label: vestibule.open ? 'Закрыть дверь тамбура' : 'Открыть дверь тамбура' };
    const cabin = cabins.find(candidate => candidate.id === id);
    if (cabin) return { id, label: `${cabin.open ? 'Закрыть' : 'Открыть'} дверь купе` };
    if (latestSnapshot && id === 'security-drop' && latestSnapshot.securityStage !== 'unscanned') return null;
    if (latestSnapshot && id === 'security-pickup' && latestSnapshot.securityStage !== 'ready') return null;
    if (id === 'luggage-shelf' || id === 'luggage') {
      if (location !== 'train' || !latestSnapshot || camera.position.x > 0.63 || Math.abs(camera.position.z - cabinCenter) > 1.25) return null;
      if (latestSnapshot.phase === 'arrived') return latestSnapshot.luggageStowed ? { id: 'luggage', label: 'Забрать сумку' } : null;
      return !latestSnapshot.luggageStowed && view === 'walk' ? { id: 'stow-luggage', label: 'Положить сумку на верхнюю полку' } : null;
    }
    if (id === 'home-taxi-seat' || id === 'home-taxi-door') {
      if (location !== 'home' || latestSnapshot?.taxiStatus !== 'waiting') return null;
      return latestSnapshot.taxiDoorOpen
        ? { id: 'home-taxi-seat', label: 'Сесть на заднее сиденье' }
        : { id: 'home-taxi-door', label: 'Открыть заднюю дверь такси' };
    }
    if (id === 'return-taxi-door' && latestSnapshot && (!latestSnapshot.leftFinalStation || latestSnapshot.returnTaxiArrivalProgress < 1 || latestSnapshot.goingToBeach)) return null;
    if (id === 'return-taxi-door' && latestSnapshot) return { id, label: latestSnapshot.returnTaxiDoorOpen ? 'Сесть в такси' : 'Открыть заднюю дверь такси' };
    if (id === 'home-bedside-lamp' && latestSnapshot) return { id, label: latestSnapshot.bedsideLampOn ? 'Выключить лампу у кровати' : 'Включить лампу у кровати' };
    if (id === 'taxi-cabin-light' && latestSnapshot) return { id, label: latestSnapshot.taxiCabinLightOn ? 'Выключить свет в салоне' : 'Включить свет в салоне' };
    if (id === 'cabin-tea' && latestSnapshot) {
      if (location !== 'train' || camera.position.x > 0.62 || Math.abs(camera.position.z - cabinCenter) > 1.25) return null;
      if (latestSnapshot.cabinTeaPhase === 'refill') {
        return latestSnapshot.luggageStowed ? { id: 'brew-tea', label: 'Заварить чай' } : null;
      }
      if (latestSnapshot.cabinTeaPhase !== 'ready') return null;
    }
    if (id === 'berth-blanket' && latestSnapshot) return { id, label: latestSnapshot.blanketOpen ? 'Сложить плед' : 'Развернуть плед' };
    if ((id === 'reading-light' || id === 'opposite-light') && latestSnapshot) {
      if (location !== 'train') return null;
      const lit = id === 'reading-light' ? latestSnapshot.readingLightOn : latestSnapshot.oppositeLightOn;
      return { id, label: lit ? 'Выключить лампу у полки' : 'Включить лампу у полки' };
    }
    if (id === 'window' && latestSnapshot && (location !== 'train' || camera.position.x > 0.65 || camera.position.z < -0.55 || camera.position.z > 1.95)) return null;
    if (id === 'window-curtain' && latestSnapshot) return { id, label: latestSnapshot.curtainClosed ? 'Поднять штору' : 'Опустить штору' };
    if (id === 'home-bathroom-door') return { id, label: latestSnapshot?.bathroomDoorOpen ? 'Закрыть ванную' : 'Открыть ванную' };
    if (id === 'home-wardrobe-door') return { id, label: latestSnapshot?.wardrobeDoorOpen ? 'Закрыть гардеробную' : 'Открыть гардеробную' };
    if (id === 'home-sink' && latestSnapshot?.homeWashed) return null;
    if (id === 'home-clothes' && latestSnapshot?.dressed) return null;
    if (id === 'home-door' && latestSnapshot?.apartmentDoorOpen) return null;
    if (id === 'building-door' && latestSnapshot?.buildingDoorOpen) return null;
    if (id === 'taxi-door' && latestSnapshot?.taxiDoorOpen) return null;
    const label = id === 'home-phone' ? 'Взять телефон' : node.metadata.label as string;
    return { id, label };
  }

  const interactionCandidates = scene.meshes.flatMap(mesh => {
    // Keep controls that are inactive in the initial scene available for later proximity checks.
    const interaction = ['luggage-shelf', 'luggage', 'taxi-cabin-light', 'home-taxi-seat', 'home-taxi-door', 'return-taxi-door', 'restaurant-seat'].includes(mesh.metadata?.interaction) ? mesh.metadata : interactionFor(mesh);
    return interaction ? [{ mesh, interaction }] : [];
  });

  function pickable(mesh: AbstractMesh) {
    return mesh.isEnabled() && mesh.isVisible && mesh.visibility > 0 && mesh.isPickable;
  }

  function pickInteraction() {
    camera.getViewMatrix(true);
    const eye = camera.globalPosition;
    const forward = camera.getForwardRay(3.1, camera.getWorldMatrix(), eye);
    const exactHit = scene.pickWithRay(forward, pickable);
    const exactInteraction = interactionFor(exactHit?.pickedMesh || null);
    if (exactInteraction) { setFocus(exactInteraction.id, exactInteraction.label, exactHit?.pickedPoint || null); return; }
    // Keep the aim on an inactive table, shelf or bag. Otherwise the nearby
    // lamp or berth takes over as soon as the current action finishes.
    const aimedAt = exactHit?.pickedMesh?.metadata?.interaction;
    if (aimedAt === 'cabin-tea' || aimedAt === 'luggage-shelf' || aimedAt === 'luggage') {
      setFocus(null);
      return;
    }
    let selected: { id: string; label: string } | null = null;
    let selectedPosition: Vector3 | null = null;
    let bestScore = Infinity;
    for (const { mesh } of interactionCandidates) {
      if (!pickable(mesh)) continue;
      const interaction = interactionFor(mesh);
      if (!interaction || interaction.id === 'home-bedside-lamp' || interaction.id === 'taxi-cabin-light') continue;
      const bounds = mesh.getBoundingInfo().boundingSphere;
      if (bounds.radiusWorld > 2) continue;
      const direction = bounds.centerWorld.subtract(eye);
      const distance = direction.length();
      if (distance > 2.7 || distance < 0.05) continue;
      direction.scaleInPlace(1 / distance);
      const alignment = Vector3.Dot(forward.direction, direction);
      if (alignment < (interaction.id === 'bench' ? 0.75 : 0.9272)) continue;
      const score = (1 - alignment) * 7 + distance * 0.04;
      if (score >= bestScore) continue;
      const sight = scene.pickWithRay(new Ray(eye, direction, distance + 0.05), pickable);
      if (interactionFor(sight?.pickedMesh || null)?.id !== interaction.id) continue;
      selected = interaction;
      selectedPosition = sight?.pickedPoint || bounds.centerWorld;
      bestScore = score;
    }
    setFocus(selected?.id || null, selected?.label || '', selectedPosition);
  }

  function onKeyDown(event: KeyboardEvent) {
    if (!active || bunkMotion || benchMotion || prologue.isTaxiBoarding) return;
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
    keys.add(event.code);
    if (event.code === 'KeyF' && location === 'taxi') pickInteraction();
    if (event.code === 'KeyF' && !event.repeat && focusedId) {
      event.preventDefault();
      lastInteraction = { id: focusedId, position: focusedPosition?.clone() || null };
      callbacks.interact(focusedId);
    }
  }
  function onKeyUp(event: KeyboardEvent) { keys.delete(event.code); }
  let lookingAround = false;
  let lastPointerX = 0;
  let lastPointerY = 0;
  function onPointerDown(event: PointerEvent) {
    if (!active || bunkMotion || benchMotion || prologue.isTaxiBoarding || event.button !== 0) return;
    lookingAround = true;
    lastPointerX = event.clientX;
    lastPointerY = event.clientY;
    canvas.setPointerCapture(event.pointerId);
  }
  function stopLooking() { lookingAround = false; }
  function onPointerMove(event: PointerEvent) {
    if (!active || bunkMotion || benchMotion || prologue.isTaxiBoarding || !lookingAround) return;
    camera.rotation.y += (event.clientX - lastPointerX) * 0.010;
    camera.rotation.x += (event.clientY - lastPointerY) * 0.008;
    camera.rotation.x = Math.max(-1.2, Math.min(1.2, camera.rotation.x));
    lastPointerX = event.clientX;
    lastPointerY = event.clientY;
  }
  function onBlur() { keys.clear(); stopLooking(); }
  function onResize() {
    engine.setHardwareScalingLevel(Math.max(1.2, window.innerWidth / 1280, window.innerHeight / 800));
  }
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', stopLooking);
  window.addEventListener('pointercancel', stopLooking);
  window.addEventListener('blur', onBlur);
  window.addEventListener('resize', onResize);
  canvas.addEventListener('pointerdown', onPointerDown);
  function meshReadyForScene(mesh: AbstractMesh) {
    if (!mesh.isReady(false)) return false;
    for (const subMesh of mesh.subMeshes ?? []) {
      const material = subMesh.getMaterial();
      if (material?.getActiveTextures().some(texture => !texture.isReadyOrNotBlocking())) return false;
      const effect = subMesh.effect;
      if (effect && !effect.isReady()) return false;
    }
    return true;
  }
  scene.onAfterRenderObservable.add(() => {
    if (!preparingScene) return;
    const ready = readyMeshes.filter(mesh => mesh.isEnabled() && mesh.isVisible && mesh.visibility > 0).every(meshReadyForScene);
    if (!ready) { renderedReadyFrame = false; return; }
    if (!renderedReadyFrame) { renderedReadyFrame = true; return; }
    for (const [material, allowHotSwapping] of shaderSettings) material.allowShaderHotSwapping = allowHotSwapping;
    shaderSettings.clear();
    readyMeshes = [];
    preparingScene = false;
    callbacks.sceneLoading?.(false);
  });
  if (import.meta.env.DEV) {
    const instrumentation = new SceneInstrumentation(scene);
    let nextPerformanceUpdate = 0;
    scene.onAfterRenderObservable.add(() => {
      if (performance.now() < nextPerformanceUpdate) return;
      nextPerformanceUpdate = performance.now() + 1000;
      canvas.dataset.renderFps = engine.getFps().toFixed(1);
      canvas.dataset.renderMeshes = String(scene.getActiveMeshes().length);
      canvas.dataset.renderDrawCalls = String(instrumentation.drawCallsCounter.current);
      canvas.dataset.landscapeLights = routeTerrain.meshes[0].lightSources.map(light => `${light.name}:${light.intensity}`).join('|');
      canvas.dataset.renderSize = `${engine.getRenderWidth()}×${engine.getRenderHeight()}`;
      canvas.dataset.playerPosition = `${camera.position.x.toFixed(3)}:${camera.position.y.toFixed(3)}:${camera.position.z.toFixed(3)}`;
      canvas.dataset.footHeight = footHeight.toFixed(3);
      canvas.dataset.pendingMeshes = preparingScene ? readyMeshes.filter(mesh => mesh.isEnabled() && mesh.isVisible && mesh.visibility > 0 && !meshReadyForScene(mesh)).slice(0, 10).map(mesh => mesh.name).join(" | ") : "";
      canvas.dataset.groundScroll = groundColor.uOffset.toFixed(3);
      canvas.dataset.ballastScroll = (ballast.albedoTexture as Texture).uOffset.toFixed(3);
    });
    scene.onDisposeObservable.add(() => instrumentation.dispose());
  }
  let suspended = false;
  let firstFrameAfterPause = false;
  const trainSway = createTrainSway(jointHalf);
  const baseRidePosition = new Vector3(), baseRideRotation = new Vector3();
  let applyingRideSway = false;
  scene.onBeforeRenderObservable.add(() => {
    if (location !== 'train') return;
    const offset = trainSway.offset;
    baseRidePosition.copyFrom(camera.position);
    baseRideRotation.copyFrom(camera.rotation);
    applyingRideSway = true;
    camera.position.x += offset.x;
    camera.position.y += offset.y;
    camera.rotation.x += offset.pitch;
    camera.rotation.y += offset.yaw;
    camera.rotation.z += offset.roll;
  });
  scene.onAfterRenderObservable.add(() => {
    if (!applyingRideSway) return;
    camera.position.copyFrom(baseRidePosition);
    camera.rotation.copyFrom(baseRideRotation);
    applyingRideSway = false;
  });
  function setPaused(value: boolean) {
    if (value === suspended) return;
    suspended = value;
    firstFrameAfterPause = !value;
  }
  engine.runRenderLoop(() => {
    if (suspended) return;
    // Babylon measures skeletal animation time between renders, including hidden tabs.
    if (firstFrameAfterPause) {
      scene.animationTimeScale = 0;
      scene.render();
      scene.animationTimeScale = 1;
      firstFrameAfterPause = false;
    } else scene.render();
  });

  function setChunkBiome(index: number, biome: string, minute: number, segmentId: number) {
    const clearing = trainVistas.setChunk(index, biome, minute, segmentId);
    nearFoliageObjects[index].setEnabled(!clearing);
    villageObjects[index].setEnabled(false);
    forestObjects[index].setEnabled(!clearing && ['forest', 'station', 'hills', 'mountains'].includes(biome));
    cityObjects[index].setEnabled(false);
    riverObjects[index].setEnabled(biome === 'river');
    fieldObjects[index].setEnabled(biome === 'fields' || biome === 'steppe');
  }

  function fillScenerySegment(index: number, segmentId: number) {
    lineSupports[index].setEnabled(!stationYard(segmentId * 65));
    routeTerrain.update(index, segmentId);
    const minute = trainRouteMinute(Math.max(0, segmentId * 65));
    const biome = trainRouteBiome(minute);
    const character = trainLandscapeCharacter(segmentId, biome);
    const density = { birch: 0.14, sparse: 0.28, pine: 1, clearing: 0.12, rocky: 0.22, orchard: 0.10, telegraph: 0.15 }[character];
    let seed = Math.imul(segmentId + 17011, 2654435761) >>> 0;
    function next() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    const clusterCenters = [-24 + next() * 16, -5 + next() * 14, 18 + next() * 12];
    const segmentDensity = (0.42 + next() * 0.56) * density;
    const matrix = Matrix.Identity();
    for (const buffer of foliageBuffers) {
      if (buffer.index !== index || buffer.parent === cityObjects[index] || buffer.parent === villageObjects[index]) continue;
      const conifer = buffer.kind === 'fir';
      const treeBand = buffer.kind !== 'shrub';
      const hidden = conifer && ['birch', 'orchard', 'telegraph'].includes(character) || treeBand && character === 'clearing' && buffer.parent === nearFoliageObjects[index];
      buffer.mesh.setEnabled(!hidden);
      if (hidden) continue;
      const pairs = buffer.kind === 'fir' ? 1 : 2;
      const count = Math.max(pairs, Math.floor(buffer.capacity * segmentDensity / pairs) * pairs);
      for (let item = 0; item < count; item += pairs) {
        const side = next() < 0.5 ? -1 : 1;
        let depth = 10 + Math.pow(next(), 1.5) * 105;
        let size = 0.65 + next() * 1.65;
        let z = clusterCenters[Math.floor(next() * clusterCenters.length)] + (next() - 0.5) * 18;
        z = Math.max(-31, Math.min(31, z));
        if (buffer.parent === nearFoliageObjects[index]) {
          depth = buffer.kind === 'shrub' ? 8 + next() * 15 : 13 + next() * 24;
          size = buffer.kind === 'shrub' ? 0.45 + next() * 0.9 : 0.65 + next() * 1.15;
        }
        if (buffer.parent === fieldObjects[index]) {
          depth = 100 + next() * 95;
          size = 1.15 + next() * 1.45;
          z = next() * 64 - 32;
        }
        if (character === 'clearing' && treeBand) depth = 135 + next() * 95;
        let x = side < 0 ? -depth : depth + 23;
        const absoluteZ = segmentId * 65 + z;
        const banks = routeRiverBanks(absoluteZ);
        if (buffer.parent === riverObjects[index]) x = banks.far - banks.depth - 2 - next() * 28;
        if (x < 0 && x > -39) x -= 32 * stationYard(absoluteZ);
        if (banks.strength > 0.005 && x < banks.near && x > banks.far) x = banks.far - banks.depth - 4 - next() * 14;
        if (x > 0 && x < 84) {
          const nearby = nearestRouteStation(absoluteZ);
          if (inStationTown(nearby.name, x, nearby.distance - absoluteZ)) x += 85;
        }
        const height = buffer.kind === 'shrub' ? 1.05 : buffer.kind === 'fir' ? 1.9 : 2.95;
        const rotation = next() * Math.PI;
        for (let plane = 0; plane < pairs; plane++) {
          Matrix.ComposeToRef(new Vector3(size, size, size), Quaternion.RotationYawPitchRoll(rotation + plane * Math.PI / 2, 0, 0), new Vector3(x, routeTerrainHeight(x, absoluteZ) + size * height - 0.03, z), matrix);
          matrix.copyToArray(buffer.data, (item + plane) * 16);
        }
      }
      buffer.mesh.thinInstanceCount = count;
      buffer.mesh.thinInstanceBufferUpdated('matrix');
      buffer.mesh.thinInstanceRefreshBoundingInfo(true);
    }
    for (const model of sceneryModels) {
      if (model.index !== index) continue;
      const { node, side, scale } = model;
      node.setEnabled(character === 'pine' || (character === 'sparse' || character === 'rocky') && next() < 0.35);
      const x = side < 0 ? -10 - next() * 18 : 33 + next() * 18;
      const z = next() * 62 - 31;
      if (side < 0 && stationYard(segmentId * 65 + z)) node.setEnabled(false);
      const nearby = nearestRouteStation(segmentId * 65 + z);
      if (inStationTown(nearby.name, x, nearby.distance - segmentId * 65 - z)) node.setEnabled(false);
      node.position.set(x, routeTerrainHeight(x, segmentId * 65 + z), z);
      node.scaling.copyFrom(scale).scaleInPlace(0.55 + next() * 0.85);
      node.rotation.y = next() * Math.PI * 2;
    }
    const trackLamp = trackLampChunks.find(lamp => lamp.parent === sceneryChunks[index]);
    if (trackLamp) {
      trackLamp.position.z = next() * 48 - 24;
      trackLamp.setEnabled(!stationYard(segmentId * 65 + trackLamp.position.z));
    }
    setChunkBiome(index, biome, minute, segmentId);
  }

  const running = () => keys.has('ShiftLeft') || keys.has('ShiftRight');
  function updateFootsteps(distance: number) {
    if (distance < 0.0001) {
      distanceSinceStep = 0;
      walkingCameraOffset = 0;
      return;
    }
    distanceSinceStep += distance;
    const stride = running() ? 1.1 : 0.8;
    if (distanceSinceStep < stride) return;
    distanceSinceStep -= stride;
    walkingCameraOffset = walkingCameraOffset > 0 ? -0.008 : 0.008;
    let surface: 'wood' | 'tile' | 'pavement' | 'carpet' = 'carpet';
    if (location === 'home') surface = homeArea === 'courtyard' ? 'pavement' : homeArea === 'stairwell' || camera.position.x > 3.4 && camera.position.z < 0 ? 'tile' : 'wood';
    if (location === 'station') surface = (camera.position.z >= -29 && camera.position.z < -13) || currentPlace === 'Подземный переход' ? 'tile' : 'pavement';
    callbacks.stepped?.(surface);
  }

  async function prepareRide(snapshot: WorldSnapshot) {
    // A skip changes the visible scenery without changing the location key.
    // Reuse the scene readiness checks while the screen is still covered.
    preparedScene = '';
    update(snapshot, 0);
    while (preparingScene) {
      await new Promise<void>(resolve => scene.onAfterRenderObservable.addOnce(() => resolve()));
    }
    // Wait for the GPU to finish the destination frame before revealing it.
    await engine.readPixels(0, 0, 1, 1);
  }

  function update(snapshot: WorldSnapshot, seconds: number) {
    const sceneKey = snapshot.location;
    const sceneChanged = sceneKey !== preparedScene && !!callbacks.sceneLoading;
    if (sceneChanged) {
      preparedScene = sceneKey;
      preparingScene = true;
      renderedReadyFrame = false;
      setActive(false);
      callbacks.sceneLoading?.(true);
    }
    const step = preparingScene ? 0 : Math.min(seconds, 0.06);
    for (const lamp of lampDrift) {
      lamp.remaining -= step;
      if (lamp.remaining <= 0) {
        lamp.target = 0.98 + Math.random() * 0.04;
        lamp.remaining = 3 + Math.random() * 5;
      }
      const change = Math.max(-step * 0.004, Math.min(step * 0.004, lamp.target - lamp.brightness));
      lamp.brightness += change;
      lamp.light.intensity = lamp.intensity * lamp.brightness;
      lamp.shade.emissiveColor.set(2.1 * lamp.brightness, 1.35 * lamp.brightness, 0.55 * lamp.brightness);
    }
    latestSnapshot = snapshot;
    if (snapshot.location !== location) {
      if (snapshot.location === 'train') enterTrain();
      else if (snapshot.location === 'station') enterStation();
      else goTo(snapshot.location);
    }
    const prologueActive = location === 'home' || location === 'taxi';
    const leavingPlatform = location === 'station' && snapshot.phase === 'travel';
    trainDepartureOffset = leavingPlatform ? Math.min(90, trainDepartureOffset + step * 11) : 0;
    train.position.z = -trainDepartureOffset;
    const trainDeparted = leavingPlatform && trainDepartureOffset >= 90;
    const beachRide = location === 'taxi' && snapshot.goingToBeach;
    const beachSeconds = snapshot.taxiRideProgress * taxiRideSeconds;
    const taxiApproachingStation = location === 'taxi' && (beachRide ? beachSeconds < joinSeconds + 3 : snapshot.taxiRideProgress > 0.60);
    if (location !== 'station') stationDepartureSeconds = Infinity;
    const taxiAtStation = stationDepartureSeconds < 18;
    const originPlatform = snapshot.location !== 'train' && snapshot.stationName === STOPS[0].name;
    const routeDistance = trainRouteDistance(originPlatform ? TIMES.departure : snapshot.minute);
    const visibleStation = nearestRouteStation(routeDistance);
    station.position.z = routeDistance - visibleStation.distance;
    const track = stationTrack(visibleStation.name);
    islands.gates.setEnabled(track === 2);
    turnout.select(track, visibleStation.distance);
    // The consist is one rigid model. Align the carriage at the passenger's
    // window so the rails stay beneath it even when walking to the dining car.
    const pivot = location === 'train' ? camera.position.z : 0;
    const alignment = trackPose(track, train.position.z - station.position.z + pivot);
    train.position.x = alignment.x - pivot * Math.sin(alignment.yaw);
    train.rotation.y = alignment.yaw;
    // Fade the distant skyline before reusing the station for the next stop.
    // The shortest leg is 1053 m, so the switch always happens out of sight.
    const visibility = Math.min(1, Math.max(0, (525 - Math.abs(station.position.z)) / 40));
    const showStation = taxiApproachingStation || location === 'station' || location === 'train' && visibility > 0;
    if (showStation && visibility !== stationVisibility) {
      stationVisibility = visibility;
      for (const mesh of stationMeshes) mesh.visibility = visibility;
    }
    // Clear the neighbouring main line before the island branch crosses it.
    const passingVisibility = track === 1 ? visibility : Math.min(1, Math.max(0, (220 - Math.abs(station.position.z)) / 170));
    listenerSpeed = location === 'train' && snapshot.moving ? trainRouteSpeed(snapshot.minute) * trainClockRate : 0;
    neighbour = ambientTrain.update(showStation, location === 'train' && snapshot.moving, step, station.position.z, passingVisibility, routeDistance, listenerSpeed);
    train.setEnabled((!prologueActive && location !== 'beach' && !trainDeparted) || taxiApproachingStation);
    landscape.setEnabled(!prologueActive && location !== 'beach' || taxiApproachingStation);
    station.setEnabled(showStation);
    stationHall.lights.forEach(light => light.setEnabled(showStation));
    platformLight.setEnabled(showStation);
    nextPlatformLight.setEnabled(showStation);
    const beachApproaching = location === 'taxi' && snapshot.goingToBeach && snapshot.taxiRideProgress > 0.7;
    beach.root.parent = beachApproaching ? prologue.taxi : worldRoot;
    beach.root.position.set(beachApproaching ? -258 : 0, 0, beachApproaching ? shoreOriginZ : 0);
    beach.root.setEnabled(location === 'beach' || beachApproaching);
    if (location === 'beach' || beachApproaching) beach.update(step);
    const platformZ = camera.globalPosition.z - worldRoot.position.z - station.position.z;
    const platformX = camera.globalPosition.x - worldRoot.position.x;
    const island = platformX < -6.7 && footHeight > -1;
    const lampX = island ? (platformX < -18.9 ? -22.5 : -10.5) - 1.08 : 6.2;
    const lamps = island ? [-6, 9, 28, 44, 59] : [-4, 9, 22, 35, 48, 61];
    lamps.sort((a, b) => Math.abs(a - platformZ) - Math.abs(b - platformZ));
    platformLight.position.set(lampX, island ? 4.12 : 3.78, lamps[0]);
    nextPlatformLight.position.set(lampX, island ? 4.12 : 3.78, lamps[1]);
    for (const light of [platformLight, nextPlatformLight]) {
      if (light.position.z === 35) light.diffuse.set(0.78, 0.90, 0.68);
      else light.diffuse.set(1, 0.76, 0.43);
    }
    showPlatformConductor(snapshot.conductorOnPlatform);
    if (location === 'station' && snapshot.conductorOnPlatform && snapshot.documentsChecked) trainDoorOpen = true;
    prologue.home.setEnabled(location === 'home' || boardingInYard);
    const passengerAction = passengerActions.activeAction;
    prologue.documents.forEach(mesh => mesh.setEnabled(!snapshot.documentsTaken && !passengerActions.holdingDocuments));
    prologue.pickup.bagAnchor.setEnabled(!snapshot.packed && passengerAction !== 'bag');
    const stepsBefore = passengerActions.morning.steps;
    const runningWater = passengerAction === 'wash' && passengerActions.morning.water;
    const beforeAction = passengerActions.actionTime;
    passengerActions.update(step);
    const elapsed = passengerActions.actionTime;
    const sip = passengerAction === 'drink' ? elapsed : null;
    if (sip !== null && beforeAction < swallowAt && sip >= swallowAt) callbacks.swallowed?.();
    if (passengerAction === 'brew-tea' && !brewingWalk) {
      restoreClosedDoor = !ownCabin.open;
      brewingWalk = teaWalk(camera, ownLuggage, openTeaLuggage, () => callbacks.stepped?.('carpet'), () => callbacks.pouringTea?.());
    }
    if (brewingWalk && elapsed >= teaPackingSeconds + 2.3) ownCabin.open = true;
    const brew = brewingWalk?.(elapsed) ?? null;
    updateTea(step, snapshot.cabinTeaPhase, sip, brew, snapshot.cabinTeaSteepProgress);
    if (brewingWalk && !passengerActions.activeAction) {
      ownCabin.open = !restoreClosedDoor;
      brewingWalk = null;
    }
    if (passengerAction === 'wash' && passengerActions.morning.steps > stepsBefore) callbacks.stepped?.('tile');
    if (!runningWater && passengerAction === 'wash' && passengerActions.morning.water) callbacks.waterStarted?.();
    if (passengerAction === 'wash') callbacks.washingEyes?.(passengerActions.activeAction ? passengerActions.morning.eyesClosed : null, passengerActions.activeAction ? passengerActions.morning.squint : 0);
    if (location === 'home' && !snapshot.phoneTaken) prologue.updatePhoneClock(snapshot.minute);
    homePhone.forEach(mesh => mesh.setEnabled(!snapshot.phoneTaken && passengerAction !== 'phone'));
    // Keep the same streets outside the carriage when crossing the threshold.
    const alongside = location === 'station' || (location === 'train' && showStation);
    const finalCity = beachRide || (alongside && visibleStation.name === STOPS.at(-1)!.name);
    const showCity = finalCity || location === 'taxi' || taxiAtStation || (alongside && visibleStation.name === STOPS[0].name);
    const cityFade = showCity && location === 'train' ? visibility : 1;
    if (cityFade !== cityVisibility) {
      cityVisibility = cityFade;
      for (const {mesh, opacity} of cityMeshes) mesh.visibility = opacity * cityFade;
    }
    prologue.taxi.setEnabled(showCity);
    prologue.taxiVehicle.setEnabled(location === 'taxi' || taxiAtStation);
    // Align the first city street with the outbound lane when leaving the final station.
    prologue.taxi.rotation.y = finalCity ? Math.PI : 0;
    if (finalCity) prologue.taxi.position.set(stationOrigin.x + cityJoin.x, 0, stationOrigin.z + cityJoin.z);
    else prologue.taxi.position.setAll(0);
    if (location === 'train') prologue.taxi.position.z += station.position.z;
    prologue.setCoastStreet(finalCity);
    if (location === 'taxi' || taxiAtStation) prologue.updateTaxi(step, snapshot);
    // Past the city pavement the same isolated shore and distant lights remain visible after exit.
    prologue.taxiCity.setEnabled(showCity && !boardingInYard && !(beachRide && prologue.taxiVehicle.position.z > 522));
    if (taxiAtStation) {
      stationDepartureSeconds += step;
      const pose = leavingBay(stationDepartureSeconds - 1.1);
      prologue.taxiVehicle.position.set(stationOrigin.x + (pose.z < -140 ? 4.5 : pose.x), 0, stationOrigin.z + pose.z);
      prologue.taxiVehicle.rotation.y = pose.z < -140 ? -Math.PI : pose.yaw;
      for (const wheel of departingWheels) wheel.rotation.x = pose.distance / 0.32;
    }
    prologue.updateHomeLights(snapshot.bedsideLampOn, step);
    homeMorning.update(snapshot, step, passengerActions.activeAction === 'wash' && passengerActions.morning.water,
      passengerAction === 'dress' ? passengerActions.morning.dressing : 0,
      passengerAction === 'wash' ? passengerActions.morning.drying : 0);
    departure.update(snapshot, step);
    if (boardingInYard) {
      departure.car.setEnabled(false);
      prologue.taxi.position.copyFrom(departure.taxiPose.position);
      prologue.taxi.rotation.y = departure.taxiPose.rotation.y;
    }
    for (const beam of yardBeams) beam.intensity = boardingInYard || departure.car.isEnabled() ? lowBeamIntensity : 0;
    const insideApartment = location === 'home' && homeArea === 'apartment';
    if (insideApartment !== apartmentRendering) {
      apartmentRendering = insideApartment;
      apartmentShadowLights.forEach(light => light.setEnabled(insideApartment));
    }
    updateCabinDoors(step);
    vestibules.update(step, location === 'train' ? camera.position : null, snapshot.moving ? trainRouteSpeed(snapshot.minute) : 0, routeDistance);
    if (snapshot.securityStage !== beltStage) {
      beltStage = snapshot.securityStage;
      inspectionBag.setEnabled(beltStage === 'scanning' || beltStage === 'ready');
    }
    if (passengerAction === 'place-bag') inspectionBag.setEnabled(true);
    if (passengerAction === 'collect-bag' && !passengerActions.activeAction) inspectionBag.setEnabled(false);
    const travel = snapshot.securityProgress * (beltEnd - beltStart);
    inspectionBag.position.z = beltStart + travel;
    securityBeltMarks.position.z = travel % 0.22;
    for (const { root, strip } of scannerCurtains) {
      root.rotation.x = stripAngle(inspectionBag.position.z - root.position.z, strip);
    }
    if (passengerAction !== 'stow-luggage' && passengerAction !== 'collect-luggage') ownLuggage.setEnabled(snapshot.luggageStowed);
    returnTaxi.setEnabled(location === 'station' && snapshot.phase === 'arrived' && snapshot.leftFinalStation && snapshot.returnTaxiArrivalProgress > 0);
    beachTaxi.setEnabled(location === 'beach' && !snapshot.journeyComplete && !beachTaxiDeparted);
    const pickupZ = -220 + stationPickupLength * pickupProgress(snapshot.returnTaxiArrivalProgress);
    const lane = cityApproachLane(pickupZ);
    const pickup = pickupZ < -140 ? { x: lane.x + 3, z: pickupZ, yaw: lane.yaw + Math.PI } : bayApproach(pickupZ);
    returnTaxi.position.set(pickup.x, 0, pickup.z);
    returnTaxi.rotation.y = pickup.yaw;
    // A pedestrian standing in the moving car’s path steps aside instead of getting trapped.
    if (location === 'station' && camera.position.z < -30 && blockedByTaxi(camera.position.x, camera.position.z)) {
      const { x, z } = camera.position;
      for (let n = 1; n <= 130; n++) {
        const right = x + n * 0.05, left = x - n * 0.05;
        if (canStand(right, z)) { camera.position.x = right; break; }
        if (canStand(left, z)) { camera.position.x = left; break; }
      }
    }
    for (const wheel of pickupWheels) wheel.rotation.x = (pickup.z + 220) / 0.32;
    if (returnTaxiDoor) returnTaxiDoor.rotation.y += Math.max(-step * 2, Math.min(step * 2, (snapshot.returnTaxiDoorOpen ? -0.9 : 0) - returnTaxiDoor.rotation.y));
    foldedBlanket.setEnabled(!snapshot.blanketOpen);
    spreadBlanket.setEnabled(snapshot.blanketOpen);
    const curtainTarget = snapshot.curtainClosed ? 1 : 0.015;
    curtainAmount += Math.max(-step * 0.68, Math.min(step * 0.68, curtainTarget - curtainAmount));
    curtainCloth.scaling.y = curtainAmount;
    curtainRail.position.y = -1.42 * curtainAmount;
    const apartmentTarget = snapshot.apartmentDoorOpen ? -1.45 : 0;
    apartmentDoor.rotation.y += Math.max(-step * 2, Math.min(step * 2, apartmentTarget - apartmentDoor.rotation.y));
    if (snapshot.phase === 'travel') {
      // A departure can also catch someone stepping out or skipping time at the threshold.
      if (location === 'train' && view === 'walk' && camera.position.x > 1.43 && Math.abs(camera.position.z + 10.7) < 0.6) {
        camera.position.x = 1.28;
      }
      trainDoorOpen = false;
    }
    const entryTarget = trainDoorOpen ? Math.PI / 2 : 0;
    trainEntryDoor.rotation.y += Math.max(-step * 2, Math.min(step * 2, entryTarget - trainEntryDoor.rotation.y));
    if (visibleStation.name !== lastStation) {
      lastStation = visibleStation.name;
      const terminus = lastStation === STOPS.at(-1)!.name;
      cityApproach.root.setEnabled(lastStation === STOPS[0].name || terminus);
      cityApproach.bend.setEnabled(terminus);
      stationTowns.show(lastStation);
      stationDetails.update(visibleStation.name);
      const context = stationSign.texture.getContext() as unknown as CanvasRenderingContext2D;
      context.fillStyle = '#193d43'; context.fillRect(0, 0, 1024, stationSign.texture.getSize().height);
      context.fillStyle = '#f4ebcc'; context.font = '500 74px Arial'; context.textAlign = 'center'; context.textBaseline = 'middle';
      context.fillText(visibleStation.name.toUpperCase(), 512, stationSign.texture.getSize().height / 2, 990); stationSign.texture.update();
    }
    if (showStation) {
      updateClocks(snapshot.minute);
      departureBoard.update({ ...snapshot, stationName: visibleStation.name });
    }
    // The same station is visible through the windows and from the platform.
    // Crossing a door must not change the exposure or the outdoor light.
    scene.environmentIntensity = location === 'home' || boardingInYard ? 0.07 : 0.10;
    updateBench(step);
    if (bunkMotion && (location !== 'train' || bunkMotion.update(camera, step))) bunkMotion = null;
    if (active && !bunkMotion && !benchMotion && !prologue.isTaxiBoarding && !passengerActions.busy) {
      const leavingTaxi = location === 'taxi' && snapshot.taxiStatus === 'stopped' && snapshot.taxiDoorOpen;
      const canLeaveBed = location !== 'home' || snapshot.outOfBed;
      if (view === 'walk' && location !== 'beach' && canLeaveBed && (location !== 'taxi' || leavingTaxi)) {
        const speed = step * (leavingTaxi ? 1.2 : running() ? 3.3 : 1.9);
        let forward = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0);
        let sideways = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
        if (forward && sideways) { forward *= 0.707; sideways *= 0.707; }
        const x = (Math.sin(camera.rotation.y) * forward + Math.cos(camera.rotation.y) * sideways) * speed;
        const z = (Math.cos(camera.rotation.y) * forward - Math.sin(camera.rotation.y) * sideways) * speed;
        const previousX = camera.position.x;
        const previousZ = camera.position.z;
        const previousLocation = location;
        const guidedZ = location === 'train' ? cabinStepZ(previousX, previousZ, x) : previousZ;
        if (guidedZ !== previousZ) tryMove(previousX, guidedZ);
        tryMove(previousX + x, camera.position.z);
        tryMove(camera.position.x, camera.position.z + z);
        const distance = previousLocation === location && !leavingTaxi ? Math.hypot(camera.position.x - previousX, camera.position.z - previousZ) : 0;
        updateFootsteps(distance);
        if (location !== 'taxi') camera.position.y = footHeight + 1.64 + walkingCameraOffset;
      }
      if (keys.has('ArrowLeft')) camera.rotation.y -= step * 1.4;
      if (keys.has('ArrowRight')) camera.rotation.y += step * 1.4;
      if (keys.has('ArrowUp')) camera.rotation.x = Math.max(-1.2, camera.rotation.x - step * 1.4);
      if (keys.has('ArrowDown')) camera.rotation.x = Math.min(1.2, camera.rotation.x + step * 1.4);
      reportPlace();
      if (location !== 'beach') pickInteraction();
    }
    const speedRatio = location === 'train' && snapshot.moving ? trainRouteSpeed(snapshot.minute) / trainRouteCruiseSpeed : 0;
    const distanceToJoint = Math.min(...jointCenters.map(center => Math.abs(center - camera.position.z)));
    trainSway.update(step, speedRatio, distanceToJoint);
    const insideTunnel = railwayPassage.update(routeDistance, -camera.position.z);
    futureLandmark.update(routeDistance);
    const shoreBlend = beachRide ? Math.min(1, Math.max(0, (prologue.taxiVehicle.position.z - 470) / 52)) : 0;
    daylight.intensity = location === 'beach' ? 0.06 : insideTunnel && location === 'train' ? 0.025 : 0.20 - 0.14 * shoreBlend;
    sun.intensity = location === 'beach' ? 0.03 : insideTunnel && location === 'train' ? 0.018 : 3.2 - 3.17 * shoreBlend;
    const centerSegment = Math.floor(routeDistance / 65);
    for (let segmentId = centerSegment - 4; segmentId <= centerSegment + 4; segmentId++) {
      const index = ((segmentId % sceneryChunks.length) + sceneryChunks.length) % sceneryChunks.length;
      sceneryChunks[index].position.z = segmentId * 65 - routeDistance;
      if (chunkSegments[index] !== segmentId) {
        chunkSegments[index] = segmentId;
        fillScenerySegment(index, segmentId);
      }
    }
    sleepers.position.z = -(routeDistance % sleeperPitch);
    wireHangers.position.z = -(routeDistance % 12);
    for (const texture of [groundColor, groundNormal, groundRoughness]) texture.uOffset = (routeDistance / 10) % 1;
    for (const texture of [ballast.albedoTexture, ballast.bumpTexture] as Texture[]) texture.uOffset = (routeDistance / 2) % 1;
    // Select the same carriage lights on either side of the door, including
    // when the camera is parented to the taxi and the train is seen from afar.
    camera.getViewMatrix(true);
    const railView = camera.globalPosition.subtract(worldRoot.position);
    const carriageView = Vector3.TransformCoordinates(camera.globalPosition, train.computeWorldMatrix(true).clone().invert());
    const trainVisible = train.isEnabled();
    let nearestLampZ = Infinity;
    for (const lamp of trackLampChunks) {
      if (!lamp.isEnabled()) continue;
      const lampZ = -(lamp.position.z + (lamp.parent as TransformNode).position.z);
      if (Math.abs(lampZ - railView.z) < Math.abs(nearestLampZ - railView.z)) nearestLampZ = lampZ;
    }
    passingWindowLight.position.z = Number.isFinite(nearestLampZ) ? nearestLampZ : 0;
    passingWindowLight.intensity = 24 * (1 - curtainAmount);
    passingWindowLight.setEnabled(trainVisible && !insideTunnel && Number.isFinite(nearestLampZ));
    sun.position.copyFrom(camera.globalPosition).subtractInPlace(sun.direction.scale(24));
    let nearestFixture = fixturePositions[0];
    let nextFixture = fixturePositions[1];
    let nearestDistance = Infinity;
    let nextDistance = Infinity;
    for (const fixture of fixturePositions) {
      const distance = Vector3.DistanceSquared(fixture, carriageView);
      if (distance < nearestDistance) { nextFixture = nearestFixture; nextDistance = nearestDistance; nearestFixture = fixture; nearestDistance = distance; }
      else if (distance < nextDistance) { nextFixture = fixture; nextDistance = distance; }
    }
    fixtureLights[0].position.copyFrom(nearestFixture);
    fixtureLights[1].position.copyFrom(nextFixture);
    if (trainVisible && shadowedFixture !== nearestFixture) {
      shadowedFixture = nearestFixture;
      const fixtureZ = nearestFixture.z + train.position.z + worldRoot.position.z;
      fixtureShadow.getShadowMap()!.renderList = trainCasters.filter(mesh => {
        mesh.computeWorldMatrix(true);
        const bounds = mesh.getBoundingInfo().boundingBox;
        return bounds.maximumWorld.z >= fixtureZ - 5 && bounds.minimumWorld.z <= fixtureZ + 5;
      });
    }
    // The renderer reuses two spotlights. Bind brightness to their current
    // fixtures so walking past a dark compartment cannot turn it back on.
    let corridorSpill = 1;
    for (const [position, lamp] of ceilingLamps) {
      const off = snapshot.cabinLights[lamp.id] === false;
      if (off) lamp.shade.emissiveColor.set(0.009, 0.009, 0.008);
      else lamp.shade.emissiveColor.copyFrom(b.lamp.emissiveColor);
      if (!off || Math.abs(carriageView.z - position.z) > (lamp.cabin.own ? 1.25 : 1.68)) continue;
      const inside = Math.max(0, Math.min(1, (0.85 - carriageView.x) / 0.55));
      corridorSpill = 1 - inside * (lamp.cabin.open ? 0.88 : 0.99);
    }
    fixtureLights.forEach((light, index) => {
      const lamp = ceilingLamps.get(index === 0 ? nearestFixture : nextFixture);
      light.intensity = lamp && snapshot.cabinLights[lamp.id] === false ? 0 : 18 * corridorSpill;
      light.setEnabled(trainVisible);
    });
    let closestTable = restaurantRows[0];
    for (const z of restaurantRows) if (Math.abs(z - carriageView.z) < Math.abs(closestTable - carriageView.z)) closestTable = z;
    for (const light of restaurantLights) {
      light.position.z = closestTable;
      light.setEnabled(trainVisible && carriageView.z > 36);
    }
    readingLights.forEach((light, index) => {
      const lit = index === 0 ? snapshot.oppositeLightOn : snapshot.readingLightOn;
      light.setEnabled(train.isEnabled() && lit);
      if (!lit) readingShades[index].emissiveColor.set(0.025, 0.018, 0.01);
    });
    if (sceneChanged) {
      for (const [material, allowHotSwapping] of shaderSettings) material.allowShaderHotSwapping = allowHotSwapping;
      shaderSettings.clear();
      readyMeshes = scene.meshes.filter(mesh => mesh.isEnabled() && mesh.isVisible && mesh.visibility > 0 && mesh.getTotalVertices() > 0);
      for (const mesh of readyMeshes) {
        for (const subMesh of mesh.subMeshes ?? []) {
          const material = subMesh.getMaterial();
          if (!material || shaderSettings.has(material)) continue;
          shaderSettings.set(material, material.allowShaderHotSwapping);
          material.allowShaderHotSwapping = false;
        }
      }
    }
  }

  function setActive(value: boolean) {
    active = value && !preparingScene;
    stopLooking();
    if (!value) { keys.clear(); setFocus(null); }
  }
  function showPlatformConductor(standing: boolean) {
    platformConductor.root.setEnabled(standing);
    conductor.root.setEnabled(!standing);
  }

  function enterTrain() {
    showPlatformConductor(false);
    location = 'train'; view = 'walk'; footHeight = 0;
    camera.fov = 1.08;
    camera.parent = train;
    camera.position.set(1.1, 1.64, -9.9);
    camera.rotation.set(0, 0, 0);
    currentPlace = ''; reportPlace();
  }
  function enterStation() {
    location = 'station'; view = 'walk'; footHeight = 0;
    camera.fov = 1.08;
    camera.parent = worldRoot;
    const beforeSecurity = latestSnapshot?.stationName === 'Лесногорск' && latestSnapshot.securityStage !== 'collected';
    const rail = trackX[stationTrack(latestSnapshot?.stationName ?? '')];
    camera.position.set(rail ? rail + 4.2 : 7.5, 1.64, beforeSecurity ? -30.8 : -10.8);
    camera.setTarget(new Vector3(beforeSecurity ? 7.5 : rail + 1.6, 1.6, beforeSecurity ? -25 : -10.5));
    currentPlace = ''; reportPlace();
  }
  function openTrainDoor() { trainDoorOpen = true; }
  function updateCabinDoors(seconds: number) {
    for (const cabin of cabins) {
      const target = cabin.center + (cabin.open ? cabin.width + 0.05 : 0);
      cabin.door.position.z += Math.max(-seconds * 1.6, Math.min(seconds * 1.6, target - cabin.door.position.z));
      cabin.obstacle.near = cabin.door.position.z - cabin.width / 2;
      cabin.obstacle.far = cabin.door.position.z + cabin.width / 2;
    }
  }
  function toggleCabinDoor(id: string) {
    const cabin = cabins.find(candidate => candidate.id === id);
    if (!cabin) return;
    if (cabin.open && Math.abs(camera.position.x - 0.71) < 0.25 && Math.abs(camera.position.z - cabin.center) < cabin.width / 2 + 0.17) {
      callbacks.seatRefused('Отойдите от дверного проёма, чтобы закрыть дверь.');
      return;
    }
    cabin.open = !cabin.open;
  }
  function inspectBoard() {
    if (location !== 'station' || view === 'board') return;
    if (view === 'walk') { walkingPosition.copyFrom(camera.position); walkingRotation.copyFrom(camera.rotation); }
    view = 'board';
    camera.setTarget(new Vector3(10, 2.25, -15));
    camera.fov = 0.68;
    setFocus(null);
  }
  function goTo(place: string) {
    benchMotion = null;
    bunkMotion = null;
    view = 'walk'; footHeight = 0; lastInteraction = null;
    camera.fov = 1.08;
    if (place === 'beach') {
      const exiting = location === 'taxi';
      location = 'beach'; camera.parent = worldRoot;
      const atSeat = !!(latestSnapshot?.seated || latestSnapshot?.journeyComplete);
      beachTaxiDeparted = atSeat;
      beachTaxi.position.set(shoreBay.x, 0, shoreBay.z);
      beachTaxi.rotation.y = Math.PI;
      if (beachTaxiDoor) {
        const door = exiting && scene.getTransformNodeByName('Правая задняя дверь такси');
        beachTaxiDoor.rotation.y = door ? door.rotation.y : -0.9;
      }
      if (atSeat) {
        camera.position.set(shoreSeat.x, 0.88, shoreSeat.z);
        camera.setTarget(new Vector3(-2, -1.6, 72));
      } else {
        camera.position.set(shoreExit.x, shoreExit.y, shoreExit.z);
        camera.rotation.set(0, 0, 0);
      }
      view = atSeat ? 'sit' : 'walk';
      currentPlace = 'Ночной пляж';
      return;
    }
    if (place === 'home') {
      location = 'home'; homeArea = latestSnapshot?.homeArea ?? 'apartment'; camera.parent = null;
      if (latestSnapshot) {
        apartmentDoor.rotation.y = latestSnapshot.apartmentDoorOpen ? -1.45 : 0;
        scene.getTransformNodeByName('Петля двери ванной')!.rotation.y = latestSnapshot.bathroomDoorOpen ? 1.48 : 0;
        scene.getTransformNodeByName('Петля двери гардеробной')!.rotation.y = latestSnapshot.wardrobeDoorOpen ? 1.48 : 0;
        scene.getTransformNodeByName('Петля двери подъезда')!.rotation.y = latestSnapshot.buildingDoorOpen ? -1.45 : 0;
        homeMorning.update(latestSnapshot, 0);
        departure.update(latestSnapshot, 0);
      }
      if (homeArea === 'courtyard') {
        footHeight = -6.1; camera.position.set(-6.0, -4.46, 4.2); camera.setTarget(new Vector3(-20.6, -5.0, 2));
      } else if (homeArea === 'stairwell') {
        camera.position.set(1.45, 1.64, 4.2); camera.setTarget(new Vector3(1.45, 0, 8));
      } else if (!latestSnapshot?.outOfBed) {
        camera.position.set(-1.86, 1.02, -1.25);
        camera.setTarget(new Vector3(-2.90, 1.22, 0.75));
      } else {
        camera.position.set(-0.8, 1.64, -0.65); camera.setTarget(new Vector3(2.8, 1.3, -1.85));
      }
      reportPlace(); return;
    }
    if (place === 'taxi') {
      location = 'taxi'; camera.parent = prologue.taxiVehicle;
      // Loading a save calls goTo again after update has started boarding.
      // Preserve the animated doorway pose until the passenger actually sits.
      if (!prologue.isTaxiBoarding) {
        camera.position.set(taxiPassengerSeat.x, taxiPassengerSeat.y, taxiPassengerSeat.z);
        camera.rotation.set(0.03, 0, 0);
      }
      reportPlace(); return;
    }
    if (place === 'station') { enterStation(); return; }
    if (place === 'train') { enterTrain(); return; }
    const destinations: Record<string, [number, number, number]> = {
      berth: [0.20, 0.7, -Math.PI / 2], restaurant: [0, 54, 0], conductor: [1.12, -10.89, -Math.PI / 2], passengers: [1.12, -6.5, -Math.PI / 2], platform: [6.6, 7, 0], 'return-taxi': [14.3, taxiBay.z - 1, -Math.PI / 2]
    };
    const destination = destinations[place];
    if (!destination) return;
    location = place === 'platform' || place === 'return-taxi' ? 'station' : 'train';
    camera.parent = location === 'train' ? train : worldRoot;
    const rail = place === 'platform' ? trackX[stationTrack(latestSnapshot?.stationName ?? '')] : 0;
    camera.position.set(rail ? rail + 4.2 : destination[0], 1.64, destination[1]);
    camera.rotation.set(0, destination[2], 0);
    if (place === 'berth') camera.setTarget(new Vector3(-1.25, 1.08, 1.40));
    reportPlace();
  }
  function walkToSea(): Promise<void> {
    if (location !== 'beach') return Promise.resolve();
    // Cut straight to the standing beach shot, as in the reference ending.
    camera.position.y = 1.65;
    const start = camera.position.clone();
    const look = camera.rotation.clone();
    const doorAngle = beachTaxiDoor?.rotation.y ?? -0.9;
    const ease = (value: number) => {
      const t = Math.max(0, Math.min(1, value));
      return t * t * (3 - 2 * t);
    };
    return new Promise(resolve => {
      let elapsed = 0;
      let previousStep = -1;
      const observer = scene.onBeforeRenderObservable.add(() => {
        elapsed += Math.min(scene.getEngine().getDeltaTime() / 1000, 0.05);
        const car = shoreDeparture(elapsed);
        beachTaxi.position.set(car.x, 0, car.z);
        beachTaxi.rotation.y = car.yaw;
        if (beachTaxiDoor) beachTaxiDoor.rotation.y = doorAngle * (1 - ease(elapsed / 1.2));
        for (const wheel of beachWheels) wheel.rotation.x = car.distance / 0.32;
        if (car.done) {
          beachTaxiDeparted = true;
          beachTaxi.setEnabled(false);
        }

        const pose = shoreWalk(start, look, elapsed);
        camera.position.set(pose.x, pose.y, pose.z);
        camera.rotation.set(pose.pitch, pose.yaw, 0);
        if (pose.step >= 0 && pose.step !== previousStep) {
          callbacks.stepped?.('sand');
          previousStep = pose.step;
        }
        if (!pose.done) return;
        beachTaxiDeparted = true;
        view = 'sit';
        scene.onBeforeRenderObservable.remove(observer);
        resolve();
      });
    });
  }
  let bunkMotion: ReturnType<typeof berthMotion> | null = null;
  let benchMotion: { from: Vector3; to: Vector3; start: Vector3; end: Vector3; elapsed: number; sitting: boolean } | null = null;
  function updateBench(dt: number) {
    const motion = benchMotion;
    if (!motion) return;
    if (location !== 'station') { benchMotion = null; return; }
    const t = Math.min(1, (motion.elapsed += dt) / 0.88);
    const u = t*t*(3-2*t);
    Vector3.LerpToRef(motion.from, motion.to, u, camera.position);
    const bend = Math.sin(Math.PI*t);
    camera.position.y += (motion.sitting ? 0.055 : -0.055)*bend;
    Vector3.LerpToRef(motion.start,motion.end,u,camera.rotation);
    camera.rotation.x += 0.13*bend;
    if (t === 1) benchMotion = null;
  }

  function setView(next: 'walk' | 'sit' | 'lie' | 'upper') {
    if (benchMotion || bunkMotion) return false;
    if (next === view && (location !== 'train' || next === 'walk')) return true;
    const initial = cameraPose(camera);
    const animateBench = location === 'station' && (next === 'sit' || view === 'sit');
    const from = camera.position.clone(), start = camera.rotation.clone();
    if (location === 'home' && next === 'lie' && latestSnapshot?.atBeach) {
      camera.position.set(-1.86, 1.02, -1.25);
      camera.setTarget(new Vector3(-0.6, 1.3, 1));
      view = 'lie';
      return true;
    }
    if (location === 'home' || location === 'taxi' || location === 'beach') return false;
    if (next === 'walk') {
      camera.position.copyFrom(walkingPosition);
      camera.rotation.copyFrom(walkingRotation);
      if (animateBench) {
        const seat = stationSeats.reduce((a, b) =>
          Vector3.DistanceSquared(a.position, from) <= Vector3.DistanceSquared(b.position, from) ? a : b);
        const forward = seat.target.subtract(seat.position);
        forward.y = 0;
        forward.normalize();
        camera.rotation.set(0, Math.atan2(forward.x, forward.z), 0);
        for (const distance of [0.86, 1.05, 0.7, 1.25]) {
          const point = seat.position.add(forward.scale(distance));
          if (!canStand(point.x, point.z)) continue;
          camera.position.set(point.x, footHeight + 1.64, point.z);
          break;
        }
      }
      camera.fov = 1.08;
      lastInteraction = null;
    } else {
      if (view === 'walk') { walkingPosition.copyFrom(camera.position); walkingRotation.copyFrom(camera.rotation); }
      const hit = lastInteraction?.position;
      const interactionPosition = hit && Vector3.TransformCoordinates(hit, camera.parent!.getWorldMatrix().clone().invert());
      const target = interactionPosition && Vector3.Distance(camera.position, interactionPosition) <= 3.2 ? interactionPosition : camera.position;
      if (location === 'station') {
        let seat = stationSeats[0];
        for (const candidate of stationSeats) if (Vector3.DistanceSquared(candidate.position, target) < Vector3.DistanceSquared(seat.position, target)) seat = candidate;
        camera.position.copyFrom(seat.position);
        camera.setTarget(seat.target);
      } else if (camera.position.z > 36 && next === 'sit') {
        let seat = restaurantSeats[0];
        let nearestDistance = Infinity;
        for (const candidate of restaurantSeats) {
          const distance = Vector3.DistanceSquared(candidate.position, target) + Vector3.DistanceSquared(candidate.position, camera.position) * 0.05;
          if (distance < nearestDistance) { seat = candidate; nearestDistance = distance; }
        }
        camera.position.copyFrom(seat.position); camera.setTarget(seat.target);
      } else if (next === 'lie' || next === 'upper') {
        const ownSeat = compartmentSeats.find(seat => seat.own)!;
        if (Vector3.Distance(camera.position, ownSeat.position) > 4.2) { callbacks.seatRefused('Подойдите к своей нижней полке у окна.'); return false; }
        camera.position.copyFrom(pillowView[next]);
        camera.setTarget(new Vector3(-1.85, next === 'upper' ? 1.73 : 1.27, 0.48));
        camera.fov = next === 'upper' ? 1.20 : 1.08;
      } else {
        let seat = compartmentSeats[0];
        let nearestDistance = Infinity;
        for (const candidate of compartmentSeats) {
          const distance = Vector3.DistanceSquared(candidate.position, target) + Vector3.DistanceSquared(candidate.position, camera.position) * 0.05;
          if (distance < nearestDistance) { seat = candidate; nearestDistance = distance; }
        }
        if (seat.cabin.own && ['table', 'window'].includes(lastInteraction?.id || '')) seat = compartmentSeats.find(candidate => candidate.own)!;
        if (!seat.cabin.open && camera.position.x > 0.65) {
          callbacks.seatRefused('Сначала откройте дверь купе.');
          return false;
        }
        camera.position.copyFrom(seat.position); camera.setTarget(seat.target);
      }
    }
    const animateRestaurant = location === 'train' &&
      (next === 'sit' && view === 'walk' && camera.position.z > 36 ||
       next === 'walk' && view === 'sit' && from.z > 36);
    if (animateRestaurant && !camera.position.equalsWithEpsilon(from)) {
      bunkMotion = restaurantSeatMotion(initial, cameraPose(camera), next === 'sit');
      keys.clear();
      stopLooking();
      setFocus(null);
      bunkMotion.update(camera, 0);
    } else if (location === 'train' && from.z < 36 && camera.position.z < 36 && view !== 'board') {
      if (next !== 'upper') camera.fov = 1.08;
      if (!camera.position.equalsWithEpsilon(from)) {
        // The seated endpoint identifies the cabin even when the walk starts in the corridor.
        const berthZ = next === 'walk' ? from.z : camera.position.z;
        const cabin = cabins.reduce((a, b) => Math.abs(a.center - berthZ) < Math.abs(b.center - berthZ) ? a : b);
        bunkMotion = berthMotion(initial, cameraPose(camera), view, next, cabin.center);
        keys.clear();
        stopLooking();
        setFocus(null);
        bunkMotion.update(camera, 0);
      } else camera.rotation.copyFrom(start);
    }
    if (animateBench) {
      const end = camera.rotation.clone(), yaw = end.y - start.y;
      end.y = start.y + Math.atan2(Math.sin(yaw), Math.cos(yaw));
      benchMotion = { from, start, end, to: camera.position.clone(), elapsed: 0, sitting: next === 'sit' };
      updateBench(0);
    }
    view = next; reportPlace();
    return true;
  }

  function capturePose(): WorldPose | null {
    if (!latestSnapshot || view === 'board' || benchMotion || preparingScene || boardingInYard || prologue.isTaxiBoarding || passengerActions.busy) return null;
    const position = bunkMotion?.to.position ?? camera.position;
    const rotation = bunkMotion?.to.rotation ?? camera.rotation;
    const standPosition = view === 'walk' ? position : walkingPosition;
    const standRotation = view === 'walk' ? rotation : walkingRotation;
    return {
      location,
      position: [position.x, position.y, position.z],
      rotation: [rotation.x, rotation.y, rotation.z],
      view,
      walkingPosition: [standPosition.x, standPosition.y, standPosition.z],
      walkingRotation: [standRotation.x, standRotation.y, standRotation.z],
      footHeight,
      outOfBed: latestSnapshot.outOfBed,
      trainDoorOpen,
      openVestibuleDoors: [...vestibules.doors].filter(([, door]) => door.open).map(([id]) => id),
      openCabinDoors: cabins.filter(cabin => cabin.open).map(cabin => cabin.id)
    };
  }

  function restorePose(pose: WorldPose): boolean {
    if (!pose || !latestSnapshot || pose.location !== location || pose.location !== latestSnapshot.location) return false;
    if (!['walk', 'sit', 'lie', 'upper'].includes(pose.view) || !Number.isFinite(pose.footHeight)) return false;
    const vectors = [pose.position, pose.rotation, pose.walkingPosition, pose.walkingRotation];
    if (!vectors.every(vector => Array.isArray(vector) && vector.length === 3 && vector.every(Number.isFinite))) return false;
    if (!Array.isArray(pose.openCabinDoors) || !pose.openCabinDoors.every(id => typeof id === 'string')) return false;
    // Restart only an interrupted walk. Once seated, resume at the shore.
    if (location === 'beach' && !latestSnapshot.seated && !latestSnapshot.journeyComplete) return false;
    if (location !== 'beach' && (pose.view !== 'walk') !== latestSnapshot.seated) return false;
    if (location === 'home' && pose.outOfBed !== latestSnapshot.outOfBed) return false;
    keys.clear();
    stopLooking();
    camera.parent = location === 'home' ? null : location === 'taxi' ? prologue.taxiVehicle : location === 'train' ? train : worldRoot;
    camera.position.set(...pose.position);
    camera.rotation.set(...pose.rotation);
    bunkMotion = null;
    camera.fov = pose.view === 'upper' ? 1.20 : 1.08;
    walkingPosition.set(...pose.walkingPosition);
    walkingRotation.set(...pose.walkingRotation);
    footHeight = pose.footHeight;
    view = pose.view;
    if (location === 'beach') {
      // Older saves may place the player anywhere along the shore.
      const atSeat = camera.position.x === shoreSeat.x && camera.position.z === shoreSeat.z;
      camera.position.set(shoreSeat.x, 0.88, shoreSeat.z);
      if (!atSeat) camera.setTarget(new Vector3(-2, -1.6, 72));
      footHeight = 0;
      view = 'sit';
    }
    if (location === 'station' && view === 'walk' && latestSnapshot.stationName === STOPS[0].name) {
      camera.position.x = restoredPlatformX(camera.position.x, camera.position.z, pose.trainDoorOpen);
    }
    if (location === 'station' && view === 'walk') {
      const rail = trackX[stationTrack(latestSnapshot.stationName)];
      const { x, z } = camera.position;
      if (rail && Math.abs(z + 10.7) < 0.4 && ((x >= 1 && x < 2.7) ||
          (!pose.trainDoorOpen && x >= rail + 1 && x < rail + 2.45))) {
        camera.position.x = rail + 3.2;
      }
      // A former siding is now occupied. Preserve people in the passage below it.
      if (rail === trackX[2] && footHeight >= -1 && Math.abs(x - rail) < 4 &&
          (footHeight < 0 || (z >= 59.8 && z <= 65.2))) {
        camera.position.set(rail + 3.2, 1.64, 58);
        footHeight = 0;
      }
    }
    // Older saves can be on the pavement that used to cover the main stairwell.
    if (location === 'station' && view === 'walk' && footHeight === 0 &&
        Math.abs(camera.position.x - 5.6) < 1.84 && camera.position.z >= 12.78 && camera.position.z <= 24.22) {
      camera.position.set(5.6, 1.64, 12);
      walkingPosition.copyFrom(camera.position);
    }
    trainDoorOpen = pose.trainDoorOpen && latestSnapshot.phase !== 'travel';
    trainEntryDoor.rotation.y = trainDoorOpen ? Math.PI / 2 : 0;
    for (const cabin of cabins) {
      cabin.open = pose.openCabinDoors.includes(cabin.id);
      cabin.door.position.z = cabin.center + (cabin.open ? cabin.width + 0.05 : 0);
    }
    updateCabinDoors(0);
    if (location === 'train') {
      if (view === 'lie' || view === 'upper') camera.position.copyFrom(pillowView[view]);
      vestibules.restore(Array.isArray(pose.openVestibuleDoors) ? pose.openVestibuleDoors : [], camera.position);
      // A save from the former side entrance may be inside a new partition
      // or a shifted dining seat. Find the nearest free point on the aisle.
      function restoreAisle(point: Vector3) {
        if (canStand(point.x, point.z)) return;
        // Saves made before the table was solid can put the player inside it.
        if (point.x < 0.60 && point.z > -0.55 && point.z < 1.95 && canStand(-0.45, 0.7)) {
          point.set(-0.45, 1.64, 0.7);
          return;
        }
        for (let step = 0; step <= 20; step++) {
          for (const z of [point.z - step * 0.1, point.z + step * 0.1]) {
            const x = z > 38 ? 0 : 1.12;
            if (canStand(x, z)) { point.set(x, 1.64, z); return; }
          }
        }
      }
      if (view === 'walk') restoreAisle(camera.position);
      restoreAisle(walkingPosition);
    }
    if (location === 'home') {
      // Older saves may place the player inside the new landing railing.
      if (footHeight === 0 && camera.position.x < 0.70 && camera.position.z > 4.72 && camera.position.z <= 4.95) {
        camera.position.z = 4.63;
        walkingPosition.copyFrom(camera.position);
      }
      apartmentDoor.rotation.y = latestSnapshot.apartmentDoorOpen ? -1.45 : 0;
      scene.getTransformNodeByName('Петля двери ванной')!.rotation.y = latestSnapshot.bathroomDoorOpen ? 1.48 : 0;
      scene.getTransformNodeByName('Петля двери гардеробной')!.rotation.y = latestSnapshot.wardrobeDoorOpen ? 1.48 : 0;
      scene.getTransformNodeByName('Петля двери подъезда')!.rotation.y = latestSnapshot.buildingDoorOpen ? -1.45 : 0;
      scene.getTransformNodeByName('Петля задней пассажирской двери')!.rotation.y = latestSnapshot.taxiDoorOpen ? -0.9 : 0;
      homeMorning.update(latestSnapshot, 0);
      departure.update(latestSnapshot, 0);
    }
    scene.getTransformNodeByName('Правая задняя дверь такси')!.rotation.y = latestSnapshot.taxiDoorOpen ? -0.9 : 0;
    lastInteraction = null;
    currentPlace = '';
    setFocus(null);
    reportPlace();
    camera.getViewMatrix(true);
    return true;
  }
  function dispose() {
    window.removeEventListener('keydown', onKeyDown); window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('pointermove', onPointerMove); window.removeEventListener('pointerup', stopLooking);
    window.removeEventListener('pointercancel', stopLooking);
    window.removeEventListener('blur', onBlur); window.removeEventListener('resize', onResize);
    canvas.removeEventListener('pointerdown', onPointerDown);
    passengerActions.dispose();
    scene.dispose(); engine.dispose();
  }
  forestObjects.forEach(root => root.setEnabled(true));
  cityObjects.forEach(root => root.setEnabled(true));
  riverObjects.forEach(root => root.setEnabled(false));
  fieldObjects.forEach(root => root.setEnabled(false));
  train.setEnabled(false);
  station.setEnabled(false);
  landscape.setEnabled(false);
  fixtureLights.forEach(light => light.setEnabled(false));
  prologue.home.setEnabled(true);
  goTo('home');
  callbacks.loading?.('Зажигаем свет в квартире…');
  await Promise.all(prologue.home.getChildMeshes().filter(mesh => mesh.isEnabled() && mesh.material).map(mesh => mesh.material!.forceCompilationAsync(mesh)));
  return { update, isTransitioning: () => preparingScene || prologue.isTaxiBoarding || boardingInYard, prepareRide, setPaused, setActive, enterTrain, enterStation, openTrainDoor, inspectBoard, toggleVestibuleDoor: vestibules.toggle, toggleCabinDoor, goTo, walkToSea, setView, capturePose, restorePose, playAction: (action: PassengerAction) => passengerActions.play(action, location === 'home' ? prologue.pickup : undefined), stopAction: passengerActions.stop, getExteriorTaxi, getPassingTrainMix, getTaxiSpeedKmh: () => prologue.taxiSpeedKmh(), capture: () => canvas.toDataURL('image/jpeg', 0.85), getPlace: () => currentPlace, dispose };
}
