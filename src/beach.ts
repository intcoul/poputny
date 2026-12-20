import { Color3, DynamicTexture, MaterialPluginBase, Mesh, MeshBuilder, PBRMaterial, PointLight, Scene, StandardMaterial, Texture, TransformNode, type UniformBuffer, Vector3, VertexData, VertexBuffer } from '@babylonjs/core';

// The shore rotates with the taxi scene before the passenger steps out.
// Use the actual moon in world space so the glint follows it in both views.
class SeaReflection extends MaterialPluginBase {
  // Babylon keys the shader cache by plugin class. River and sea inject
  // different reflection code even when their PBR material settings match.
  override getClassName() { return 'SeaReflection'; }

  constructor(water: PBRMaterial, private readonly moon: Mesh) {
    super(water, 'Лунная дорожка на море', 183, {}, true, true);
  }

  getUniforms() {
    return {
      ubo: [{ name: 'shoreMoon', size: 3, type: 'vec3' }],
      fragment: 'uniform vec3 shoreMoon;'
    };
  }

  bindForSubMesh(buffer: UniformBuffer) {
    buffer.updateVector3('shoreMoon', this.moon.getAbsolutePosition());
  }

  getCustomCode(shaderType: string) {
    if (shaderType !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: `
        #ifdef BUMP
        vec2 towardMoon = normalize(shoreMoon.xz - vEyePosition.xz);
        vec2 towardWave = normalize(vPositionW.xz - vEyePosition.xz);
        float swell = texture2D(bumpSampler, vBumpUV * vec2(0.37, 0.22)).r - 0.4;
        float crest = texture2D(bumpSampler, vBumpUV + swell * 0.03).r;
        float offset = length(towardWave - towardMoon) + swell * 0.07;
        // A broad reflection survives mip filtering at the horizon. Nearby
        // ripples break that band into moving, brighter streaks.
        float band = exp(-145.0 * offset * offset);
        float grazing = 1.0 - smoothstep(0.017, 0.16, abs(viewDirectionW.y));
        float glint = band * mix(0.18, 1.0, grazing)
          * (0.55 + 1.9 * smoothstep(0.32, 0.56, crest + swell * 0.55));
        finalEmissive *= clamp(0.72 + crest * 0.7, 0.8, 1.25);
        finalEmissive += vec3(0.52, 0.56, 0.57) * glint;
        #endif
      `
    };
  }
}

