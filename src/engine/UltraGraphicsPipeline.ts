import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { SSAOPass } from 'three/addons/postprocessing/SSAOPass.js';
import type { GraphicsSettings, WeatherType } from '../game/types';

export interface ProceduralPBRMaps {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
}

function hash2d(x: number, y: number, seed = 17): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function createCanvasPair(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function configureSRGBMap(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.max(1, anisotropy);
  tex.needsUpdate = true;
  return tex;
}

function configureLinearMap(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.max(1, anisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a tangent-space normal map from a grayscale height canvas using wrapped finite differences.
 */
function heightCanvasToNormalCanvas(heightCanvas: HTMLCanvasElement, strength = 2.4): HTMLCanvasElement {
  const size = heightCanvas.width;
  const hCtx = heightCanvas.getContext('2d')!;
  const src = hCtx.getImageData(0, 0, size, size).data;
  const [normCanvas, nCtx] = createCanvasPair(size);
  const dstImg = nCtx.createImageData(size, size);
  const dst = dstImg.data;

  const sample = (x: number, y: number): number => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return src[(wy * size + wx) * 4] / 255;
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const hL = sample(x - 1, y);
      const hR = sample(x + 1, y);
      const hU = sample(x, y - 1);
      const hD = sample(x, y + 1);
      const dx = (hL - hR) * strength;
      const dy = (hU - hD) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);
      const idx = (y * size + x) * 4;
      dst[idx] = Math.round((dx * invLen * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((dy * invLen * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  nCtx.putImageData(dstImg, 0, 0);
  return normCanvas;
}

/**
 * 1024x1024 procedural porcelain retail floor tiles with recessed grout lines,
 * micro-speckling, subtle tonal tile variance, and realistic sheen variation.
 */
export function createPorcelainTilePBRTextures(
  baseHex = '#dbd6cc',
  groutHex = '#8a857c',
  anisotropy = 4,
  repeatX = 8,
  repeatY = 8,
): ProceduralPBRMaps {
  const S = 1024;
  const [albedoC, aCtx] = createCanvasPair(S);
  const [heightC, hCtx] = createCanvasPair(S);
  const [roughC, rCtx] = createCanvasPair(S);

  aCtx.fillStyle = groutHex;
  aCtx.fillRect(0, 0, S, S);
  hCtx.fillStyle = '#383838';
  hCtx.fillRect(0, 0, S, S);
  rCtx.fillStyle = '#d4d4d4';
  rCtx.fillRect(0, 0, S, S);

  const tiles = 4;
  const tileSize = S / tiles;
  const groutW = 6;
  const baseColor = new THREE.Color(baseHex);

  for (let ty = 0; ty < tiles; ty++) {
    for (let tx = 0; tx < tiles; tx++) {
      const px = tx * tileSize + groutW * 0.5;
      const py = ty * tileSize + groutW * 0.5;
      const pw = tileSize - groutW;
      const tone = (hash2d(tx, ty, 31) - 0.5) * 0.055;
      const c = baseColor.clone().offsetHSL(0, 0, tone);

      aCtx.fillStyle = `#${c.getHexString()}`;
      aCtx.fillRect(px, py, pw, pw);

      const hVal = Math.round(215 + (hash2d(tx, ty, 47) - 0.5) * 16);
      hCtx.fillStyle = `rgb(${hVal},${hVal},${hVal})`;
      hCtx.fillRect(px, py, pw, pw);

      const rBase = Math.round(92 + (hash2d(tx, ty, 73) - 0.5) * 26);
      rCtx.fillStyle = `rgb(${rBase},${rBase},${rBase})`;
      rCtx.fillRect(px, py, pw, pw);

      // Subtle mineral flecks & foot-traffic micro-scuffs per tile
      for (let i = 0; i < 48; i++) {
        const fx = px + hash2d(tx * 17 + i, ty, 19) * pw;
        const fy = py + hash2d(tx, ty * 29 + i, 23) * pw;
        const rad = 1 + hash2d(i, tx + ty, 13) * 3.5;
        aCtx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(60,55,48,0.035)';
        aCtx.fillRect(fx, fy, rad, rad);

        const rFleck = rBase + (i % 2 === 0 ? 28 : -16);
        rCtx.fillStyle = `rgb(${rFleck},${rFleck},${rFleck})`;
        rCtx.fillRect(fx, fy, rad * 1.6, rad * 0.9);
      }
    }
  }

  // Soft beveled grout edge gradient
  aCtx.strokeStyle = 'rgba(0,0,0,0.08)';
  aCtx.lineWidth = 2;
  for (let i = 0; i <= tiles; i++) {
    const p = i * tileSize;
    aCtx.beginPath();
    aCtx.moveTo(p, 0);
    aCtx.lineTo(p, S);
    aCtx.moveTo(0, p);
    aCtx.lineTo(S, p);
    aCtx.stroke();
  }

  const normalC = heightCanvasToNormalCanvas(heightC, 2.8);
  const map = configureSRGBMap(albedoC, anisotropy, repeatX, repeatY);
  const normalMap = configureLinearMap(normalC, anisotropy, repeatX, repeatY);
  const roughnessMap = configureLinearMap(roughC, anisotropy, repeatX, repeatY);

  return {
    map,
    normalMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * 1024x1024 procedural asphalt road surface with mineral aggregate & subtle wear tracks.
 */
export function createAsphaltPBRTextures(
  anisotropy = 4,
  repeatX = 18,
  repeatY = 3,
): ProceduralPBRMaps {
  const S = 1024;
  const [albedoC, aCtx] = createCanvasPair(S);
  const [heightC, hCtx] = createCanvasPair(S);
  const [roughC, rCtx] = createCanvasPair(S);

  aCtx.fillStyle = '#333840';
  aCtx.fillRect(0, 0, S, S);
  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, S, S);
  rCtx.fillStyle = '#d8d8d8';
  rCtx.fillRect(0, 0, S, S);

  // Subtle tire wear bands
  const g1 = aCtx.createLinearGradient(0, 0, 0, S);
  g1.addColorStop(0, 'rgba(0,0,0,0.12)');
  g1.addColorStop(0.28, 'rgba(255,255,255,0.03)');
  g1.addColorStop(0.5, 'rgba(0,0,0,0.06)');
  g1.addColorStop(0.72, 'rgba(255,255,255,0.03)');
  g1.addColorStop(1, 'rgba(0,0,0,0.12)');
  aCtx.fillStyle = g1;
  aCtx.fillRect(0, 0, S, S);

  for (let i = 0; i < 6500; i++) {
    const x = hash2d(i, 1, 101) * S;
    const y = hash2d(i, 2, 101) * S;
    const w = 1.5 + hash2d(i, 3, 101) * 3.0;
    const tone = hash2d(i, 4, 101);
    aCtx.fillStyle = tone > 0.65 ? 'rgba(180,188,198,0.08)' : tone < 0.3 ? 'rgba(12,15,20,0.14)' : 'rgba(90,96,108,0.06)';
    aCtx.fillRect(x, y, w, w);

    const hv = Math.round(108 + tone * 64);
    hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
    hCtx.fillRect(x, y, w, w);

    const rv = Math.round(192 + (1 - tone) * 44);
    rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rCtx.fillRect(x, y, w * 1.4, w * 1.4);
  }

  const normalC = heightCanvasToNormalCanvas(heightC, 2.2);
  const map = configureSRGBMap(albedoC, anisotropy, repeatX, repeatY);
  const normalMap = configureLinearMap(normalC, anisotropy, repeatX, repeatY);
  const roughnessMap = configureLinearMap(roughC, anisotropy, repeatX, repeatY);

  return {
    map,
    normalMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * 1024x1024 procedural brick & mortar masonry PBR textures for urban walls/facades.
 */
export function createBrickStonePBRTextures(
  brickHex = '#946150',
  mortarHex = '#b3ada3',
  anisotropy = 4,
  repeatX = 4,
  repeatY = 2,
): ProceduralPBRMaps {
  const S = 1024;
  const [albedoC, aCtx] = createCanvasPair(S);
  const [heightC, hCtx] = createCanvasPair(S);
  const [roughC, rCtx] = createCanvasPair(S);

  aCtx.fillStyle = mortarHex;
  aCtx.fillRect(0, 0, S, S);
  hCtx.fillStyle = '#424242';
  hCtx.fillRect(0, 0, S, S);
  rCtx.fillStyle = '#ebebeb';
  rCtx.fillRect(0, 0, S, S);

  const rows = 20;
  const cols = 10;
  const bh = S / rows;
  const bw = S / cols;
  const gap = 6;
  const baseCol = new THREE.Color(brickHex);

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (bw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const bx = c * bw + offset;
      const by = r * bh;
      const v = (hash2d(c + 12, r, 61) - 0.5) * 0.14;
      const col = baseCol.clone().offsetHSL(0, 0, v);

      aCtx.fillStyle = `#${col.getHexString()}`;
      aCtx.fillRect(bx + gap * 0.5, by + gap * 0.5, bw - gap, bh - gap);

      const hv = Math.round(188 + v * 160);
      hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
      hCtx.fillRect(bx + gap * 0.5, by + gap * 0.5, bw - gap, bh - gap);

      const rv = Math.round(205 - v * 90);
      rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rCtx.fillRect(bx + gap * 0.5, by + gap * 0.5, bw - gap, bh - gap);
    }
  }

  for (let i = 0; i < 3200; i++) {
    const x = hash2d(i, 1, 88) * S;
    const y = hash2d(i, 2, 88) * S;
    aCtx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.045)' : 'rgba(255,255,255,0.03)';
    aCtx.fillRect(x, y, 3, 3);
  }

  const normalC = heightCanvasToNormalCanvas(heightC, 3.1);
  const map = configureSRGBMap(albedoC, anisotropy, repeatX, repeatY);
  const normalMap = configureLinearMap(normalC, anisotropy, repeatX, repeatY);
  const roughnessMap = configureLinearMap(roughC, anisotropy, repeatX, repeatY);

  return {
    map,
    normalMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

/**
 * 1024x1024 directional brushed stainless steel / anodized metal PBR textures for retail racks & chillers.
 */
export function createBrushedMetalPBRTextures(
  baseHex = '#cbd5e1',
  anisotropy = 4,
  repeatX = 1,
  repeatY = 1,
): ProceduralPBRMaps {
  const S = 1024;
  const [albedoC, aCtx] = createCanvasPair(S);
  const [heightC, hCtx] = createCanvasPair(S);
  const [roughC, rCtx] = createCanvasPair(S);

  aCtx.fillStyle = baseHex;
  aCtx.fillRect(0, 0, S, S);
  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, S, S);
  rCtx.fillStyle = '#5c5c5c';
  rCtx.fillRect(0, 0, S, S);

  for (let y = 0; y < S; y += 2) {
    const streak = hash2d(y, 7, 53);
    aCtx.fillStyle = streak > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.04)';
    aCtx.fillRect(0, y, S, 1.5);

    const hv = Math.round(118 + streak * 24);
    hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
    hCtx.fillRect(0, y, S, 1.5);

    const rv = Math.round(72 + (1 - streak) * 38);
    rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rCtx.fillRect(0, y, S, 1.5);
  }

  const normalC = heightCanvasToNormalCanvas(heightC, 1.2);
  const map = configureSRGBMap(albedoC, anisotropy, repeatX, repeatY);
  const normalMap = configureLinearMap(normalC, anisotropy, repeatX, repeatY);
  const roughnessMap = configureLinearMap(roughC, anisotropy, repeatX, repeatY);

  return {
    map,
    normalMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
    },
  };
}

export function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class UltraGraphicsPipeline {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly isSoftwareGl: boolean;
  public readonly anisotropy: number;

  private composer: EffectComposer | null = null;
  private renderPass: RenderPass | null = null;
  private ssaoPass: SSAOPass | null = null;
  private outputPass: OutputPass | null = null;

  private pmremGenerator: THREE.PMREMGenerator | null = null;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;
  private envScene: THREE.Scene | null = null;
  private envSkyDomeMat: THREE.MeshBasicMaterial | null = null;
  private envHorizonMat: THREE.MeshBasicMaterial | null = null;
  private envGroundMat: THREE.MeshBasicMaterial | null = null;
  private envSunMesh: THREE.Mesh | null = null;
  private envSunMat: THREE.MeshBasicMaterial | null = null;
  private lastEnvBucket = '';

  constructor(
    container: HTMLElement,
    graphics: GraphicsSettings,
    isSoftwareGl: boolean,
  ) {
    this.isSoftwareGl = isSoftwareGl;
    const width = Math.max(320, container.clientWidth || window.innerWidth);
    const height = Math.max(240, container.clientHeight || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl && graphics.preset !== 'low',
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.95;
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.anisotropy = isSoftwareGl ? 1 : Math.max(1, this.renderer.capabilities.getMaxAnisotropy());

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#8cb5d9');
    this.scene.fog = new THREE.Fog('#8cb5d9', 54, Math.max(140, graphics.viewDistance + 55));
    this.scene.environmentIntensity = 0.34;

    this.camera = new THREE.PerspectiveCamera(
      graphics.fov,
      width / height,
      0.08,
      Math.max(195, graphics.viewDistance + 85),
    );
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    this.initEnvironmentRig();
    this.applySettings(graphics);
    this.initComposer(width, height, graphics);
  }

  private initEnvironmentRig(): void {
    try {
      this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
      this.pmremGenerator.compileEquirectangularShader();

      const envScene = new THREE.Scene();
      const skyGeo = new THREE.SphereGeometry(14, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.48);
      this.envSkyDomeMat = new THREE.MeshBasicMaterial({ color: '#8cb5d9', side: THREE.BackSide });
      const skyDome = new THREE.Mesh(skyGeo, this.envSkyDomeMat);

      const horizonGeo = new THREE.CylinderGeometry(13.8, 13.8, 4.2, 20, 1, true);
      this.envHorizonMat = new THREE.MeshBasicMaterial({ color: '#c4d7e8', side: THREE.BackSide });
      const horizonBand = new THREE.Mesh(horizonGeo, this.envHorizonMat);
      horizonBand.position.y = 0.5;

      const groundGeo = new THREE.SphereGeometry(14, 18, 10, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5);
      this.envGroundMat = new THREE.MeshBasicMaterial({ color: '#5c5246', side: THREE.BackSide });
      const groundDome = new THREE.Mesh(groundGeo, this.envGroundMat);

      // Subtle warm indoor studio bounce reflector for metallic racks & chiller glass
      const indoorBounceMat = new THREE.MeshBasicMaterial({ color: '#ffecd2' });
      const indoorBounce = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.4, 5.5), indoorBounceMat);
      indoorBounce.position.set(0, 6.2, 0);

      this.envSunMat = new THREE.MeshBasicMaterial({ color: '#fff3e0' });
      this.envSunMesh = new THREE.Mesh(new THREE.SphereGeometry(0.95, 10, 8), this.envSunMat);
      this.envSunMesh.position.set(6, 8, 6);

      envScene.add(skyDome, horizonBand, groundDome, indoorBounce, this.envSunMesh);
      this.envScene = envScene;
      this.updateEnvironment(new THREE.Color('#8cb5d9'), new THREE.Vector3(16, 24, 18), 0, 0, 'clear', true);
    } catch {
      this.pmremGenerator = null;
      this.envScene = null;
    }
  }

  public updateEnvironment(
    skyColor: THREE.Color,
    sunDir: THREE.Vector3,
    nightAmt: number,
    overcastAmt: number,
    weather: WeatherType,
    force = false,
  ): void {
    if (
      !this.pmremGenerator ||
      !this.envScene ||
      !this.envSkyDomeMat ||
      !this.envHorizonMat ||
      !this.envGroundMat ||
      !this.envSunMesh ||
      !this.envSunMat
    ) {
      return;
    }
    try {
      const bucketKey = `${weather}:${Math.round(nightAmt * 4)}:${Math.round(overcastAmt * 3)}:${Math.round(sunDir.x * 0.12)}:${Math.round(sunDir.y * 0.12)}`;
      if (!force && bucketKey === this.lastEnvBucket) return;
      this.lastEnvBucket = bucketKey;

      this.envSkyDomeMat.color.copy(skyColor);
      this.envHorizonMat.color.copy(skyColor).lerp(new THREE.Color('#e2e8f0'), 0.25 * (1 - nightAmt));
      this.envGroundMat.color.set('#5c5246').lerp(new THREE.Color('#1e2430'), nightAmt * 0.82);

      const dirNorm = sunDir.clone().normalize().multiplyScalar(10.5);
      this.envSunMesh.position.copy(dirNorm);
      this.envSunMesh.visible = nightAmt < 0.72 && overcastAmt < 0.75;
      this.envSunMat.color.set('#fff3e0').lerp(new THREE.Color('#e88a48'), nightAmt * 0.6);

      const nextRt = this.pmremGenerator.fromScene(this.envScene, 0.04);
      if (this.envRenderTarget && this.envRenderTarget !== nextRt) {
        this.envRenderTarget.dispose();
      }
      this.envRenderTarget = nextRt;
      this.scene.environment = nextRt.texture;
    } catch {
      // Keep last valid reflection texture
    }
  }

  private initComposer(width: number, height: number, graphics: GraphicsSettings): void {
    if (this.isSoftwareGl) return;
    try {
      this.composer = new EffectComposer(this.renderer);
      this.renderPass = new RenderPass(this.scene, this.camera);
      this.composer.addPass(this.renderPass);

      this.ssaoPass = new SSAOPass(this.scene, this.camera, width, height, 24);
      this.ssaoPass.kernelRadius = 0.55;
      this.ssaoPass.minDistance = 0.0018;
      this.ssaoPass.maxDistance = 0.085;
      this.ssaoPass.output = SSAOPass.OUTPUT.Default;
      this.ssaoPass.enabled = Boolean(graphics.ambientOcclusion);
      this.composer.addPass(this.ssaoPass);

      this.outputPass = new OutputPass();
      this.composer.addPass(this.outputPass);
    } catch {
      this.composer = null;
      this.ssaoPass = null;
    }
  }

  public precompileShaders(): void {
    if (this.isSoftwareGl) return;
    try {
      this.renderer.compile(this.scene, this.camera);
    } catch {
      // Non-fatal shader prewarm failure
    }
  }

  public applySettings(graphics: GraphicsSettings, sunLight?: THREE.DirectionalLight): void {
    const nativeDpr = window.devicePixelRatio || 1;
    // Native DPR unlocked on 'high' (Max) preset; clamped gently on 'medium'/'low'
    const maxDpr = graphics.preset === 'high' ? nativeDpr : Math.min(nativeDpr, 2);
    const baseDpr = this.isSoftwareGl ? 1 : maxDpr;
    const pr = Math.max(0.5, baseDpr * graphics.resolutionScale);

    this.renderer.setPixelRatio(pr);
    this.composer?.setPixelRatio(pr);

    const shadowsOn = !this.isSoftwareGl && graphics.shadows;
    this.renderer.shadowMap.enabled = shadowsOn;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    if (this.ssaoPass) {
      this.ssaoPass.enabled = !this.isSoftwareGl && Boolean(graphics.ambientOcclusion);
    }

    if (sunLight) {
      sunLight.castShadow = shadowsOn;
      const targetShadowSize = graphics.preset === 'high' ? 4096 : graphics.shadowMapSize;
      if (sunLight.shadow.mapSize.width !== targetShadowSize) {
        sunLight.shadow.mapSize.set(targetShadowSize, targetShadowSize);
        sunLight.shadow.map?.dispose();
        sunLight.shadow.map = null;
      }
      sunLight.shadow.bias = -0.0004;
      sunLight.shadow.normalBias = 0.02;
    }

    this.camera.fov = graphics.fov;
    this.camera.far = Math.max(195, graphics.viewDistance + 85);
    this.camera.updateProjectionMatrix();
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.near = 52;
      this.scene.fog.far = Math.max(135, graphics.viewDistance + 55);
    }
  }

  public resize(width: number, height: number): void {
    const w = Math.max(320, width);
    const h = Math.max(240, height);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    try {
      this.composer?.setSize(w, h);
      this.ssaoPass?.setSize(w, h);
    } catch {
      // ignore transient resize error
    }
  }

  public render(): void {
    try {
      if (this.composer && !this.isSoftwareGl) {
        this.composer.render();
      } else {
        this.renderer.render(this.scene, this.camera);
      }
    } catch {
      try {
        this.renderer.render(this.scene, this.camera);
      } catch {
        // swallow transient WebGL error so animation loop never halts permanently
      }
    }
  }

  public dispose(): void {
    try {
      this.envRenderTarget?.dispose();
      this.pmremGenerator?.dispose();
      const disposableSsao = this.ssaoPass as unknown as { dispose?: () => void; dipose?: () => void } | null;
      disposableSsao?.dispose?.();
      disposableSsao?.dipose?.();
      this.composer?.dispose();
      this.renderer.dispose();
    } catch {
      // ignore disposal cleanup errors
    }
  }
}
