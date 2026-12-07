import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getWeatherProfile, isPointUnderStoreCanopyOrRoof } from '../game/weather';
import type { WeatherType } from '../game/types';

export interface TreeInstanceSpec {
  x: number;
  y: number;
  z: number;
  scale: number;
  rotY: number;
}

interface CanopyInstanceData {
  treeIndex: number;
  baseX: number;
  baseY: number;
  baseZ: number;
  rotY: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  phase: number;
}

interface LeafDriftState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  spin: number;
  scale: number;
}

interface SplashState {
  x: number;
  y: number;
  z: number;
  age: number;
  maxAge: number;
}

// Pre-allocated scratch math helpers (zero per-frame GC allocations)
const _mat4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();

function createMergedOrganicTreeTrunkGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const pushPart = (g: THREE.BufferGeometry) => {
    const nonIdx = g.index ? g.toNonIndexed() : g;
    parts.push(nonIdx);
  };

  // Lower flared root trunk
  const lower = new THREE.CylinderGeometry(0.18, 0.31, 1.42, 10);
  lower.translate(0, 0.71, 0);
  pushPart(lower);

  // Upper bent trunk
  const upper = new THREE.CylinderGeometry(0.12, 0.185, 1.32, 9);
  upper.rotateZ(-0.05);
  upper.translate(-0.03, 1.98, 0.02);
  pushPart(upper);

  // 5 flared buttress roots gripping mulch pit
  for (let r = 0; r < 5; r++) {
    const a = (r / 5) * Math.PI * 2;
    const root = new THREE.CylinderGeometry(0.055, 0.115, 0.56, 6);
    root.rotateZ(0.68);
    root.rotateY(-a);
    root.translate(Math.cos(a) * 0.25, 0.22, Math.sin(a) * 0.25);
    pushPart(root);
  }

  // 5 spreading structural boughs
  const boughs = [
    { angle: 0.25, tilt: 0.62, len: 1.52, y: 2.38, rT: 0.045, rB: 0.105 },
    { angle: 1.48, tilt: 0.58, len: 1.42, y: 2.52, rT: 0.042, rB: 0.098 },
    { angle: 2.68, tilt: 0.65, len: 1.5, y: 2.42, rT: 0.044, rB: 0.102 },
    { angle: 3.92, tilt: 0.56, len: 1.56, y: 2.48, rT: 0.045, rB: 0.105 },
    { angle: 5.12, tilt: 0.6, len: 1.36, y: 2.6, rT: 0.04, rB: 0.092 },
  ];

  for (const b of boughs) {
    const limb = new THREE.CylinderGeometry(b.rT, b.rB, b.len, 7);
    limb.translate(0, b.len * 0.5, 0);
    limb.rotateZ(-b.tilt);
    limb.rotateY(b.angle);
    limb.translate(-0.03, b.y, 0.02);
    pushPart(limb);
  }

  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  merged.computeVertexNormals();
  return merged;
}

/**
 * Generates an organic multi-lobed foliage crown volume (displaced icosahedron)
 * so canopies read as natural leaf tufts rather than uniform sphere blobs.
 */
function createOrganicCanopyClusterGeometry(): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(0.88, 2);
  const posAttr = geo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < posAttr.count; i++) {
    v.fromBufferAttribute(posAttr, i);
    const nx = v.x;
    const ny = v.y;
    const nz = v.z;
    const lobe =
      1.0 +
      0.16 * Math.sin(nx * 3.8 + ny * 2.7) +
      0.13 * Math.cos(nz * 4.2 - ny * 3.1) +
      0.08 * Math.sin((nx + nz) * 5.9);
    // Flatten underside subtly like real sunlit street tree crowns
    const underFlatten = ny < 0 ? 0.78 : 1.04;
    v.multiplyScalar(lobe);
    v.y *= underFlatten;
    posAttr.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

function createCrossedLeafCardsGeometry(): THREE.BufferGeometry {
  const planes: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 3; i++) {
    const p = new THREE.PlaneGeometry(1.48, 1.4);
    p.rotateY((i / 3) * Math.PI);
    p.rotateX((i - 1) * 0.34);
    planes.push(p.toNonIndexed());
    p.dispose();
  }
  const merged = mergeGeometries(planes, false);
  planes.forEach((p) => p.dispose());
  return merged;
}

function createSoftMoteTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, 'rgba(255,252,224,1)');
    g.addColorStop(0.45, 'rgba(254,249,195,0.55)');
    g.addColorStop(1, 'rgba(254,249,195,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class FoliageAndParticlesSystem {
  public readonly rootGroup = new THREE.Group();

  private planterInst: THREE.InstancedMesh | null = null;
  private soilInst: THREE.InstancedMesh | null = null;
  private trunkInst: THREE.InstancedMesh | null = null;
  private canopyVolInst: THREE.InstancedMesh | null = null;
  private leafCardInst: THREE.InstancedMesh | null = null;
  private canopyClusters: CanopyInstanceData[] = [];

  private dustMotes: THREE.Points | null = null;
  private dustPositions: Float32Array = new Float32Array(0);
  private moteTexture: THREE.CanvasTexture | null = null;

  private driftingLeavesInst: THREE.InstancedMesh | null = null;
  private leafDriftStates: LeafDriftState[] = [];

  private rainStreaks: THREE.LineSegments | null = null;
  private rainDrops: Float32Array = new Float32Array(0);
  private rainSplashes: THREE.InstancedMesh | null = null;
  private rainSplashStates: SplashState[] = [];

  private geometriesToDispose: THREE.BufferGeometry[] = [];
  private materialsToDispose: THREE.Material[] = [];

  constructor(
    scene: THREE.Scene,
    treeSpecs: TreeInstanceSpec[],
    barkMap: THREE.CanvasTexture,
    barkBump: THREE.CanvasTexture,
    leafCardTex: THREE.CanvasTexture,
    sidewalkTopY: number,
    roadTopY: number,
  ) {
    scene.add(this.rootGroup);
    this.buildInstancedTrees(treeSpecs, barkMap, barkBump, leafCardTex, sidewalkTopY);
    this.buildIndoorDustMotes();
    this.buildOutdoorDriftingLeaves(sidewalkTopY);
    this.buildRainAndSplashes(sidewalkTopY, roadTopY);
  }

  private buildInstancedTrees(
    specs: TreeInstanceSpec[],
    barkMap: THREE.CanvasTexture,
    barkBump: THREE.CanvasTexture,
    leafCardTex: THREE.CanvasTexture,
    sidewalkTopY: number,
  ): void {
    if (specs.length === 0) return;

    const treeCount = specs.length;
    const planterGeo = new THREE.CylinderGeometry(0.74, 0.82, 0.14, 14);
    planterGeo.translate(0, 0.07, 0);
    const soilGeo = new THREE.CylinderGeometry(0.64, 0.64, 0.15, 12);
    soilGeo.translate(0, 0.078, 0);
    const trunkGeo = createMergedOrganicTreeTrunkGeo();
    const canopyGeo = createOrganicCanopyClusterGeometry();
    const leafCardsGeo = createCrossedLeafCardsGeometry();

    this.geometriesToDispose.push(planterGeo, soilGeo, trunkGeo, canopyGeo, leafCardsGeo);

    const planterMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.84 });
    const soilMat = new THREE.MeshStandardMaterial({ color: '#3b2c1d', roughness: 0.96 });
    const barkMat = new THREE.MeshStandardMaterial({
      map: barkMap,
      bumpMap: barkBump,
      bumpScale: 0.055,
      roughness: 0.92,
    });
    // NOTE: material.color stays 0xffffff and vertexColors stays false so setColorAt instance tint works properly
    const canopyMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.78,
      metalness: 0.02,
      flatShading: false,
    });
    const leafCardsMat = new THREE.MeshStandardMaterial({
      map: leafCardTex,
      color: 0xffffff,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.68,
      metalness: 0.02,
    });

    this.materialsToDispose.push(planterMat, soilMat, barkMat, canopyMat, leafCardsMat);

    this.planterInst = new THREE.InstancedMesh(planterGeo, planterMat, treeCount);
    this.planterInst.receiveShadow = true;
    this.soilInst = new THREE.InstancedMesh(soilGeo, soilMat, treeCount);
    this.soilInst.receiveShadow = true;

    this.trunkInst = new THREE.InstancedMesh(trunkGeo, barkMat, treeCount);
    this.trunkInst.castShadow = true;
    this.trunkInst.receiveShadow = true;

    // 7 organic sub-crown lobes per tree for natural silhouette depth
    const clusterOffsets: Array<{ ox: number; oy: number; oz: number; sx: number; sy: number; sz: number; tint: string }> = [
      { ox: 0.0, oy: 3.55, oz: 0.0, sx: 1.25, sy: 0.96, sz: 1.22, tint: '#4f863b' },
      { ox: 0.82, oy: 3.12, oz: 0.25, sx: 0.94, sy: 0.78, sz: 0.92, tint: '#5f9444' },
      { ox: -0.78, oy: 3.18, oz: 0.42, sx: 0.92, sy: 0.82, sz: 0.9, tint: '#3d6f30' },
      { ox: 0.35, oy: 3.08, oz: -0.85, sx: 0.96, sy: 0.8, sz: 0.9, tint: '#335d27' },
      { ox: -0.45, oy: 3.24, oz: -0.68, sx: 0.88, sy: 0.76, sz: 0.86, tint: '#467a34' },
      { ox: 0.16, oy: 4.18, oz: -0.1, sx: 0.95, sy: 0.86, sz: 0.94, tint: '#6ca34a' },
      { ox: -0.22, oy: 2.86, oz: 0.65, sx: 0.84, sy: 0.72, sz: 0.86, tint: '#37652c' },
    ];

    const totalClusters = treeCount * clusterOffsets.length;
    this.canopyVolInst = new THREE.InstancedMesh(canopyGeo, canopyMat, totalClusters);
    this.canopyVolInst.castShadow = true;
    this.canopyVolInst.receiveShadow = true;
    this.canopyVolInst.frustumCulled = false;

    this.leafCardInst = new THREE.InstancedMesh(leafCardsGeo, leafCardsMat, totalClusters);
    this.leafCardInst.castShadow = true;
    this.leafCardInst.frustumCulled = false;

    this.canopyClusters = [];
    const tintColor = new THREE.Color();

    specs.forEach((sp, tIdx) => {
      const baseY = sp.y || sidewalkTopY;
      _pos.set(sp.x, baseY, sp.z);
      _euler.set(0, sp.rotY, 0);
      _quat.setFromEuler(_euler);
      _scale.setScalar(sp.scale);
      _mat4.compose(_pos, _quat, _scale);

      this.planterInst!.setMatrixAt(tIdx, _mat4);
      this.soilInst!.setMatrixAt(tIdx, _mat4);
      this.trunkInst!.setMatrixAt(tIdx, _mat4);

      const cosR = Math.cos(sp.rotY);
      const sinR = Math.sin(sp.rotY);

      clusterOffsets.forEach((cl, cIdx) => {
        const instIdx = tIdx * clusterOffsets.length + cIdx;
        const rx = (cl.ox * cosR - cl.oz * sinR) * sp.scale;
        const rz = (cl.ox * sinR + cl.oz * cosR) * sp.scale;
        const wx = sp.x + rx;
        const wy = baseY + cl.oy * sp.scale;
        const wz = sp.z + rz;

        const data: CanopyInstanceData = {
          treeIndex: tIdx,
          baseX: wx,
          baseY: wy,
          baseZ: wz,
          rotY: sp.rotY + cIdx * 1.1,
          scaleX: cl.sx * sp.scale,
          scaleY: cl.sy * sp.scale,
          scaleZ: cl.sz * sp.scale,
          phase: tIdx * 1.17 + cIdx * 0.73,
        };
        this.canopyClusters.push(data);

        _pos.set(wx, wy, wz);
        _euler.set(0, data.rotY, 0);
        _quat.setFromEuler(_euler);
        _scale.set(data.scaleX, data.scaleY, data.scaleZ);
        _mat4.compose(_pos, _quat, _scale);
        this.canopyVolInst!.setMatrixAt(instIdx, _mat4);

        _scale.set(data.scaleX * 1.22, data.scaleY * 1.18, data.scaleZ * 1.22);
        _mat4.compose(_pos, _quat, _scale);
        this.leafCardInst!.setMatrixAt(instIdx, _mat4);

        const hueShift = ((tIdx % 5) - 2) * 0.012;
        tintColor.set(cl.tint).offsetHSL(hueShift, 0, ((cIdx % 3) - 1) * 0.025);
        this.canopyVolInst!.setColorAt(instIdx, tintColor);
        this.leafCardInst!.setColorAt(instIdx, tintColor);
      });
    });

    this.planterInst.instanceMatrix.needsUpdate = true;
    this.soilInst.instanceMatrix.needsUpdate = true;
    this.trunkInst.instanceMatrix.needsUpdate = true;
    this.canopyVolInst.instanceMatrix.needsUpdate = true;
    this.leafCardInst.instanceMatrix.needsUpdate = true;
    if (this.canopyVolInst.instanceColor) this.canopyVolInst.instanceColor.needsUpdate = true;
    if (this.leafCardInst.instanceColor) this.leafCardInst.instanceColor.needsUpdate = true;

    this.planterInst.computeBoundingSphere();
    this.soilInst.computeBoundingSphere();
    this.trunkInst.computeBoundingSphere();

    this.rootGroup.add(
      this.planterInst,
      this.soilInst,
      this.trunkInst,
      this.canopyVolInst,
      this.leafCardInst,
    );
  }

  private buildIndoorDustMotes(): void {
    const moteCount = 96;
    this.dustPositions = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      this.dustPositions[i * 3] = ((Math.sin(i * 17.3) * 0.5 + 0.5) - 0.5) * 14;
      this.dustPositions[i * 3 + 1] = 0.55 + (Math.cos(i * 31.1) * 0.5 + 0.5) * 3.9;
      this.dustPositions[i * 3 + 2] = 3.5 - (Math.sin(i * 43.7) * 0.5 + 0.5) * 14;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.dustPositions, 3));
    this.moteTexture = createSoftMoteTexture();
    const mat = new THREE.PointsMaterial({
      color: '#fef9c3',
      map: this.moteTexture,
      size: 0.042,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    this.geometriesToDispose.push(geo);
    this.materialsToDispose.push(mat);

    this.dustMotes = new THREE.Points(geo, mat);
    this.dustMotes.frustumCulled = false;
    this.rootGroup.add(this.dustMotes);
  }

  private buildOutdoorDriftingLeaves(sidewalkTopY: number): void {
    const leafCount = 44;
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.quadraticCurveTo(0.05, 0.04, 0, 0.11);
    shape.quadraticCurveTo(-0.05, 0.04, 0, 0);
    const leafGeo = new THREE.ShapeGeometry(shape);
    leafGeo.rotateX(Math.PI / 2);

    const leafMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.72,
      side: THREE.DoubleSide,
    });
    this.geometriesToDispose.push(leafGeo);
    this.materialsToDispose.push(leafMat);

    this.driftingLeavesInst = new THREE.InstancedMesh(leafGeo, leafMat, leafCount);
    this.driftingLeavesInst.frustumCulled = false;
    this.leafDriftStates = [];

    const leafPalette = ['#6b923d', '#8da340', '#b38338', '#4d7c32'];
    const c = new THREE.Color();

    for (let i = 0; i < leafCount; i++) {
      const st: LeafDriftState = {
        x: (Math.random() - 0.5) * 62,
        y: sidewalkTopY + 0.8 + Math.random() * 4.5,
        z: 5.0 + Math.random() * 16.5,
        vx: 0.35 + Math.random() * 0.45,
        vy: -(0.22 + Math.random() * 0.24),
        vz: (Math.random() - 0.5) * 0.25,
        rx: Math.random() * Math.PI,
        ry: Math.random() * Math.PI,
        rz: Math.random() * Math.PI,
        spin: (Math.random() - 0.5) * 2.2,
        scale: 0.75 + Math.random() * 0.55,
      };
      this.leafDriftStates.push(st);
      c.set(leafPalette[i % leafPalette.length]);
      this.driftingLeavesInst.setColorAt(i, c);
    }
    if (this.driftingLeavesInst.instanceColor) {
      this.driftingLeavesInst.instanceColor.needsUpdate = true;
    }
    this.rootGroup.add(this.driftingLeavesInst);
  }

  private buildRainAndSplashes(sidewalkTopY: number, roadTopY: number): void {
    const dropCount = 520;
    const geom = new THREE.BufferGeometry();
    const positions = new Float32Array(dropCount * 6);
    this.rainDrops = new Float32Array(dropCount * 3);
    for (let i = 0; i < dropCount; i++) {
      const x = (Math.random() - 0.5) * 80;
      const y = 2 + Math.random() * 28;
      const z = -12 + (Math.random() - 0.5) * 44;
      this.rainDrops[i * 3] = x;
      this.rainDrops[i * 3 + 1] = y;
      this.rainDrops[i * 3 + 2] = z;
      positions[i * 6] = x;
      positions[i * 6 + 1] = y;
      positions[i * 6 + 2] = z;
      positions[i * 6 + 3] = x - 0.08;
      positions[i * 6 + 4] = y - 0.75;
      positions[i * 6 + 5] = z;
    }
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.LineBasicMaterial({
      color: '#a8d1f7',
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.geometriesToDispose.push(geom);
    this.materialsToDispose.push(mat);

    this.rainStreaks = new THREE.LineSegments(geom, mat);
    this.rainStreaks.visible = false;
    this.rainStreaks.frustumCulled = false;
    this.rootGroup.add(this.rainStreaks);

    const splashCount = 150;
    const splashGeo = new THREE.RingGeometry(0.03, 0.085, 12);
    splashGeo.rotateX(-Math.PI / 2);
    const splashMat = new THREE.MeshBasicMaterial({
      color: '#dbeafe',
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.geometriesToDispose.push(splashGeo);
    this.materialsToDispose.push(splashMat);

    this.rainSplashes = new THREE.InstancedMesh(splashGeo, splashMat, splashCount);
    this.rainSplashes.visible = false;
    this.rainSplashes.frustumCulled = false;
    this.rainSplashStates = [];
    for (let i = 0; i < splashCount; i++) {
      const sx = (Math.random() - 0.5) * 56;
      const sz = 5.2 + Math.random() * 17.0;
      const sy = sz >= 9.35 && sz <= 18.55 ? roadTopY + 0.015 : sidewalkTopY + 0.015;
      this.rainSplashStates.push({
        x: sx,
        y: sy,
        z: sz,
        age: Math.random() * 0.45,
        maxAge: 0.35 + Math.random() * 0.25,
      });
    }
    this.rootGroup.add(this.rainSplashes);
  }

  public update(
    dt: number,
    elapsedSec: number,
    weather: WeatherType,
    rainBlend: number,
    playerPos: THREE.Vector3,
    hallTier: number,
    storageTier: number,
    sidewalkTopY: number,
    roadTopY: number,
  ): void {
    const profile = getWeatherProfile(weather);
    const windMul = profile.windFactor;

    // 1. Update wind-swaying tree canopies
    if (this.canopyVolInst && this.leafCardInst && this.canopyClusters.length > 0) {
      const swayBase = 0.042 * windMul;
      for (let i = 0; i < this.canopyClusters.length; i++) {
        const cl = this.canopyClusters[i];
        const waveA = Math.sin(elapsedSec * 1.45 + cl.phase);
        const waveB = Math.cos(elapsedSec * 1.12 + cl.phase * 0.8);
        const offX = waveA * swayBase;
        const offZ = waveB * swayBase * 0.7;

        _pos.set(cl.baseX + offX, cl.baseY, cl.baseZ + offZ);
        _euler.set(waveB * 0.032 * windMul, cl.rotY, waveA * 0.038 * windMul);
        _quat.setFromEuler(_euler);
        _scale.set(cl.scaleX, cl.scaleY, cl.scaleZ);
        _mat4.compose(_pos, _quat, _scale);
        this.canopyVolInst.setMatrixAt(i, _mat4);

        _scale.set(cl.scaleX * 1.22, cl.scaleY * 1.18, cl.scaleZ * 1.22);
        _mat4.compose(_pos, _quat, _scale);
        this.leafCardInst.setMatrixAt(i, _mat4);
      }
      this.canopyVolInst.instanceMatrix.needsUpdate = true;
      this.leafCardInst.instanceMatrix.needsUpdate = true;
    }

    // 2. Update indoor dust motes
    if (this.dustMotes) {
      const pos = this.dustMotes.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = pos.array as Float32Array;
      const t = elapsedSec * 0.5;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i] += Math.sin(t + i) * dt * 0.032;
        arr[i + 1] += Math.cos(t * 1.25 + i) * dt * 0.018;
        if (arr[i + 1] > 4.55) arr[i + 1] = 0.55;
        if (arr[i + 1] < 0.5) arr[i + 1] = 4.4;
      }
      pos.needsUpdate = true;
    }

    // 3. Update outdoor drifting leaves
    if (this.driftingLeavesInst) {
      for (let i = 0; i < this.leafDriftStates.length; i++) {
        const lf = this.leafDriftStates[i];
        lf.x += lf.vx * windMul * dt;
        lf.y += lf.vy * dt;
        lf.z += (lf.vz + Math.sin(elapsedSec * 2.1 + i) * 0.22) * dt;
        lf.rx += lf.spin * dt;
        lf.ry += lf.spin * 0.7 * dt;
        lf.rz += lf.spin * 0.5 * dt;

        if (lf.y <= sidewalkTopY + 0.02 || lf.x > 46) {
          lf.x = playerPos.x - 18 + (Math.random() - 0.5) * 32;
          lf.y = 3.8 + Math.random() * 2.2;
          lf.z = 5.2 + Math.random() * 16.0;
        }
        _pos.set(lf.x, lf.y, lf.z);
        _euler.set(lf.rx, lf.ry, lf.rz);
        _quat.setFromEuler(_euler);
        _scale.setScalar(lf.scale);
        _mat4.compose(_pos, _quat, _scale);
        this.driftingLeavesInst.setMatrixAt(i, _mat4);
      }
      this.driftingLeavesInst.instanceMatrix.needsUpdate = true;
    }

    // 4. Update rain streaks
    if (this.rainStreaks) {
      const posAttr = this.rainStreaks.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const mat = this.rainStreaks.material as THREE.LineBasicMaterial;
      mat.opacity = rainBlend * 0.65;
      this.rainStreaks.visible = rainBlend > 0.02;

      if (this.rainStreaks.visible) {
        for (let i = 0; i < this.rainDrops.length / 3; i++) {
          let rx = this.rainDrops[i * 3];
          let ry = this.rainDrops[i * 3 + 1];
          let rz = this.rainDrops[i * 3 + 2];
          ry -= dt * 24.0;
          rx += dt * 1.8 * windMul;
          if (ry < 0.02 || isPointUnderStoreCanopyOrRoof(rx, rz, hallTier, storageTier)) {
            ry = 22 + Math.random() * 6;
            rx = playerPos.x + (Math.random() - 0.5) * 70;
            rz = playerPos.z + (Math.random() - 0.5) * 50;
          }
          this.rainDrops[i * 3] = rx;
          this.rainDrops[i * 3 + 1] = ry;
          this.rainDrops[i * 3 + 2] = rz;

          arr[i * 6] = rx;
          arr[i * 6 + 1] = ry;
          arr[i * 6 + 2] = rz;
          arr[i * 6 + 3] = rx - 0.08 * windMul;
          arr[i * 6 + 4] = ry - 0.72;
          arr[i * 6 + 5] = rz;
        }
        posAttr.needsUpdate = true;
      }
    }

    // 5. Update surface rain splash ripples
    if (this.rainSplashes) {
      this.rainSplashes.visible = rainBlend > 0.05;
      if (this.rainSplashes.visible) {
        (this.rainSplashes.material as THREE.MeshBasicMaterial).opacity = rainBlend * 0.45;
        for (let i = 0; i < this.rainSplashStates.length; i++) {
          const sp = this.rainSplashStates[i];
          sp.age += dt;
          if (sp.age >= sp.maxAge) {
            sp.age = 0;
            sp.x = playerPos.x + (Math.random() - 0.5) * 52;
            sp.z = 5.2 + Math.random() * 17.0;
            if (isPointUnderStoreCanopyOrRoof(sp.x, sp.z, hallTier, storageTier)) {
              sp.z = 11.5 + Math.random() * 7.5;
            }
            sp.y = sp.z >= 9.35 && sp.z <= 18.55 ? roadTopY + 0.015 : sidewalkTopY + 0.015;
          }
          const k = sp.age / sp.maxAge;
          const sc = 0.5 + k * 2.1;
          _pos.set(sp.x, sp.y, sp.z);
          _quat.identity();
          _scale.set(sc, 1, sc);
          _mat4.compose(_pos, _quat, _scale);
          this.rainSplashes.setMatrixAt(i, _mat4);
        }
        this.rainSplashes.instanceMatrix.needsUpdate = true;
      }
    }
  }

  public dispose(): void {
    this.moteTexture?.dispose();
    for (const g of this.geometriesToDispose) g.dispose();
    for (const m of this.materialsToDispose) m.dispose();
    this.geometriesToDispose = [];
    this.materialsToDispose = [];
    this.rootGroup.parent?.remove(this.rootGroup);
  }
}