export function createBeach(scene: Scene, parent: TransformNode) {
  const root = new TransformNode('Ночной пляж Белогорья', scene);
  root.parent = parent;

  function surface(name: string, color: string, roughness = 1) {
    const material = new PBRMaterial(name, scene);
    material.albedoColor = Color3.FromHexString(color);
    material.roughness = roughness;
    material.metallic = 0;
    return material;
  }

  const sand = surface('Влажный тёмный песок', '#67727a');
  const sandTexture = new DynamicTexture('Песчинки и следы прилива', 512, scene, false);
  const sandCanvas = sandTexture.getContext();
  sandCanvas.fillStyle = '#656c70';
  sandCanvas.fillRect(0, 0, 512, 512);
  for (let grain = 0; grain < 28000; grain++) {
    const shade = grain % 5 === 0 ? '#9ca8aa' : grain % 3 === 0 ? '#343f46' : '#56636b';
    sandCanvas.fillStyle = shade;
    sandCanvas.fillRect(Math.random() * 512, Math.random() * 512, 1 + Math.random() * 2, 1);
  }
  sandTexture.update();
  sandTexture.uScale = 15;
  sandTexture.vScale = 8;
  // Preserve the established albedo brightness without using greyscale
  // sand grains as RGB normals, which produced dark bands at low angles.
  sandTexture.level = 0.08;
  sand.albedoTexture = sandTexture;
  sand.emissiveColor = new Color3(0.045, 0.06, 0.075);
  for (let ridge = 0; ridge < 250; ridge++) {
    const y = Math.random() * 512;
    sandCanvas.fillStyle = ridge % 3 === 0 ? '#84929533' : '#24343d29';
    sandCanvas.fillRect(Math.random() * 512, y, 12 + Math.random() * 90, 1);
  }
  for (let ripple = 0; ripple < 1900; ripple++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    sandCanvas.fillStyle = ripple % 3 === 0 ? '#9aa4a033' : '#2739413d';
    sandCanvas.fillRect(x, y, 2 + Math.random() * 23, 1);
  }
  sandTexture.update();
  // Shallow, grainy ribs: ambient shading only, so the existing night tone
  // stays intact and no grazing-angle normal-map bands return.
  const sandRibs = new DynamicTexture('Мелкая изогнутая рябь песка', 512, scene, true, Texture.TRILINEAR_SAMPLINGMODE);
  const ribsCanvas = sandRibs.getContext() as CanvasRenderingContext2D;
  const ribPixels = ribsCanvas.createImageData(512, 512);
  const grains = sandCanvas.getImageData(0, 0, 512, 512).data;
  for (let y = 0; y < 512; y++) {
    for (let x = 0; x < 512; x++) {
      const index = (y * 512 + x) * 4;
      const bend = 0.3 * Math.sin(x * Math.PI / 64) + 0.15 * Math.sin((x + y) * Math.PI / 128);
      const wave = Math.sin(y * Math.PI / 16 + bend);
      const grain = (grains[index] + grains[index + 1] + grains[index + 2]) / 765;
      const shade = (0.88 + 0.055 * wave + 0.02 * (grain - 0.4)) * 255;
      ribPixels.data[index] = ribPixels.data[index + 1] = ribPixels.data[index + 2] = shade;
      ribPixels.data[index + 3] = 255;
    }
  }
  ribsCanvas.putImageData(ribPixels, 0, 0);
  sandRibs.gammaSpace = false;
  sandRibs.wrapU = sandRibs.wrapV = Texture.WRAP_ADDRESSMODE;
  sandRibs.uScale = 15;
  sandRibs.vScale = 8;
  sandRibs.anisotropicFilteringLevel = 8;
  sandRibs.update();
  sand.emissiveTexture = sandRibs;
  sand.emissiveColor.scaleInPlace(1 / 0.88);

  const shore = MeshBuilder.CreateGround('Пляж до кромки воды', { width: 500, height: 256, subdivisionsX: 160, subdivisionsY: 96, updatable: true }, scene);
  shore.parent = root;
  shore.position.z = -109;
  shore.position.y = -0.02;
  const shorePositions = shore.getVerticesData(VertexBuffer.PositionKind)!;
  const shoreIndices = shore.getIndices()!;
  for (let index = 0; index < shorePositions.length; index += 3) {
    const x = shorePositions[index];
    const z = shorePositions[index + 2] + shore.position.z;
    const landward = Math.max(0, Math.min(1, (13 - z) / 45));
    const ripple = landward * (0.18 * Math.sin(x * 0.045 + z * 0.06) + 0.08 * Math.sin(x * 0.19 - z * 0.13));
    // Keep sand below the asphalt where the taxi road meets the parking area.
    const paved = Math.max(0, Math.min(1, (33 - Math.abs(x)) / 12)) * Math.max(0, Math.min(1, -z / 2));
    // Beyond the road junction, stay beneath the taxi scene's streets.
    const city = Math.max(0, Math.min(1, (-z - 169) / 5));
    shorePositions[index + 1] = (ripple * (1 - paved) - 0.18 * paved) * (1 - city) - 0.3 * city;
  }
  const shoreNormals: number[] = [];
  VertexData.ComputeNormals(shorePositions, shoreIndices, shoreNormals);
  shore.updateVerticesData(VertexBuffer.PositionKind, shorePositions);
  shore.updateVerticesData(VertexBuffer.NormalKind, shoreNormals);
  shore.material = sand;
  shore.isPickable = false;

  // One continuous sand surface: the flat wet-sand overlay intersected
  // the terrain and exposed a dark edge when the seated camera lowered.

  const water = surface('Ночное море с лунной рябью', '#122c37', 0.18);
  water.metallic = 0.38;
  water.emissiveColor = new Color3(0.025, 0.065, 0.105);
  const ripples = new DynamicTexture('Мелкая рябь на море', 512, scene, false);
  const rippleCanvas = ripples.getContext();
  rippleCanvas.fillStyle = '#687d80';
  rippleCanvas.fillRect(0, 0, 512, 512);
  for (let wave = 0; wave < 1800; wave++) {
    rippleCanvas.fillStyle = wave % 5 === 0 ? '#b2b6ae' : '#465e67';
    rippleCanvas.fillRect(Math.random() * 512, Math.random() * 512, 3 + Math.random() * 28, 1 + Math.random());
  }
  for (let current = 0; current < 900; current++) {
    rippleCanvas.fillStyle = current % 4 === 0 ? '#bec9c46b' : '#1f3e50';
    rippleCanvas.fillRect(Math.random() * 512, Math.random() * 512, 8 + Math.random() * 40, 1);
  }
  ripples.update();
  ripples.uScale = 5;
  ripples.vScale = 18;
  water.bumpTexture = ripples;
  water.bumpTexture.level = 0.3;
  const sea = MeshBuilder.CreateGround('Морская гладь', { width: 1600, height: 900, subdivisions: 1 }, scene);
  sea.parent = root;
  sea.position.set(0, -0.08, 468);
  sea.material = water;
  sea.isPickable = false;

  const foam = surface('Молочная кромка волн', '#a0b9c4');
  foam.emissiveColor = new Color3(0.08, 0.14, 0.19);
  const waveLines: Mesh[] = [];
  for (let row = 0; row < 36; row++) {
    const line = MeshBuilder.CreateBox('Тонкий гребень прибоя', { width: 8 + row * 3.2, height: 0.012, depth: 0.04 + row * 0.012 }, scene);
    line.parent = root;
    line.position.set(-40 + row * 2.8, -0.035, 17 + row * 2.8);
    line.rotation.y = (row % 4 - 1.5) * 0.08;
    line.material = foam;
    line.isPickable = false;
    waveLines.push(line);
  }

  const rock = surface('Камни у берега', '#3a4142');
  for (let index = 0; index < 28; index++) {
    const boulder = MeshBuilder.CreateIcoSphere('Скалы на дальнем мысе', { radius: 2, subdivisions: 1, flat: true }, scene);
    boulder.parent = root;
    boulder.position.set(56 + index * 1.8, 0.5 + Math.sin(index * 1.7) * 1.2, 80 + index * 2.7);
    boulder.scaling.set(3 + index * 0.11, 1.3 + index * 0.15, 2.2);
    boulder.rotation.set(index * 0.6, index * 0.37, index * 0.18);
    boulder.material = rock;
    boulder.isPickable = false;
  }

  const road = surface('Асфальт дороги к берегу', '#85878a', 0.82);
  road.albedoColor = road.albedoColor.toLinearSpace();
  road.albedoTexture = new Texture('/textures/asphalt-albedo.jpg', scene);
  road.emissiveColor.set(0.011, 0.017, 0.025);
  road.bumpTexture = new Texture('/textures/asphalt-normal.jpg', scene);
  road.bumpTexture.level = 0.22;
  for (const texture of [road.albedoTexture, road.bumpTexture] as Texture[]) {
    texture.uScale = 10;
    texture.vScale = 4;
  }
  const roadMesh = MeshBuilder.CreateBox('Дорога из города к пляжу', { width: 8.5, height: 0.12, depth: 148 }, scene);
  roadMesh.parent = root;
  roadMesh.position.set(-0.75, -0.18, -101);
  roadMesh.material = road;
  roadMesh.isPickable = false;
  const parking = MeshBuilder.CreateBox('Площадка у берега', { width: 18, height: 0.10, depth: 24 }, scene);
  parking.parent = root;
  parking.position.set(2, -0.17, -15);
  parking.material = road;
  parking.isPickable = false;
  const roadMark = surface('Потёртая разметка к морю', '#b0aa91');
  for (let z = -170; z < -29; z += 13) {
    const mark = MeshBuilder.CreateBox('Разметка на подъездной дороге', { width: 0.08, height: 0.007, depth: 4 }, scene);
    mark.parent = root;
    mark.position.set(-1.75, -0.114, z);
    mark.material = roadMark;
    mark.isPickable = false;
  }

  const cityTexture = new DynamicTexture('Далёкие окна прибрежного города', 512, scene, false);
  const cityCanvas = cityTexture.getContext() as CanvasRenderingContext2D;
  cityCanvas.fillStyle = '#1b2632';
  cityCanvas.fillRect(0, 0, 512, 512);
  for (let row = 0; row < 16; row++) {
    for (let column = 0; column < 12; column++) {
      const light = (row * 17 + column * 23) % 7;
      cityCanvas.fillStyle = light === 0 || light === 1 ? '#e5d9be' : '#233644';
      cityCanvas.fillRect(12 + column * 42, 12 + row * 31, 10, 17);
    }
  }
  cityTexture.update();
  const cityWall = new StandardMaterial('Прибрежные дома вдали', scene);
  // The skyline is lit by its windows and must stay unchanged when the shore
  // moves from the taxi scene into the seated finale.
  cityWall.diffuseTexture = cityTexture;
  cityWall.disableLighting = true;
  cityWall.diffuseColor = Color3.Black();
  cityWall.specularColor = Color3.Black();
  cityWall.emissiveColor = Color3.White();
  cityWall.backFaceCulling = false;
  for (let index = 0; index < 22; index++) {
    const side = index % 2 ? 1 : -1;
    const x = side * (18 + Math.floor(index / 2) * 8);
    const z = -172 - Math.floor(index / 4) * 10;
    const height = 8 + (index * 11) % 18;
    const block = MeshBuilder.CreateBox('Дом на окраине у пляжной дороги', { width: 6 + index % 3 * 2, height, depth: 7 }, scene);
    block.parent = root;
    block.position.set(x, height / 2 - 0.34, z);
    block.material = cityWall;
    block.isPickable = false;
  }
  const lampPost = surface('Фонарные столбы дороги', '#46515a', 0.55);
  const lampGlow = surface('Ночной свет вдоль дороги', '#b6b79e');
  lampGlow.emissiveColor = new Color3(1.1, 0.85, 0.55);
  for (let index = 0; index < 12; index++) {
    const z = -158 + index * 12;
    const side = index % 2 ? 1 : -1;
    const post = MeshBuilder.CreateCylinder('Фонарь по дороге к пляжу', { height: 5.3, diameter: 0.10, tessellation: 8 }, scene);
    post.parent = root;
    post.position.set(-1.75 + side * 6.4, 2.65, z);
    post.material = lampPost;
    post.isPickable = false;
    const bulb = MeshBuilder.CreateSphere('Огни от города до пляжа', { diameter: 0.24, segments: 8 }, scene);
    bulb.parent = root;
    bulb.position.set(-1.75 + side * 6.4, 5.20, z);
    bulb.material = lampGlow;
    bulb.isPickable = false;
  }

  // The shared star dome covers the entire turn from the beach to the taxi.
  const moonMaterial = surface('Бледная луна над морем', '#d8d6ba', 0.9);
  moonMaterial.emissiveColor = new Color3(1.25, 1.18, 0.89);
  const moon = MeshBuilder.CreateSphere('Луна над морем', { diameter: 35, segments: 32 }, scene);
  moon.parent = root;
  moon.position.set(-90, 125, 480);
  moon.material = moonMaterial;
  moon.isPickable = false;
  const moonlight = new PointLight('Лунный свет над берегом', new Vector3(-25, 35, 45), scene);
  moonlight.parent = root;
  moonlight.diffuse = new Color3(0.55, 0.68, 0.78);
  moonlight.intensity = 13;
  moonlight.range = 180;

  // The city environment map contains a second bright light off to the right.
  water.environmentIntensity = 0;
  water.directIntensity = 0;
  new SeaReflection(water, moon);

  root.setEnabled(false);
  let time = 0;
  return {
    root,
    headlightSurfaces: root.getChildMeshes().filter(mesh => mesh === shore || mesh.material === road || mesh.material === roadMark),
    update(seconds: number) {
      time += seconds;
      ripples.vOffset = time * 0.018;
      ripples.uOffset = time * 0.004;
      for (let index = 0; index < waveLines.length; index++) {
        waveLines[index].position.z = 17 + index * 2.8 + Math.sin(time * 0.65 + index * 0.4) * 0.8;
        waveLines[index].scaling.x = 0.8 + Math.sin(time * 0.8 + index * 0.7) * 0.18;
      }
    }
  };
}
