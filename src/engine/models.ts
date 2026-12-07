import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { getFurnitureById, getProductById } from '../game/catalog';
import { formatINR } from '../game/economy';
import type {
  CheckoutSession,
  CustomerAppearance,
  ProductDef,
  PromoOfferState,
  StaffRoleId,
} from '../game/types';
import { buildRealisticVehicleCore, type VehicleModelVariant } from './vehicleBuilder';
import {
  createBoxProductLabelTexture,
  createBrushedSteelTexture,
  createChalkboardSignTexture,
  createCheckoutLaneSignTexture,
  createClockFaceTexture,
  createConveyorBeltTexture,
  createDeliveryVanLiveryTexture,
  createDesktopOsScreenTexture,
  createEmoteTexture,
  createFacadeTexture,
  createFridgeHeaderTexture,
  createLicensePlateTexture,
  createNeighborStorefrontTexture,
  createProductTexture,
  createShopPosterTexture,
  createStreetSignTexture,
  createWetFloorSignTexture,
  getCachedShelfTextures,
  getContactShadowDiscTexture,
} from './textures';

export function addContactShadow(parent: THREE.Object3D, w: number, d: number, y = 0.006, opacity = 0.34): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({
    map: getContactShadowDiscTexture(),
    transparent: true,
    opacity,
    depthWrite: false,
  });
  const disc = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = y;
  parent.add(disc);
  return disc;
}

const productTemplateCache = new Map<string, THREE.Group>();

function buildProductTemplate(
  product: ProductDef,
  textureCache: Map<string, THREE.CanvasTexture>,
  anisotropy: number,
): THREE.Group {
  let tex = textureCache.get(product.id);
  if (!tex) {
    tex = createProductTexture(product, anisotropy);
    textureCache.set(product.id, tex);
  }

  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    map: tex,
    color: 0xffffff,
    roughness: product.packageShape === 'bottle' || product.packageShape === 'tub' ? 0.24 : 0.56,
    metalness: product.packageShape === 'can' ? 0.58 : 0.06,
  });
  const capMat = new THREE.MeshStandardMaterial({
    color: product.accentColor,
    roughness: 0.28,
    metalness: 0.14,
  });

  if (product.packageShape === 'bottle') {
    const liquidCol = new THREE.Color(product.primaryColor || product.accentColor);
    const liquidMat = new THREE.MeshStandardMaterial({
      color: liquidCol,
      roughness: 0.16,
      metalness: 0.04,
    });
    const liquidCore = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.047, 0.158, 14), liquidMat);
    liquidCore.position.y = 0.084;
    liquidCore.castShadow = true;
    const meniscus = new THREE.Mesh(new THREE.SphereGeometry(0.044, 12, 8), liquidMat);
    meniscus.scale.set(1, 0.36, 1);
    meniscus.position.y = 0.162;

    const bottleShellMat = new THREE.MeshPhysicalMaterial({
      color: '#f8fafc',
      roughness: 0.14,
      metalness: 0.02,
      clearcoat: 0.35,
      clearcoatRoughness: 0.18,
      envMapIntensity: 0.28,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    });
    const outerLower = new THREE.Mesh(new THREE.CylinderGeometry(0.053, 0.055, 0.19, 14), bottleShellMat);
    outerLower.position.y = 0.095;
    outerLower.renderOrder = 2;
    const outerShoulder = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.053, 0.052, 14), bottleShellMat);
    outerShoulder.position.y = 0.215;
    outerShoulder.renderOrder = 2;

    const labelBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0555, 0.0555, 0.112, 16, 1, true),
      bodyMat,
    );
    labelBand.position.y = 0.098;
    labelBand.castShadow = true;

    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 0.012, 12),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.26, metalness: 0.6 }),
    );
    collar.position.y = 0.24;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.023, 0.026, 14), capMat);
    cap.position.y = 0.258;
    cap.castShadow = true;

    group.add(liquidCore, meniscus, outerLower, outerShoulder, labelBand, collar, cap);
  } else if (product.packageShape === 'carton') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.096, 0.205, 0.096), bodyMat);
    body.position.y = 0.104;
    const gable = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.052, 4), capMat);
    gable.rotation.y = Math.PI / 4;
    gable.position.y = 0.232;
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.096, 0.015, 0.015), capMat);
    ridge.position.y = 0.26;
    const spoutBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.016, 0.014, 10),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.32 }),
    );
    spoutBase.position.set(0.02, 0.238, 0.02);
    const spoutCap = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.01, 10), capMat);
    spoutCap.position.set(0.02, 0.248, 0.02);
    group.add(body, gable, ridge, spoutBase, spoutCap);
  } else if (product.packageShape === 'tub') {
    const tub = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.062, 0.122, 16), bodyMat);
    tub.position.y = 0.061;
    const lip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.081, 0.079, 0.012, 16),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.3 }),
    );
    lip.position.y = 0.122;
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.083, 0.083, 0.022, 16), capMat);
    lid.position.y = 0.135;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.079, 0.0055, 6, 16), capMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.126;
    group.add(tub, lip, lid, rim);
  } else if (product.packageShape === 'can') {
    const silverMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.22, metalness: 0.86 });
    const can = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.064, 0.158, 16), bodyMat);
    can.position.y = 0.086;
    const topShoulder = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.064, 0.012, 16), silverMat);
    topShoulder.position.y = 0.171;
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.008, 16), silverMat);
    lid.position.y = 0.179;
    const pullTab = new THREE.Mesh(new THREE.TorusGeometry(0.009, 0.0025, 6, 10), silverMat);
    pullTab.rotation.x = Math.PI / 2;
    pullTab.position.set(0.012, 0.185, 0);
    const baseRim = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.058, 0.012, 16), silverMat);
    baseRim.position.y = 0.006;
    group.add(can, topShoulder, lid, pullTab, baseRim);
  } else if (product.packageShape === 'bag') {
    // Contoured inflated snack foil pouch with crimped top/bottom seals
    const pouchMat = new THREE.MeshStandardMaterial({
      map: tex,
      color: 0xffffff,
      roughness: 0.36,
      metalness: 0.18,
    });
    const pouch = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.092, 6, 12), pouchMat);
    pouch.scale.set(1.38, 1.0, 0.72);
    pouch.position.y = 0.098;
    const crimpMat = new THREE.MeshStandardMaterial({
      color: product.accentColor,
      roughness: 0.32,
      metalness: 0.45,
    });
    const crimpTop = new THREE.Mesh(new THREE.BoxGeometry(0.138, 0.016, 0.014), crimpMat);
    crimpTop.position.y = 0.194;
    const crimpBot = new THREE.Mesh(new THREE.BoxGeometry(0.138, 0.014, 0.018), crimpMat);
    crimpBot.position.y = 0.008;
    group.add(pouch, crimpTop, crimpBot);
  } else {
    const shape = new THREE.Shape();
    const hw = 0.068;
    const hh = 0.082;
    const r = 0.008;
    shape.moveTo(-hw + r, -hh);
    shape.lineTo(hw - r, -hh);
    shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
    shape.lineTo(hw, hh - r);
    shape.quadraticCurveTo(hw, hh, hw - r, hh);
    shape.lineTo(-hw + r, hh);
    shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
    shape.lineTo(-hw, -hh + r);
    shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
    const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.082,
      bevelEnabled: true,
      bevelThickness: 0.005,
      bevelSize: 0.004,
      bevelSegments: 2,
    });
    extrudeGeo.center();
    const box = new THREE.Mesh(extrudeGeo, bodyMat);
    box.position.y = 0.09;
    const seal = new THREE.Mesh(new THREE.BoxGeometry(0.146, 0.014, 0.09), capMat);
    seal.position.y = 0.178;
    const baseTrim = new THREE.Mesh(new THREE.BoxGeometry(0.146, 0.01, 0.09), capMat);
    baseTrim.position.y = 0.005;
    group.add(box, seal, baseTrim);
  }

  group.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      if (child.renderOrder !== 2) {
        child.castShadow = true;
      }
      child.receiveShadow = true;
    }
  });
  return group;
}

export function createProductMesh(
  product: ProductDef,
  textureCache: Map<string, THREE.CanvasTexture>,
  anisotropy: number,
  scale = 1,
): THREE.Group {
  let template = productTemplateCache.get(product.id);
  if (!template) {
    template = buildProductTemplate(product, textureCache, anisotropy);
    productTemplateCache.set(product.id, template);
  }
  const clone = template.clone();
  clone.scale.setScalar(scale);
  return clone;
}

export interface ShelfVisualHandle {
  group: THREE.Group;
  hitboxMesh: THREE.Mesh;
  highlightMesh: THREE.Mesh;
  productSlotsGroup: THREE.Group;
  slotPositions: THREE.Vector3[];
  slotScale: number;
  frameMat: THREE.MeshStandardMaterial;
  deckMat: THREE.MeshStandardMaterial;
  priceCanvas: HTMLCanvasElement;
  priceTex: THREE.CanvasTexture;
  doorPivots?: THREE.Group[];
}

export function createShelfGroup(
  shelfId: string,
  anisotropy: number,
  catalogId = 'furn_shelf_standard',
): ShelfVisualHandle {
  const def = getFurnitureById(catalogId);
  const group = new THREE.Group();
  group.userData.shelfId = shelfId;
  group.userData.fixtureId = shelfId;

  const cachedTex = getCachedShelfTextures(anisotropy);
  const pegTex = cachedTex.peg;
  const steelTex = cachedTex.steel;
  const woodTex = cachedTex.wood;

  const frameMat = new THREE.MeshStandardMaterial({
    color: '#5a6575',
    roughness: 0.38,
    metalness: 0.42,
    envMapIntensity: 0.55,
  });
  const deckMat = new THREE.MeshStandardMaterial({
    map: steelTex.map,
    color: '#d4d8de',
    roughness: 0.42,
    metalness: 0.34,
    envMapIntensity: 0.38,
  });
  const pegMat = new THREE.MeshStandardMaterial({
    map: pegTex.map,
    bumpMap: pegTex.bumpMap,
    bumpScale: 0.015,
    color: '#e8eaed',
    roughness: 0.44,
    metalness: 0.48,
    envMapIntensity: 0.34,
  });
  const railMat = new THREE.MeshStandardMaterial({
    color: '#1a2028',
    roughness: 0.38,
    metalness: 0.38,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    map: steelTex.map,
    color: '#d2d8e0',
    roughness: 0.24,
    metalness: 0.84,
    envMapIntensity: 0.52,
  });

  const slotPositions: THREE.Vector3[] = [];
  let slotScale = 0.92;
  let hitW = def?.width ?? 1.94;
  let hitH = def?.height ?? 1.85;
  let hitD = def?.depth ?? 0.74;

  const priceCanvas = document.createElement('canvas');
  priceCanvas.width = 512;
  priceCanvas.height = 96;
  const priceTex = new THREE.CanvasTexture(priceCanvas);
  priceTex.colorSpace = THREE.SRGBColorSpace;
  priceTex.anisotropy = Math.max(1, anisotropy);
  const doorPivots: THREE.Group[] = [];

  if (def?.kind === 'refrigerator') {
    const isDouble = def.variant === 'double';
    const isUprightFreezer = def.variant === 'upright_freezer';
    const isIsland = def.variant === 'island_freezer';
    const isDairyOpen = def.variant === 'dairy_open';

    if (isIsland) {
      // Open Island Chest Freezer (2.04m x 1.04m)
      hitW = 2.04;
      hitD = 1.04;
      hitH = 1.1;
      const bodyMat = new THREE.MeshStandardMaterial({
        map: steelTex.map,
        color: '#1e293b',
        roughness: 0.38,
        metalness: 0.55,
      });
      const frostyMat = new THREE.MeshStandardMaterial({
        color: '#dbeafe',
        emissive: '#bae6fd',
        emissiveIntensity: 0.28,
        roughness: 0.4,
      });
      const glassGuardMat = new THREE.MeshPhysicalMaterial({
        color: '#c2dae8',
        roughness: 0.08,
        metalness: 0.08,
        clearcoat: 0.35,
        reflectivity: 0.5,
        envMapIntensity: 0.48,
        transparent: true,
        opacity: 0.28,
      });

      const base = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.78, 1.0), bodyMat);
      base.position.y = 0.39;
      base.castShadow = true;
      base.receiveShadow = true;

      // Stainless bumper rail around perimeter
      const bumperF = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.06, 0.04), chromeMat);
      bumperF.position.set(0, 0.74, 0.52);
      const bumperB = bumperF.clone();
      bumperB.position.z = -0.52;

      // Frosty illuminated well floor + divider bars
      const wellDeck = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.04, 0.86), frostyMat);
      wellDeck.position.set(0, 0.79, 0);
      [-0.46, 0, 0.46].forEach((dx) => {
        const div = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.06, 0.84), chromeMat);
        div.position.set(dx, 0.82, 0);
        group.add(div);
      });

      // Glass sneeze-guard rim
      const guardF = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.24, 0.024), glassGuardMat);
      guardF.position.set(0, 0.9, 0.47);
      const guardB = guardF.clone();
      guardB.position.z = -0.47;

      const priceBoard = new THREE.Mesh(
        new THREE.PlaneGeometry(1.5, 0.19),
        new THREE.MeshStandardMaterial({ map: priceTex, roughness: 0.45 }),
      );
      priceBoard.position.set(0, 0.54, 0.505);

      group.add(base, bumperF, bumperB, wellDeck, guardF, guardB, priceBoard);

      // 24 slots: 8 cols x 3 depth rows
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 8; c++) {
          slotPositions.push(new THREE.Vector3(-0.77 + c * 0.22, 0.81, -0.26 + r * 0.26));
        }
      }
      slotScale = 0.86;
    } else if (isDairyOpen) {
      // Open-Front Dairy Air-Curtain Chiller (1.94m x 0.84m x 2.08m)
      const w = 1.94;
      const d = 0.84;
      const h = 2.08;
      hitW = w;
      hitD = d;
      hitH = h;

      const cabinetMat = new THREE.MeshStandardMaterial({
        map: steelTex.map,
        color: '#f1f5f9',
        roughness: 0.34,
        metalness: 0.35,
      });
      const darkTrimMat = new THREE.MeshStandardMaterial({
        color: '#0f172a',
        roughness: 0.35,
        metalness: 0.5,
      });
      const interiorMat = new THREE.MeshStandardMaterial({
        color: '#eff6ff',
        emissive: '#dbeafe',
        emissiveIntensity: 0.36,
        roughness: 0.42,
      });
      const sideGlassMat = new THREE.MeshPhysicalMaterial({
        color: '#c2dae8',
        roughness: 0.08,
        clearcoat: 0.35,
        envMapIntensity: 0.48,
        transparent: true,
        opacity: 0.28,
      });

      const plinth = new THREE.Mesh(new THREE.BoxGeometry(w, 0.34, d), darkTrimMat);
      plinth.position.y = 0.17;
      plinth.castShadow = true;
      const airIntake = new THREE.Mesh(new THREE.BoxGeometry(w - 0.14, 0.06, 0.05), chromeMat);
      airIntake.position.set(0, 0.35, d * 0.46);

      const backWall = new THREE.Mesh(new THREE.BoxGeometry(w, 1.48, 0.08), cabinetMat);
      backWall.position.set(0, 1.08, -d * 0.5 + 0.04);
      const backLiner = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.12, 1.42), interiorMat);
      backLiner.position.set(0, 1.08, -d * 0.5 + 0.085);

      [-w * 0.5 + 0.03, w * 0.5 - 0.03].forEach((sx) => {
        const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.055, 1.48, d * 0.55), cabinetMat);
        cheek.position.set(sx, 1.08, -d * 0.22);
        cheek.castShadow = true;
        const cheekGlass = new THREE.Mesh(new THREE.BoxGeometry(0.025, 1.42, d * 0.42), sideGlassMat);
        cheekGlass.position.set(sx, 1.08, d * 0.25);
        group.add(cheek, cheekGlass);
      });

      const canopyBox = new THREE.Mesh(new THREE.BoxGeometry(w, 0.26, d), darkTrimMat);
      canopyBox.position.set(0, 1.95, 0);
      canopyBox.castShadow = true;
      const canopyTex = createFridgeHeaderTexture(
        'FRESH DAIRY & COLD BAR',
        '#1b3c53',
        '#89b4cf',
        anisotropy,
      );
      const canopySign = new THREE.Mesh(
        new THREE.PlaneGeometry(w - 0.12, 0.18),
        new THREE.MeshBasicMaterial({ map: canopyTex }),
      );
      canopySign.position.set(0, 1.95, d * 0.5 + 0.008);

      const ledValance = new THREE.Mesh(
        new THREE.BoxGeometry(w - 0.14, 0.022, 0.045),
        new THREE.MeshBasicMaterial({ color: '#bae6fd' }),
      );
      ledValance.position.set(0, 1.81, d * 0.42);

      const priceBoard = new THREE.Mesh(
        new THREE.PlaneGeometry(w - 0.18, 0.14),
        new THREE.MeshStandardMaterial({ map: priceTex, roughness: 0.4 }),
      );
      priceBoard.position.set(0, 0.2, d * 0.5 + 0.008);

      [0.44, 0.94, 1.4].forEach((ry) => {
        const deck = new THREE.Mesh(new THREE.BoxGeometry(w - 0.14, 0.03, d - 0.16), chromeMat);
        deck.position.set(0, ry, -0.02);
        const acrylicStop = new THREE.Mesh(new THREE.BoxGeometry(w - 0.16, 0.055, 0.015), sideGlassMat);
        acrylicStop.position.set(0, ry + 0.035, d * 0.39);
        group.add(deck, acrylicStop);
      });

      group.add(plinth, airIntake, backWall, backLiner, canopyBox, canopySign, ledValance, priceBoard);

      // 28 slots across 2 main eye-level tiers + lower well
      const cols = 7;
      const xSpan = 1.54;
      for (const ty of [0.46, 0.96, 1.42]) {
        const rows = ty < 0.6 ? 1 : 2;
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const x = -xSpan * 0.5 + (c / (cols - 1)) * xSpan;
            slotPositions.push(new THREE.Vector3(x, ty, 0.12 - r * 0.22));
          }
        }
      }
      slotScale = 0.88;
    } else {
      // Single or Double Glass-Door Upright Chiller (with hinged clearcoat doors)
      const w = isDouble ? 1.94 : 1.04;
      const d = 0.84;
      const h = 2.1;
      hitW = w;
      hitD = d;
      hitH = h;

      const cabinetMat = new THREE.MeshStandardMaterial({
        map: steelTex.map,
        color: isUprightFreezer ? '#0f172a' : '#1e293b',
        roughness: 0.34,
        metalness: 0.58,
      });
      const interiorMat = new THREE.MeshStandardMaterial({
        color: isUprightFreezer ? '#e0f7ff' : '#f0f9ff',
        emissive: isUprightFreezer ? '#bae6fd' : '#e0f2fe',
        emissiveIntensity: isUprightFreezer ? 0.52 : 0.42,
        roughness: 0.42,
      });
      const glassDoorMat = new THREE.MeshStandardMaterial({
        color: isUprightFreezer ? '#b8dce8' : '#c2dae8',
        roughness: isUprightFreezer ? 0.12 : 0.07,
        metalness: 0.16,
        transparent: true,
        opacity: isUprightFreezer ? 0.24 : 0.19,
        depthWrite: false,
        envMapIntensity: 0.52,
      });

      // Lower compressor housing + louvered vent grille
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(w, 0.34, d), cabinetMat);
      plinth.position.y = 0.17;
      plinth.castShadow = true;
      const ventGrille = new THREE.Mesh(
        new THREE.BoxGeometry(w - 0.14, 0.18, 0.02),
        new THREE.MeshStandardMaterial({ color: '#090d12', roughness: 0.7 }),
      );
      ventGrille.position.set(0, 0.16, d * 0.5 + 0.005);

      // Back & side insulated cabinet walls + glowing cool-white interior back liner
      const backWall = new THREE.Mesh(new THREE.BoxGeometry(w, 1.48, 0.07), cabinetMat);
      backWall.position.set(0, 1.08, -d * 0.5 + 0.035);
      const backLiner = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.1, 1.42), interiorMat);
      backLiner.position.set(0, 1.08, -d * 0.5 + 0.075);

      [-w * 0.5 + 0.035, w * 0.5 - 0.035].forEach((sx) => {
        const side = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.48, d), cabinetMat);
        side.position.set(sx, 1.08, 0);
        side.castShadow = true;
        group.add(side);
      });

      // Illuminated top header canopy
      const canopyBox = new THREE.Mesh(new THREE.BoxGeometry(w, 0.28, d), cabinetMat);
      canopyBox.position.set(0, 1.96, 0);
      canopyBox.castShadow = true;
      const canopyTex = createFridgeHeaderTexture(
        isUprightFreezer
          ? 'DEEP FREEZER · -18°C'
          : isDouble
            ? 'COLD DRINKS & DAIRY · 03°C'
            : 'CHILLED FRESH · 04°C',
        isUprightFreezer ? '#0c2738' : '#18374d',
        isUprightFreezer ? '#7bb8cc' : '#73a6c4',
        anisotropy,
      );
      const canopySign = new THREE.Mesh(
        new THREE.PlaneGeometry(w - 0.08, 0.2),
        new THREE.MeshBasicMaterial({ map: canopyTex }),
      );
      canopySign.position.set(0, 1.96, d * 0.5 + 0.008);

      // Dynamic product price strip below doors
      const priceBoard = new THREE.Mesh(
        new THREE.PlaneGeometry(w - 0.12, 0.13),
        new THREE.MeshStandardMaterial({ map: priceTex, roughness: 0.4 }),
      );
      priceBoard.position.set(0, 0.3, d * 0.5 + 0.016);

      // Interior LED light bars + 3 chrome wire shelves
      const ledBar = new THREE.Mesh(
        new THREE.BoxGeometry(w - 0.16, 0.025, 0.04),
        new THREE.MeshBasicMaterial({ color: isUprightFreezer ? '#cffafe' : '#e0f2fe' }),
      );
      ledBar.position.set(0, 1.79, 0.22);

      const rackYs = [0.42, 0.94, 1.42];
      rackYs.forEach((ry, idx) => {
        const rack = new THREE.Mesh(
          new THREE.BoxGeometry(w - 0.14, idx === 0 ? 0.05 : 0.028, d - 0.16),
          chromeMat,
        );
        rack.position.set(0, ry, -0.02);
        const rackTag = new THREE.Mesh(
          new THREE.PlaneGeometry(w - 0.22, 0.026),
          new THREE.MeshStandardMaterial({ map: cachedTex.barcodeStrip, roughness: 0.4 }),
        );
        rackTag.position.set(0, ry - 0.004, (d - 0.16) * 0.5 - 0.015);
        group.add(rack, rackTag);
      });

      // Hinged glass door(s) with aluminum perimeter stiles & vertical handle
      const doorCount = isDouble ? 2 : 1;
      const doorW = (w - 0.14) / doorCount;
      for (let dIdx = 0; dIdx < doorCount; dIdx++) {
        const isLeftDoor = dIdx === 0;
        const hingeX = isDouble
          ? isLeftDoor
            ? -doorW
            : doorW
          : -doorW * 0.5;
        const doorCenterOffset = isDouble
          ? isLeftDoor
            ? doorW * 0.5
            : -doorW * 0.5
          : doorW * 0.5;

        const doorPivot = new THREE.Group();
        doorPivot.position.set(hingeX, 1.08, d * 0.5 - 0.02);
        doorPivot.userData.isLeftHinge = !isDouble || isLeftDoor;

        const pane = new THREE.Mesh(new THREE.BoxGeometry(doorW - 0.07, 1.38, 0.02), glassDoorMat);
        pane.position.set(doorCenterOffset, 0, 0);
        const frameTop = new THREE.Mesh(new THREE.BoxGeometry(doorW - 0.02, 0.036, 0.04), chromeMat);
        frameTop.position.set(doorCenterOffset, 0.7, 0);
        const frameBot = frameTop.clone();
        frameBot.position.y = -0.7;
        const stileL = new THREE.Mesh(new THREE.BoxGeometry(0.032, 1.42, 0.04), chromeMat);
        stileL.position.set(doorCenterOffset - (doorW - 0.05) * 0.5, 0, 0);
        const stileR = stileL.clone();
        stileR.position.x = doorCenterOffset + (doorW - 0.05) * 0.5;

        const handleX = doorCenterOffset + (isDouble ? (isLeftDoor ? doorW * 0.36 : -doorW * 0.36) : doorW * 0.36);
        const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.44, 8), chromeMat);
        handle.position.set(handleX, 0, 0.042);

        doorPivot.add(pane, frameTop, frameBot, stileL, stileR, handle);
        doorPivots.push(doorPivot);
        group.add(doorPivot);
      }

      if (isDouble) {
        const centerMullion = new THREE.Mesh(new THREE.BoxGeometry(0.055, 1.48, 0.06), cabinetMat);
        centerMullion.position.set(0, 1.08, d * 0.5 - 0.02);
        group.add(centerMullion);
      }

      group.add(plinth, ventGrille, backWall, backLiner, canopyBox, canopySign, priceBoard, ledBar);

      const cols = isDouble ? 8 : 4;
      const xSpan = isDouble ? 1.56 : 0.72;
      const activeTiers = [0.96, 1.44];
      for (const ty of activeTiers) {
        for (let r = 0; r < 2; r++) {
          for (let c = 0; c < cols; c++) {
            const x = -xSpan * 0.5 + (c / (cols - 1)) * xSpan;
            slotPositions.push(new THREE.Vector3(x, ty, 0.14 - r * 0.24));
          }
        }
      }
      slotScale = 0.88;
    }
  } else if (def?.kind === 'table') {
    if (def.variant === 'bakery_glass') {
      // Curved Glass Bakery Showcase Case (1.64m x 0.86m x 1.24m)
      const w = 1.64;
      const d = 0.86;
      hitW = w;
      hitD = d;
      hitH = 1.24;

      const oakMat = new THREE.MeshStandardMaterial({
        map: woodTex.map,
        bumpMap: woodTex.bumpMap,
        bumpScale: 0.012,
        color: '#f5e6d3',
        roughness: 0.48,
      });
      const brassMat = new THREE.MeshStandardMaterial({
        color: '#d97706',
        roughness: 0.28,
        metalness: 0.75,
      });
      const glassCaseMat = new THREE.MeshPhysicalMaterial({
        color: '#fffbeb',
        roughness: 0.12,
        clearcoat: 0.3,
        envMapIntensity: 0.25,
        transparent: true,
        opacity: 0.24,
      });

      const base = new THREE.Mesh(new THREE.BoxGeometry(w, 0.68, d), oakMat);
      base.position.y = 0.34;
      base.castShadow = true;
      base.receiveShadow = true;

      const stoneTop = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.04, 0.04, d + 0.04),
        new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.22 }),
      );
      stoneTop.position.y = 0.7;

      const upperTray = new THREE.Mesh(new THREE.BoxGeometry(w - 0.16, 0.025, d * 0.54), brassMat);
      upperTray.position.set(0, 0.96, -0.08);

      const glassFront = new THREE.Mesh(new THREE.BoxGeometry(w - 0.04, 0.5, 0.024), glassCaseMat);
      glassFront.position.set(0, 0.96, d * 0.42);
      glassFront.rotation.x = -0.18;
      const glassTop = new THREE.Mesh(new THREE.BoxGeometry(w - 0.04, 0.024, d * 0.78), glassCaseMat);
      glassTop.position.set(0, 1.22, -0.02);
      [-w * 0.5 + 0.03, w * 0.5 - 0.03].forEach((sx) => {
        const sideG = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.5, d * 0.88), glassCaseMat);
        sideG.position.set(sx, 0.96, 0);
        const cornerPost = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.54, 0.036), brassMat);
        cornerPost.position.set(sx, 0.96, d * 0.44);
        group.add(sideG, cornerPost);
      });

      const warmLightBar = new THREE.Mesh(
        new THREE.BoxGeometry(w - 0.2, 0.02, 0.035),
        new THREE.MeshBasicMaterial({ color: '#fef3c7' }),
      );
      warmLightBar.position.set(0, 1.19, 0.18);

      const priceBoard = new THREE.Mesh(
        new THREE.PlaneGeometry(w - 0.26, 0.18),
        new THREE.MeshStandardMaterial({ map: priceTex, roughness: 0.45 }),
      );
      priceBoard.position.set(0, 0.48, d * 0.5 + 0.008);

      group.add(base, stoneTop, upperTray, glassFront, glassTop, warmLightBar, priceBoard);

      for (let tierIdx = 0; tierIdx < 2; tierIdx++) {
        const ty = tierIdx === 0 ? 0.725 : 0.98;
        for (let r = 0; r < 2; r++) {
          for (let c = 0; c < 4; c++) {
            slotPositions.push(new THREE.Vector3(-0.48 + c * 0.32, ty, 0.06 - r * 0.22));
          }
        }
      }
      slotScale = 0.85;
    } else {
      const isPromo = def.variant === 'promo';
      const w = isPromo ? 1.24 : 1.54;
      const d = isPromo ? 1.24 : 0.94;
      hitW = w;
      hitD = d;
      hitH = 1.0;

      const butcherMat = new THREE.MeshStandardMaterial({
        map: woodTex.map,
        bumpMap: woodTex.bumpMap,
        bumpScale: 0.015,
        color: '#ffffff',
        roughness: 0.45,
        metalness: 0.06,
      });
      const legMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.35, metalness: 0.65 });

      const top = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, d), butcherMat);
      top.position.y = 0.82;
      top.castShadow = true;
      top.receiveShadow = true;

      const lowerShelf = new THREE.Mesh(new THREE.BoxGeometry(w - 0.14, 0.04, d - 0.14), butcherMat);
      lowerShelf.position.y = 0.24;
      lowerShelf.receiveShadow = true;

      [
        [-w * 0.5 + 0.09, -d * 0.5 + 0.09],
        [w * 0.5 - 0.09, -d * 0.5 + 0.09],
        [-w * 0.5 + 0.09, d * 0.5 - 0.09],
        [w * 0.5 - 0.09, d * 0.5 - 0.09],
      ].forEach(([lx, lz]) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.8, 0.055), legMat);
        leg.position.set(lx, 0.4, lz);
        leg.castShadow = true;
        group.add(leg);
      });

      if (isPromo) {
        const riser = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.14, 0.68), butcherMat);
        riser.position.set(0, 0.92, 0);
        group.add(riser);
      }

      const priceBoard = new THREE.Mesh(
        new THREE.PlaneGeometry(w - 0.24, 0.18),
        new THREE.MeshStandardMaterial({ map: priceTex, roughness: 0.48 }),
      );
      priceBoard.position.set(0, 0.66, d * 0.5 + 0.005);

      group.add(top, lowerShelf, priceBoard);

      const cols = 4;
      const rows = isPromo ? 3 : 4;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const px = -((cols - 1) * 0.28) * 0.5 + c * 0.28;
          const pz = -((rows - 1) * 0.22) * 0.5 + r * 0.22;
          const py = isPromo && Math.abs(px) < 0.3 && Math.abs(pz) < 0.3 ? 0.99 : 0.85;
          slotPositions.push(new THREE.Vector3(px, py, pz));
        }
      }
      slotScale = 0.9;
    }
  } else if (def?.variant === 'double_gondola') {
    // Sleek Modern Commercial Double-Sided Gondola (2.20m x 1.12m x 1.90m, 36 items back-to-back)
    const w = 2.2;
    const d = 1.12;
    const h = 1.9;
    hitW = w;
    hitD = d;
    hitH = h;

    const endPanelMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.42,
      metalness: 0.38,
    });
    const matteBackMat = new THREE.MeshStandardMaterial({
      color: '#f1f5f9',
      roughness: 0.62,
      metalness: 0.08,
    });
    const shelfDeckMat = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      roughness: 0.44,
      metalness: 0.14,
    });
    const kickplateMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.54,
      metalness: 0.35,
    });

    // Solid center divider spine + matte vertical slat channels
    const centerSpine = new THREE.Mesh(new THREE.BoxGeometry(w - 0.06, h - 0.12, 0.055), matteBackMat);
    centerSpine.position.set(0, h * 0.5 + 0.02, 0);
    centerSpine.castShadow = true;
    centerSpine.receiveShadow = true;
    group.add(centerSpine);

    // Contoured solid end-cap side panels with top cap trim
    [-w * 0.5 + 0.024, w * 0.5 - 0.024].forEach((px) => {
      const endLower = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.72, d - 0.04), endPanelMat);
      endLower.position.set(px, 0.36, 0);
      endLower.castShadow = true;
      endLower.receiveShadow = true;
      const endMid = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.58, d * 0.78), endPanelMat);
      endMid.position.set(px, 1.01, 0);
      endMid.castShadow = true;
      const endUpper = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.56, d * 0.58), endPanelMat);
      endUpper.position.set(px, 1.58, 0);
      endUpper.castShadow = true;
      group.add(endLower, endMid, endUpper);
    });

    // Top crown header cap + recessed dark kickplate + base platform
    const topCap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, 0.055, d * 0.58), endPanelMat);
    topCap.position.set(0, h - 0.028, 0);
    const kickplate = new THREE.Mesh(new THREE.BoxGeometry(w - 0.04, 0.11, d - 0.08), kickplateMat);
    kickplate.position.set(0, 0.055, 0);
    const basePlinth = new THREE.Mesh(new THREE.BoxGeometry(w - 0.02, 0.12, d - 0.02), shelfDeckMat);
    basePlinth.position.set(0, 0.16, 0);
    basePlinth.castShadow = true;
    basePlinth.receiveShadow = true;
    group.add(topCap, kickplate, basePlinth);

    const tierYs = [0.66, 1.18, 1.66];
    const sideDepth = d * 0.42;
    tierYs.forEach((y, idx) => {
      [-1, 1].forEach((dir) => {
        const tierD = idx === 2 ? sideDepth * 0.78 : sideDepth;
        const shelfDeck = new THREE.Mesh(new THREE.BoxGeometry(w - 0.08, 0.036, tierD), shelfDeckMat);
        shelfDeck.position.set(0, y, dir * (tierD * 0.5 + 0.03));
        shelfDeck.castShadow = true;
        shelfDeck.receiveShadow = true;
        group.add(shelfDeck);

        if (idx < 2) {
          const frontEdgeZ = dir * (tierD + 0.035);
          const rail = new THREE.Mesh(new THREE.BoxGeometry(w - 0.08, 0.04, 0.024), railMat);
          rail.position.set(0, y, frontEdgeZ);
          rail.rotation.x = dir * -0.24;
          const strip = new THREE.Mesh(
            new THREE.PlaneGeometry(w - 0.16, 0.028),
            new THREE.MeshStandardMaterial({ map: cachedTex.barcodeStrip, roughness: 0.4 }),
          );
          strip.position.set(0, y + 0.004, frontEdgeZ + dir * 0.015);
          strip.rotation.y = dir < 0 ? Math.PI : 0;
          strip.rotation.x = dir * -0.24;
          group.add(rail, strip);
        }
      });
    });

    const priceBoardF = new THREE.Mesh(
      new THREE.PlaneGeometry(w - 0.28, 0.19),
      new THREE.MeshStandardMaterial({ map: priceTex, roughness: 0.45 }),
    );
    priceBoardF.position.set(0, h - 0.14, d * 0.29 + 0.01);
    const priceBoardB = priceBoardF.clone();
    priceBoardB.rotation.y = Math.PI;
    priceBoardB.position.z = -(d * 0.29 + 0.01);
    group.add(priceBoardF, priceBoardB);

    // 36 slots: 2 sides * 3 tiers * 6 cols
    const xSpan = w - 0.36;
    for (const dir of [1, -1]) {
      for (const ty of [0.24, 0.68, 1.2]) {
        for (let c = 0; c < 6; c++) {
          const x = -xSpan * 0.5 + (c / 5) * xSpan;
          slotPositions.push(new THREE.Vector3(x, ty, dir * 0.28));
        }
      }
    }
    slotScale = 0.88;
  } else if (def?.variant === 'warehouse_rack') {
    // Heavy-Duty Warehouse Pallet Rack (2.20m x 0.84m x 2.16m, 36 slots)
    const w = 2.2;
    const d = 0.84;
    const h = 2.16;
    hitW = w;
    hitD = d;
    hitH = h;

    const beamMat = new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.38, metalness: 0.35 });
    const steelPostMat = new THREE.MeshStandardMaterial({ color: '#1e3a8a', roughness: 0.42, metalness: 0.55 });
    const wireDeckMat = new THREE.MeshStandardMaterial({
      map: pegTex.map,
      color: '#cbd5e1',
      roughness: 0.42,
      metalness: 0.65,
    });

    [-w * 0.48, w * 0.48].forEach((px) => {
      [-d * 0.44, d * 0.44].forEach((pz) => {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.068, h, 0.068), steelPostMat);
        post.position.set(px, h * 0.5, pz);
        post.castShadow = true;
        group.add(post);
      });
      // Diagonal brace
      const brace = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.9, 0.025), steelPostMat);
      brace.position.set(px, 0.85, 0);
      brace.rotation.x = 0.72;
      group.add(brace);
    });

    const tierYs = [0.2, 0.84, 1.48, 2.08];
    tierYs.forEach((y, idx) => {
      [-d * 0.44, d * 0.44].forEach((bz) => {
        const beam = new THREE.Mesh(new THREE.BoxGeometry(w - 0.04, 0.075, 0.036), beamMat);
        beam.position.set(0, y, bz);
        beam.castShadow = true;
        group.add(beam);
      });
      const wireDeck = new THREE.Mesh(new THREE.BoxGeometry(w - 0.1, 0.03, d - 0.08), wireDeckMat);
      wireDeck.position.set(0, y + 0.025, 0);
      wireDeck.receiveShadow = true;
      group.add(wireDeck);
      if (idx === 3) {
        const header = new THREE.Mesh(
          new THREE.PlaneGeometry(w - 0.28, 0.18),
          new THREE.MeshStandardMaterial({ map: priceTex, roughness: 0.45 }),
        );
        header.position.set(0, y - 0.01, d * 0.47);
        group.add(header);
      }
    });

    const xSpan = w - 0.36;
    for (const ty of [0.24, 0.88, 1.52]) {
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 6; c++) {
          const x = -xSpan * 0.5 + (c / 5) * xSpan;
          slotPositions.push(new THREE.Vector3(x, ty, 0.16 - r * 0.3));
        }
      }
    }
    slotScale = 0.9;
  } else {
    // Modern Commercial Retail Gondola / Artisanal Oak / Architectural Wall Rack
    const isWide = def?.variant === 'wide';
    const isEndcap = def?.variant === 'endcap';
    const isOak = def?.variant === 'oak_bakery';
    const isWall = def?.variant === 'wall_rack';

    const w = isWide ? 2.55 : isEndcap ? 1.24 : isWall ? 1.84 : 1.94;
    const h = isWide ? 2.08 : isEndcap ? 1.68 : isWall ? 2.1 : 1.85;
    const d = isWide ? 0.76 : isEndcap ? 0.68 : isWall ? 0.56 : 0.72;
    hitW = w;
    hitH = h;
    hitD = d;

    const activeSideMat = isOak
      ? new THREE.MeshStandardMaterial({ map: woodTex.map, color: '#d8b48c', roughness: 0.5 })
      : new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.42, metalness: 0.36 });
    const activeBackMat = isOak
      ? new THREE.MeshStandardMaterial({ map: woodTex.map, color: '#ebd2b7', roughness: 0.52 })
      : new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.64, metalness: 0.08 });
    const activeDeckMat = isOak
      ? new THREE.MeshStandardMaterial({ map: woodTex.map, color: '#f3dec4', roughness: 0.48 })
      : new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.42, metalness: 0.14 });
    const activeRailMat = isOak
      ? new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.28, metalness: 0.75 })
      : railMat;

    // Solid matte back panel
    const backPanel = new THREE.Mesh(
      new THREE.BoxGeometry(w - 0.04, h - 0.08, 0.042),
      activeBackMat,
    );
    backPanel.position.set(0, h * 0.5 + 0.02, -d * 0.44);
    backPanel.castShadow = true;
    backPanel.receiveShadow = true;
    group.add(backPanel);

    // Contoured solid finished side/end panels (eliminates wireframe-box rack silhouette)
    [-w * 0.5 + 0.022, w * 0.5 - 0.022].forEach((sx) => {
      const lowerSide = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.68, d - 0.02), activeSideMat);
      lowerSide.position.set(sx, 0.34, 0);
      lowerSide.castShadow = true;
      lowerSide.receiveShadow = true;
      const midSide = new THREE.Mesh(new THREE.BoxGeometry(0.044, h - 0.96, d * 0.78), activeSideMat);
      midSide.position.set(sx, 0.68 + (h - 0.96) * 0.5, -d * 0.08);
      midSide.castShadow = true;
      const topSide = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.3, d * 0.58), activeSideMat);
      topSide.position.set(sx, h - 0.15, -d * 0.18);
      topSide.castShadow = true;
      group.add(lowerSide, midSide, topSide);
    });

    if (isWide) {
      const midPost = new THREE.Mesh(new THREE.BoxGeometry(0.05, h - 0.12, 0.05), activeSideMat);
      midPost.position.set(0, h * 0.5, -d * 0.41);
      group.add(midPost);
    }

    if (isWall) {
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(w, 0.16, d), activeSideMat);
      canopy.position.set(0, h - 0.08, 0);
      const glowBar = new THREE.Mesh(
        new THREE.BoxGeometry(w - 0.14, 0.018, 0.04),
        new THREE.MeshBasicMaterial({ color: '#fef3c7' }),
      );
      glowBar.position.set(0, h - 0.165, d * 0.34);
      group.add(canopy, glowBar);
    } else {
      const topFascia = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, d * 0.56), activeSideMat);
      topFascia.position.set(0, h - 0.07, -d * 0.19);
      topFascia.castShadow = true;
      group.add(topFascia);
    }

    const darkKickplateMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      roughness: 0.58,
      metalness: 0.35,
    });
    const kickplate = new THREE.Mesh(new THREE.BoxGeometry(w - 0.06, 0.095, d - 0.08), darkKickplateMat);
    kickplate.position.set(0, 0.047, 0);
    kickplate.castShadow = true;
    group.add(kickplate);

    const productTierYs = isWide ? [0.64, 1.14, 1.64] : isEndcap ? [0.66, 1.16] : [0.76, 1.3];
    const allDecks = [0.16, ...productTierYs];

    allDecks.forEach((y, idx) => {
      const isBase = idx === 0;
      const deckDepth = isBase ? d - 0.04 : d * 0.84;
      const deckZ = isBase ? 0 : -d * 0.06;
      const deck = new THREE.Mesh(
        new THREE.BoxGeometry(w - 0.08, isBase ? 0.13 : 0.036, deckDepth),
        activeDeckMat,
      );
      deck.position.set(0, y, deckZ);
      deck.castShadow = true;
      deck.receiveShadow = true;
      group.add(deck);

      if (idx > 0) {
        // Angled front price-tag & barcode channel tilted gently upward for shopper readability
        const railZ = deckZ + deckDepth * 0.5 + 0.008;
        const priceRail = new THREE.Mesh(new THREE.BoxGeometry(w - 0.08, 0.042, 0.024), activeRailMat);
        priceRail.position.set(0, y, railZ);
        priceRail.rotation.x = -0.26;
        group.add(priceRail);

        const strip = new THREE.Mesh(
          new THREE.PlaneGeometry(w - 0.16, 0.03),
          new THREE.MeshStandardMaterial({ map: cachedTex.barcodeStrip, roughness: 0.42 }),
        );
        strip.position.set(0, y + 0.004, railZ + 0.014);
        strip.rotation.x = -0.26;
        group.add(strip);
      }
    });

    const priceBoard = new THREE.Mesh(
      new THREE.PlaneGeometry(w - 0.22, 0.2),
      new THREE.MeshStandardMaterial({ map: priceTex, roughness: 0.45 }),
    );
    priceBoard.position.set(0, h - 0.16, d * 0.09 + 0.015);
    group.add(priceBoard);

    const cols = isEndcap ? 4 : 6;
    const xSpan = w - 0.42;
    for (const ty of productTierYs) {
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < cols; c++) {
          const x = -xSpan * 0.5 + (c / Math.max(1, cols - 1)) * xSpan;
          slotPositions.push(new THREE.Vector3(x, ty + 0.02, 0.14 - r * 0.22));
        }
      }
    }
    slotScale = isWide ? 0.88 : 0.92;
  }

  // Placement highlight volume (green glow when holding compatible box)
  const highlightMesh = new THREE.Mesh(
    new THREE.BoxGeometry(hitW - 0.06, hitH * 0.62, hitD - 0.06),
    new THREE.MeshBasicMaterial({
      color: '#22c55e',
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    }),
  );
  highlightMesh.position.set(0, hitH * 0.56, 0.02);
  highlightMesh.visible = false;
  group.add(highlightMesh);
  addContactShadow(group, hitW * 1.16, hitD * 1.24, 0.005, 0.32);

  // Simplified raycast proxy on layer 1
  const hitboxMesh = new THREE.Mesh(
    new THREE.BoxGeometry(hitW + 0.08, hitH + 0.08, hitD + 0.08),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitboxMesh.position.set(0, hitH * 0.5, 0);
  hitboxMesh.userData = { interactType: 'shelf', fixtureId: shelfId, shelfId, catalogId };
  hitboxMesh.layers.set(1);
  group.add(hitboxMesh);

  const productSlotsGroup = new THREE.Group();
  group.add(productSlotsGroup);

  return {
    group,
    hitboxMesh,
    highlightMesh,
    productSlotsGroup,
    slotPositions,
    slotScale,
    frameMat,
    deckMat,
    priceCanvas,
    priceTex,
    doorPivots,
  };
}

export function updateShelfHeaderCanvas(
  handle: ShelfVisualHandle,
  product: ProductDef | undefined,
  quantity: number,
  capacity: number,
  overridePricePaise?: number,
): void {
  const ctx = handle.priceCanvas.getContext('2d')!;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 512, 96);
  ctx.strokeStyle = product ? product.accentColor : '#475569';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 504, 88);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 28px Outfit, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(product ? product.name : 'EMPTY DISPLAY', 22, 34);

  const displayPrice = overridePricePaise ?? product?.sellPricePaise ?? 0;
  ctx.fillStyle = product ? '#4ade80' : '#94a3b8';
  ctx.font = 'bold 26px JetBrains Mono, monospace';
  ctx.fillText(
    product ? `${formatINR(displayPrice)}  ·  STOCK ${quantity}/${capacity}` : 'RESTOCK WITH ANY BOX',
    22,
    68,
  );
  handle.priceTex.needsUpdate = true;
}

export interface CheckoutVisualHandle {
  group: THREE.Group;
  bodyMat: THREE.MeshStandardMaterial;
  trimMat: THREE.MeshStandardMaterial;
  monitorCanvas: HTMLCanvasElement;
  monitorTex: THREE.CanvasTexture;
  customerDisplayCanvas: HTMLCanvasElement;
  customerDisplayTex: THREE.CanvasTexture;
  cardTerminalCanvas: HTMLCanvasElement;
  cardTerminalTex: THREE.CanvasTexture;
  insertedCardMesh: THREE.Group;
  keypadButtons: THREE.Mesh[];
  cashSlotMeshes: THREE.Mesh[];
  cashResetMesh: THREE.Mesh;
  beltTex?: THREE.CanvasTexture;
  beltBumpTex?: THREE.CanvasTexture;
  scannerLaser: THREE.Mesh;
  scannerLaserMat: THREE.MeshBasicMaterial;
  cashDrawerMesh: THREE.Group;
  cardTerminalMesh: THREE.Mesh;
  conveyorItemsGroup: THREE.Group;
  registerHitbox: THREE.Mesh;
  lWingHitbox?: THREE.Mesh;
  cardTerminalHitbox: THREE.Mesh;
  cashDrawerHitbox: THREE.Mesh;
}

const keypadLabelCache = new Map<string, THREE.CanvasTexture>();
function getKeypadLabelTexture(label: string, bgHex: string, fgHex: string): THREE.CanvasTexture {
  const key = `${label}|${bgHex}|${fgHex}`;
  const cached = keypadLabelCache.get(key);
  if (cached) return cached;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, 64, 64);
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 60, 60);
    ctx.fillStyle = fgHex;
    ctx.font = label.length > 1 ? '900 18px JetBrains Mono, sans-serif' : '900 30px JetBrains Mono, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 32, 34);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  keypadLabelCache.set(key, tex);
  return tex;
}

const rupeeLabelCache = new Map<string, THREE.CanvasTexture>();
export function getRupeeDenomTexture(label: string, bgHex: string, accentHex: string): THREE.CanvasTexture {
  const key = `${label}|${bgHex}|${accentHex}`;
  const cached = rupeeLabelCache.get(key);
  if (cached) return cached;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 192;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, 128, 192);
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, 116, 180);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(14, 14, 100, 164);
    ctx.fillStyle = '#0f172a';
    ctx.font = '900 28px JetBrains Mono, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 64, 96);
    ctx.font = '800 13px Plus Jakarta Sans, sans-serif';
    ctx.fillText('INR', 64, 134);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  rupeeLabelCache.set(key, tex);
  return tex;
}

export function createCheckoutGroup(
  anisotropy: number,
  checkoutId = 'checkout-1',
  variant: 'classic' | 'express' | 'self_checkout' = 'classic',
  laneNum = 1,
): CheckoutVisualHandle {
  const group = new THREE.Group();
  const isSelf = variant === 'self_checkout';
  const isExpress = variant === 'express' || isSelf;
  const counterW = isSelf ? 1.24 : isExpress ? 1.56 : 2.35;
  const counterD = isSelf ? 0.8 : isExpress ? 0.8 : 0.86;
  const beltW = isSelf ? 0.45 : isExpress ? 0.86 : 1.52;

  const steelTex = createBrushedSteelTexture(anisotropy, '#cbd5e1');
  const bodyMat = new THREE.MeshStandardMaterial({
    color: '#d8dee8',
    roughness: 0.42,
    metalness: 0.22,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: '#334155',
    roughness: 0.34,
    metalness: 0.5,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    map: steelTex.map,
    bumpMap: steelTex.bumpMap,
    bumpScale: 0.008,
    color: '#e2e8f0',
    roughness: 0.25,
    metalness: 0.78,
  });

  const beltTextures = isSelf ? null : createConveyorBeltTexture(anisotropy);
  const beltMat = isSelf
    ? new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.35, metalness: 0.65 })
    : new THREE.MeshStandardMaterial({
        map: beltTextures!.map,
        bumpMap: beltTextures!.bumpMap,
        bumpScale: 0.014,
        color: '#ffffff',
        roughness: 0.84,
        metalness: 0.06,
      });

  const mainBody = new THREE.Mesh(new THREE.BoxGeometry(counterW, 0.9, counterD), bodyMat);
  mainBody.position.set(0, 0.45, 0);
  mainBody.castShadow = true;
  mainBody.receiveShadow = true;

  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(counterW - 0.06, 0.09, counterD - 0.06),
    new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.6 }),
  );
  plinth.position.set(0, 0.045, 0);

  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(counterW + 0.04, 0.05, counterD + 0.04), trimMat);
  counterTop.position.set(0, 0.925, 0);
  counterTop.castShadow = true;
  counterTop.receiveShadow = true;

  for (let s = -counterW * 0.42; s <= counterW * 0.42; s += 0.25) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.72, 0.018), trimMat);
    slat.position.set(s, 0.48, counterD * 0.5 + 0.006);
    group.add(slat);
  }
  const bumperRail = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, counterW - 0.08, 10), chromeMat);
  bumperRail.rotation.z = Math.PI / 2;
  bumperRail.position.set(0, 0.17, counterD * 0.5 + 0.032);
  group.add(plinth, bumperRail);

  // Perpendicular L-shaped Return Wing on Bagging end (-X extending toward -Z)
  let lWingHitbox: THREE.Mesh | undefined;
  if (!isSelf) {
    const lWingW = 0.66;
    const lWingD = 0.96;
    const lWingX = -counterW * 0.5 + lWingW * 0.5;
    const lWingZ = -counterD * 0.5 - lWingD * 0.5 + 0.02;

    const lBody = new THREE.Mesh(new THREE.BoxGeometry(lWingW, 0.9, lWingD), bodyMat);
    lBody.position.set(lWingX, 0.45, lWingZ);
    lBody.castShadow = true;
    lBody.receiveShadow = true;

    const lPlinth = new THREE.Mesh(
      new THREE.BoxGeometry(lWingW - 0.05, 0.09, lWingD - 0.04),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.6 }),
    );
    lPlinth.position.set(lWingX, 0.045, lWingZ);

    const lTop = new THREE.Mesh(new THREE.BoxGeometry(lWingW + 0.04, 0.05, lWingD + 0.02), trimMat);
    lTop.position.set(lWingX, 0.925, lWingZ);
    lTop.castShadow = true;
    lTop.receiveShadow = true;

    const lOuterBumper = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, lWingD - 0.06, 10), chromeMat);
    lOuterBumper.rotation.x = Math.PI / 2;
    lOuterBumper.position.set(-counterW * 0.5 - 0.028, 0.17, lWingZ);

    lWingHitbox = new THREE.Mesh(
      new THREE.BoxGeometry(lWingW + 0.06, 0.94, lWingD + 0.06),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    lWingHitbox.position.set(lWingX, 0.47, lWingZ);
    lWingHitbox.userData = { interactType: 'checkout', fixtureId: checkoutId, checkoutId };
    lWingHitbox.layers.set(1);

    group.add(lBody, lPlinth, lTop, lOuterBumper, lWingHitbox);
  }

  // Conveyor Belt + Stainless Belt Side Rails + Intake Roller + "Next Customer" Divider Bar
  const beltOffsetX = isSelf ? -0.18 : isExpress ? -0.14 : -0.18;
  const conveyorBelt = new THREE.Mesh(new THREE.BoxGeometry(beltW, 0.022, 0.5), beltMat);
  conveyorBelt.position.set(beltOffsetX, 0.956, 0.04);
  conveyorBelt.receiveShadow = true;

  const railGeo = new THREE.BoxGeometry(beltW + 0.04, 0.032, 0.028);
  const railFront = new THREE.Mesh(railGeo, chromeMat);
  railFront.position.set(beltOffsetX, 0.96, 0.305);
  const railBack = new THREE.Mesh(railGeo, chromeMat);
  railBack.position.set(beltOffsetX, 0.96, -0.225);
  const intakeCap = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.52, 10), chromeMat);
  intakeCap.rotation.x = Math.PI / 2;
  intakeCap.position.set(beltOffsetX + beltW * 0.5, 0.956, 0.04);
  group.add(railFront, railBack, intakeCap);

  if (!isSelf) {
    const dividerPrism = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.022, 0.36, 3),
      new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.38 }),
    );
    dividerPrism.rotation.x = Math.PI / 2;
    dividerPrism.position.set(beltOffsetX + beltW * 0.42, 0.98, 0.04);
    group.add(dividerPrism);
  }

  // Bi-optic Optical Scanner Pad + Dynamic Laser Line
  const scanX = isSelf ? -0.18 : isExpress ? -0.32 : -0.55;
  const scannerBezel = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.018, 0.38), chromeMat);
  scannerBezel.position.set(scanX, 0.956, 0.04);
  const scannerPad = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.022, 0.31),
    new THREE.MeshStandardMaterial({ color: '#0b1120', roughness: 0.14, metalness: 0.45 }),
  );
  scannerPad.position.set(scanX, 0.96, 0.04);
  const scannerLaserMat = new THREE.MeshBasicMaterial({ color: '#ef4444' });
  const scannerLaser = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.016), scannerLaserMat);
  scannerLaser.rotation.x = -Math.PI / 2;
  scannerLaser.position.set(scanX, 0.973, 0.04);
  group.add(scannerBezel);

  // Upright Double-Sided Lane Number Pole Sign
  const lanePole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.76, 10), chromeMat);
  lanePole.position.set(-counterW * 0.44, 1.32, -0.28);
  const laneTex = createCheckoutLaneSignTexture(laneNum, variant, anisotropy);
  const laneTop = new THREE.Mesh(
    isSelf ? new THREE.CylinderGeometry(0.095, 0.095, 0.16, 14) : new THREE.BoxGeometry(0.28, 0.21, 0.045),
    new THREE.MeshStandardMaterial({
      color: isSelf ? '#0284c7' : isExpress ? '#b45309' : '#0f766e',
      emissive: isSelf ? '#38bdf8' : isExpress ? '#f59e0b' : '#10b981',
      emissiveIntensity: 0.32,
      roughness: 0.32,
    }),
  );
  laneTop.position.set(-counterW * 0.44, 1.72, -0.28);
  if (!isSelf) {
    const laneFaceMat = new THREE.MeshStandardMaterial({
      map: laneTex,
      emissiveMap: laneTex,
      emissive: '#ffffff',
      emissiveIntensity: 0.25,
      roughness: 0.35,
    });
    const laneFront = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.19), laneFaceMat);
    laneFront.position.z = 0.025;
    const laneBack = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.19), laneFaceMat);
    laneBack.position.z = -0.025;
    laneBack.rotation.y = Math.PI;
    laneTop.add(laneFront, laneBack);
  }

  // Right-side register/cashier station (+X, cleanly clear of the -X L-wing)
  const rightRegX = isSelf ? 0.34 : isExpress ? 0.46 : 0.78;
  const monitorX = isSelf ? 0.36 : isExpress ? 0.5 : rightRegX + 0.06;
  const printerX = monitorX - (isSelf ? 0.24 : 0.36);

  // CASHIER SIDE (-Z): Thermal Receipt Printer + Curled Paper beside right-side monitor
  const printerBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.15, 0.11, 0.18),
    new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.38 }),
  );
  printerBody.position.set(printerX, 1.0, -0.3);
  const receiptPaper = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.09, 0.006),
    new THREE.MeshBasicMaterial({ color: '#f8fafc' }),
  );
  receiptPaper.position.set(printerX, 1.08, -0.32);
  receiptPaper.rotation.x = 0.24;

  // Bagging Deck Tray + Bag Rack + Standing Open Kraft Grocery Bag (on -X end)
  const baggingDeck = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.016, 0.42), chromeMat);
  baggingDeck.position.set(-counterW * 0.44, 0.958, 0.14);
  const bagPost = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.36, 8), chromeMat);
  bagPost.position.set(-counterW * 0.47, 1.12, -0.14);
  const bagPack = new THREE.Mesh(
    new THREE.BoxGeometry(0.05, 0.24, 0.22),
    new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.65 }),
  );
  bagPack.position.set(-counterW * 0.45, 1.14, -0.14);
  const kraftBag = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.24, 0.13),
    new THREE.MeshStandardMaterial({ color: '#c49a6c', roughness: 0.88 }),
  );
  kraftBag.position.set(-counterW * 0.43, 1.085, 0.24);
  kraftBag.castShadow = true;
  group.add(baggingDeck, bagPost, bagPack, kraftBag);

  // RIGHT-SIDE POS Monitor Stand + Bezel facing -Z (Cashier Side)
  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.042, 0.21, 10), trimMat);
  stand.position.set(monitorX, 1.035, -0.195);
  const monitorBezel = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.38, 0.044), trimMat);
  monitorBezel.position.set(monitorX, 1.32, -0.24);
  monitorBezel.rotation.y = Math.PI - 0.16;

  const monitorCanvas = document.createElement('canvas');
  monitorCanvas.width = 512;
  monitorCanvas.height = 320;
  const monitorTex = new THREE.CanvasTexture(monitorCanvas);
  monitorTex.colorSpace = THREE.SRGBColorSpace;
  monitorTex.anisotropy = Math.max(1, anisotropy);

  const monitorScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.54, 0.33),
    new THREE.MeshBasicMaterial({ map: monitorTex }),
  );
  monitorScreen.position.set(0, 0, 0.024);
  monitorBezel.add(monitorScreen);

  // Customer-Facing Rear LED Total Display on the BACK of Monitor Bezel (points toward +Z Customer Side)
  const customerDisplayCanvas = document.createElement('canvas');
  customerDisplayCanvas.width = 256;
  customerDisplayCanvas.height = 96;
  const customerDisplayTex = new THREE.CanvasTexture(customerDisplayCanvas);
  customerDisplayTex.colorSpace = THREE.SRGBColorSpace;
  customerDisplayTex.anisotropy = Math.max(1, anisotropy);
  const customerDisplayHousing = new THREE.Mesh(
    new THREE.BoxGeometry(0.34, 0.13, 0.022),
    new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.35 }),
  );
  customerDisplayHousing.position.set(0, 0.04, -0.028);
  const customerDisplayScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.3, 0.1),
    new THREE.MeshBasicMaterial({ map: customerDisplayTex }),
  );
  customerDisplayScreen.position.set(0, 0, -0.013);
  customerDisplayScreen.rotation.y = Math.PI;
  customerDisplayHousing.add(customerDisplayScreen);
  monitorBezel.add(customerDisplayHousing);

  // RIGHT SIDE (+X, Cashier Side -Z): Detailed Cash Register Drawer with clickable INR note & coin compartments!
  const cashDrawerGroup = new THREE.Group();
  cashDrawerGroup.position.set(rightRegX, 0.85, -0.22);
  const drawerOuter = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 0.11, 0.42),
    new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.36, metalness: 0.5 }),
  );
  const drawerPull = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.022, 0.026), chromeMat);
  drawerPull.position.set(0, -0.01, -0.215);
  const trayBase = new THREE.Mesh(
    new THREE.BoxGeometry(0.52, 0.024, 0.38),
    new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.6 }),
  );
  trayBase.position.set(0, 0.048, -0.01);
  cashDrawerGroup.add(drawerOuter, drawerPull, trayBase);

  const cashSlotMeshes: THREE.Mesh[] = [];
  // Front Row inside open drawer: 6 labeled Indian Rupee Note Compartments
  const noteDefs: Array<{ denomPaise: number; label: string; bg: string; accent: string }> = [
    { denomPaise: 50000, label: '₹500', bg: '#a89ab8', accent: '#6d28d9' },
    { denomPaise: 20000, label: '₹200', bg: '#f0a35e', accent: '#c2410c' },
    { denomPaise: 10000, label: '₹100', bg: '#9b8ce8', accent: '#4338ca' },
    { denomPaise: 5000, label: '₹50', bg: '#67d4d9', accent: '#0f766e' },
    { denomPaise: 2000, label: '₹20', bg: '#b6cf5b', accent: '#4d7c0f' },
    { denomPaise: 1000, label: '₹10', bg: '#cfa182', accent: '#9a3412' },
  ];
  noteDefs.forEach((nd, nIdx) => {
    const tex = getRupeeDenomTexture(nd.label, nd.bg, nd.accent);
    const stack = new THREE.Mesh(
      new THREE.BoxGeometry(0.072, 0.024, 0.145),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.65 }),
    );
    stack.position.set(-0.205 + nIdx * 0.082, 0.068, -0.085);
    stack.userData = {
      interactType: 'cash_denom',
      denomPaise: nd.denomPaise,
      isNote: true,
      label: nd.label,
      checkoutId,
    };
    stack.layers.set(1);
    cashDrawerGroup.add(stack);
    cashSlotMeshes.push(stack);
  });

  // Rear Row inside open drawer: 3 Coin Wells (₹5, ₹2, ₹1) + Reset slot
  const coinDefs: Array<{ denomPaise: number; label: string; color: string }> = [
    { denomPaise: 500, label: '₹5', color: '#eab308' },
    { denomPaise: 200, label: '₹2', color: '#cbd5e1' },
    { denomPaise: 100, label: '₹1', color: '#94a3b8' },
  ];
  coinDefs.forEach((cd, cIdx) => {
    const coinTex = getKeypadLabelTexture(cd.label, cd.color, '#0f172a');
    const coinWell = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.036, 0.02, 16),
      new THREE.MeshStandardMaterial({ map: coinTex, roughness: 0.3, metalness: 0.65 }),
    );
    coinWell.position.set(-0.18 + cIdx * 0.11, 0.066, 0.085);
    coinWell.userData = {
      interactType: 'cash_denom',
      denomPaise: cd.denomPaise,
      isNote: false,
      label: cd.label,
      checkoutId,
    };
    coinWell.layers.set(1);
    cashDrawerGroup.add(coinWell);
    cashSlotMeshes.push(coinWell);
  });

  const resetTex = getKeypadLabelTexture('RST', '#be123c', '#ffffff');
  const cashResetMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.095, 0.022, 0.07),
    new THREE.MeshStandardMaterial({ map: resetTex, roughness: 0.4 }),
  );
  cashResetMesh.position.set(0.18, 0.068, 0.085);
  cashResetMesh.userData = { interactType: 'cash_reset', checkoutId };
  cashResetMesh.layers.set(1);
  cashDrawerGroup.add(cashResetMesh);

  // Hitbox ONLY on the front drawer pull bar so open compartments above are never occluded
  const cashDrawerHitbox = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 0.12, 0.08),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  cashDrawerHitbox.position.set(0, 0.0, -0.22);
  cashDrawerHitbox.userData = { interactType: 'cash_drawer', fixtureId: checkoutId, checkoutId };
  cashDrawerHitbox.layers.set(1);
  cashDrawerGroup.add(cashDrawerHitbox);

  // RIGHT SIDE (+X, facing Cashier -Z): Contactless Card & UPI Payment Terminal with real clickable 3D keypad
  const cardTermX = isSelf ? 0.36 : isExpress ? 0.5 : rightRegX + 0.14;
  const terminalPedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.038, 0.13, 10), chromeMat);
  terminalPedestal.position.set(cardTermX, 1.0, 0.18);
  group.add(terminalPedestal);

  const cardTerminalCanvas = document.createElement('canvas');
  cardTerminalCanvas.width = 256;
  cardTerminalCanvas.height = 160;
  const cardTerminalTex = new THREE.CanvasTexture(cardTerminalCanvas);
  cardTerminalTex.colorSpace = THREE.SRGBColorSpace;
  cardTerminalTex.anisotropy = Math.max(1, anisotropy);

  // Yawed toward cashier (-Z) and tilted upward for crystal clear readability and raycast clicking
  const cardTerminalMount = new THREE.Group();
  cardTerminalMount.position.set(cardTermX, 1.09, 0.18);
  cardTerminalMount.rotation.y = Math.PI - 0.18;

  const cardTerminalMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.21, 0.075, 0.28),
    new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.3, metalness: 0.35 }),
  );
  cardTerminalMesh.rotation.x = 0.44;
  cardTerminalMount.add(cardTerminalMesh);

  const cardScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.175, 0.105),
    new THREE.MeshBasicMaterial({ map: cardTerminalTex }),
  );
  cardScreen.position.set(0, 0.04, -0.068);
  cardScreen.rotation.x = -Math.PI / 2;
  const cardStatusBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.17, 0.012, 0.014),
    new THREE.MeshBasicMaterial({ color: '#22c55e' }),
  );
  cardStatusBar.position.set(0, 0.044, -0.128);
  cardTerminalMesh.add(cardScreen, cardStatusBar);

  // Inserted/Tapped physical credit card resting at bottom slot of terminal
  const insertedCardMesh = new THREE.Group();
  const insCardBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.088, 0.008, 0.115),
    new THREE.MeshStandardMaterial({ color: '#0ea5e9', roughness: 0.25, metalness: 0.4 }),
  );
  const insCardChip = new THREE.Mesh(
    new THREE.BoxGeometry(0.018, 0.01, 0.022),
    new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.25, metalness: 0.8 }),
  );
  insCardChip.position.set(-0.02, 0.001, 0.018);
  insertedCardMesh.add(insCardBody, insCardChip);
  insertedCardMesh.position.set(0, 0.012, 0.145);
  insertedCardMesh.visible = false;
  cardTerminalMesh.add(insertedCardMesh);

  // Tactile 4x4 POS Keypad Buttons (1–9, ., 0, CLR, DEL, OK)
  const keypadButtons: THREE.Mesh[] = [];
  const keyRows: Array<{ keys: Array<{ key: string; col: number; bg: string; fg: string }>; z: number }> = [
    {
      z: 0.012,
      keys: [
        { key: '1', col: -0.06, bg: '#334155', fg: '#f8fafc' },
        { key: '2', col: -0.02, bg: '#334155', fg: '#f8fafc' },
        { key: '3', col: 0.02, bg: '#334155', fg: '#f8fafc' },
        { key: 'CLR', col: 0.064, bg: '#dc2626', fg: '#ffffff' },
      ],
    },
    {
      z: 0.044,
      keys: [
        { key: '4', col: -0.06, bg: '#334155', fg: '#f8fafc' },
        { key: '5', col: -0.02, bg: '#334155', fg: '#f8fafc' },
        { key: '6', col: 0.02, bg: '#334155', fg: '#f8fafc' },
        { key: 'DEL', col: 0.064, bg: '#d97706', fg: '#ffffff' },
      ],
    },
    {
      z: 0.076,
      keys: [
        { key: '7', col: -0.06, bg: '#334155', fg: '#f8fafc' },
        { key: '8', col: -0.02, bg: '#334155', fg: '#f8fafc' },
        { key: '9', col: 0.02, bg: '#334155', fg: '#f8fafc' },
        { key: 'OK', col: 0.064, bg: '#16a34a', fg: '#ffffff' },
      ],
    },
    {
      z: 0.108,
      keys: [
        { key: '.', col: -0.06, bg: '#475569', fg: '#f8fafc' },
        { key: '0', col: -0.02, bg: '#334155', fg: '#f8fafc' },
      ],
    },
  ];

  const keyGeo = new THREE.BoxGeometry(0.032, 0.014, 0.025);
  for (const row of keyRows) {
    for (const k of row.keys) {
      const kTex = getKeypadLabelTexture(k.key, k.bg, k.fg);
      const btn = new THREE.Mesh(keyGeo, new THREE.MeshStandardMaterial({ map: kTex, roughness: 0.38 }));
      btn.position.set(k.col, 0.044, row.z);
      btn.userData = { interactType: 'pos_keypad', keyVal: k.key, checkoutId };
      btn.layers.set(1);
      cardTerminalMesh.add(btn);
      keypadButtons.push(btn);
    }
  }

  // Hitbox ONLY on the upper terminal screen/tap pad so keypad buttons below are directly clickable
  const cardTerminalHitbox = new THREE.Mesh(
    new THREE.BoxGeometry(0.19, 0.09, 0.13),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  cardTerminalHitbox.position.set(0, 0.055, -0.068);
  cardTerminalHitbox.userData = { interactType: 'card_terminal', fixtureId: checkoutId, checkoutId };
  cardTerminalHitbox.layers.set(1);
  cardTerminalMesh.add(cardTerminalHitbox);

  const conveyorItemsGroup = new THREE.Group();
  conveyorItemsGroup.position.set(0, 0.968, 0);

  // Kept strictly at cabinet height (0.91m) so belt items & card terminal sit cleanly above it without ray occlusion
  const registerHitbox = new THREE.Mesh(
    new THREE.BoxGeometry(counterW + 0.06, 0.91, counterD + 0.08),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  registerHitbox.position.set(0, 0.455, 0);
  registerHitbox.userData = { interactType: 'checkout', fixtureId: checkoutId, checkoutId };
  registerHitbox.layers.set(1);

  group.add(
    mainBody,
    counterTop,
    conveyorBelt,
    scannerPad,
    scannerLaser,
    lanePole,
    laneTop,
    printerBody,
    receiptPaper,
    bagPost,
    bagPack,
    stand,
    monitorBezel,
    cashDrawerGroup,
    cardTerminalMount,
    conveyorItemsGroup,
    registerHitbox,
  );
  addContactShadow(group, counterW * 1.14, counterD * 1.24, 0.005, 0.34);

  const handle: CheckoutVisualHandle = {
    group,
    bodyMat,
    trimMat,
    monitorCanvas,
    monitorTex,
    customerDisplayCanvas,
    customerDisplayTex,
    cardTerminalCanvas,
    cardTerminalTex,
    insertedCardMesh,
    keypadButtons,
    cashSlotMeshes,
    cashResetMesh,
    beltTex: beltTextures?.map,
    beltBumpTex: beltTextures?.bumpMap,
    scannerLaser,
    scannerLaserMat,
    cashDrawerMesh: cashDrawerGroup,
    cardTerminalMesh,
    conveyorItemsGroup,
    registerHitbox,
    lWingHitbox,
    cardTerminalHitbox,
    cashDrawerHitbox,
  };
  updateCardTerminalCanvas(handle, null);
  return handle;
}

export function updateCardTerminalCanvas(
  handle: CheckoutVisualHandle,
  session: CheckoutSession | null,
): void {
  const ctx = handle.cardTerminalCanvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#091a28';
  ctx.fillRect(0, 0, 256, 160);

  ctx.fillStyle = '#0ea5e9';
  ctx.fillRect(0, 0, 256, 32);
  ctx.fillStyle = '#082f49';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('VEXARO PAY POS', 128, 17);

  if (!session || !session.customerId) {
    handle.insertedCardMesh.visible = false;
    ctx.fillStyle = '#e0f2fe';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText('TAP CARD / UPI', 128, 84);
    ctx.fillStyle = '#4ade80';
    ctx.font = 'bold 16px monospace';
    ctx.fillText('READY · CONTACTLESS', 128, 128);
    handle.cardTerminalTex.needsUpdate = true;
    return;
  }

  if (!session.allScanned) {
    handle.insertedCardMesh.visible = false;
    ctx.fillStyle = '#bae6fd';
    ctx.font = 'bold 18px monospace';
    ctx.fillText(`TOTAL ${formatINR(session.scannedTotalPaise)}`, 128, 76);
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText('SCAN ITEMS FIRST', 128, 118);
    handle.cardTerminalTex.needsUpdate = true;
    return;
  }

  if (session.paymentMethod === 'cash') {
    handle.insertedCardMesh.visible = false;
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 19px system-ui, sans-serif';
    ctx.fillText('CASH PAYMENT', 128, 74);
    ctx.fillStyle = '#86efac';
    ctx.font = 'bold 20px monospace';
    ctx.fillText(`DUE ${formatINR(session.scannedTotalPaise)}`, 128, 118);
    handle.cardTerminalTex.needsUpdate = true;
    return;
  }

  const tapped = Boolean(session.cardTapped);
  handle.insertedCardMesh.visible = tapped;

  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 15px monospace';
  ctx.fillText(`TOTAL: ${formatINR(session.scannedTotalPaise)}`, 128, 54);

  if (!tapped) {
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText('TAP CUSTOMER CARD', 128, 96);
    ctx.fillStyle = '#4ade80';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillText('CLICK HAND OR TERMINAL', 128, 132);
  } else {
    ctx.fillStyle = '#0f2940';
    ctx.fillRect(18, 70, 220, 44);
    ctx.strokeStyle = session.errorMessage ? '#f43f5e' : '#38bdf8';
    ctx.lineWidth = 3;
    ctx.strokeRect(18, 70, 220, 44);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px monospace';
    const typed = session.cardInputText?.trim() ? `₹${session.cardInputText}` : '₹0';
    ctx.fillText(typed, 128, 93);

    ctx.fillStyle = session.errorMessage ? '#fda4af' : '#4ade80';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText(
      session.errorMessage ? 'WRONG AMOUNT · RETRY' : 'TYPE TOTAL & PRESS OK',
      128,
      138,
    );
  }
  handle.cardTerminalTex.needsUpdate = true;
}

export function updateBillingMonitorCanvas(
  handle: CheckoutVisualHandle,
  session: CheckoutSession | null,
  shopName: string,
): void {
  const ctx = handle.monitorCanvas.getContext('2d');
  const cCtx = handle.customerDisplayCanvas.getContext('2d');
  if (!ctx || !cCtx) return;

  // Update Customer-Facing Rear VFD Total Display
  cCtx.fillStyle = '#052e16';
  cCtx.fillRect(0, 0, 256, 96);
  cCtx.strokeStyle = '#166534';
  cCtx.lineWidth = 4;
  cCtx.strokeRect(4, 4, 248, 88);

  if (!session || !session.customerId) {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 512, 320);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, 512, 44);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 18px Outfit, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${shopName.toUpperCase()} · CHECKOUT POS`, 18, 28);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 22px Plus Jakarta Sans, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('READY FOR NEXT CUSTOMER', 256, 155);
    ctx.font = '500 15px Plus Jakarta Sans, sans-serif';
    ctx.fillText('Click conveyor items directly to scan', 256, 188);
    handle.monitorTex.needsUpdate = true;

    cCtx.fillStyle = '#4ade80';
    cCtx.font = 'bold 24px JetBrains Mono, monospace';
    cCtx.textAlign = 'center';
    cCtx.textBaseline = 'middle';
    cCtx.fillText('NEXT CUSTOMER', 128, 36);
    cCtx.font = '600 16px Plus Jakarta Sans, monospace';
    cCtx.fillStyle = '#86efac';
    cCtx.fillText('WELCOME TO CHECKOUT', 128, 68);
    handle.customerDisplayTex.needsUpdate = true;
    return;
  }

  const scannedItems = session.items.filter((i) => i.scanned);

  // Mode B: Cash Register Screen (when allScanned && cash)
  if (session.allScanned && session.paymentMethod === 'cash') {
    const tendered = session.cashTenderedPaise ?? session.scannedTotalPaise;
    const expectedChange = Math.max(0, tendered - session.scannedTotalPaise);
    const giving = Math.max(0, session.changeGivenPaise ?? 0);

    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 512, 320);

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 512, 44);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 19px Outfit, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Cash Register', 18, 29);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#34d399';
    ctx.font = '700 13px JetBrains Mono, monospace';
    ctx.fillText(shopName.toUpperCase(), 494, 28);

    const rows: Array<{ label: string; val: string; color: string; bg: string }> = [
      { label: 'Received', val: formatINR(tendered), color: '#0f172a', bg: '#e2e8f0' },
      { label: 'Total', val: formatINR(session.scannedTotalPaise), color: '#0f172a', bg: '#f1f5f9' },
      { label: 'Change', val: formatINR(expectedChange), color: '#b45309', bg: '#fef3c7' },
      {
        label: 'Giving...',
        val: formatINR(giving),
        color: giving === expectedChange ? '#047857' : '#0369a1',
        bg: giving === expectedChange ? '#d1fae5' : '#e0f2fe',
      },
    ];

    rows.forEach((row, idx) => {
      const ry = 60 + idx * 52;
      ctx.fillStyle = row.bg;
      ctx.fillRect(20, ry, 472, 42);
      ctx.fillStyle = '#334155';
      ctx.font = '700 18px Plus Jakarta Sans, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(row.label, 36, ry + 27);
      ctx.fillStyle = row.color;
      ctx.font = '900 22px JetBrains Mono, monospace';
      ctx.textAlign = 'right';
      ctx.fillText(row.val, 476, ry + 28);
    });

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 276, 512, 44);
    ctx.fillStyle = '#fde047';
    ctx.textAlign = 'center';
    ctx.font = 'bold 14px Plus Jakarta Sans, sans-serif';
    ctx.fillText(
      expectedChange === 0
        ? 'Exact Cash Paid — Click Drawer or Customer Hand to Complete'
        : 'Click Rupee Notes & Coins inside Open Cash Drawer to Match Change',
      256,
      303,
    );
    handle.monitorTex.needsUpdate = true;

    cCtx.fillStyle = '#86efac';
    cCtx.font = 'bold 15px JetBrains Mono, monospace';
    cCtx.textAlign = 'left';
    cCtx.textBaseline = 'middle';
    cCtx.fillText(`CHANGE ${formatINR(expectedChange)}`, 14, 26);
    cCtx.fillStyle = '#4ade80';
    cCtx.font = 'bold 32px JetBrains Mono, monospace';
    cCtx.textAlign = 'right';
    cCtx.fillText(formatINR(session.scannedTotalPaise), 240, 66);
    handle.customerDisplayTex.needsUpdate = true;
    return;
  }

  // Mode A: Crisp "Checkout" Itemized Table Screen
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 512, 320);

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 512, 40);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 18px Outfit, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('Checkout', 16, 26);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 13px JetBrains Mono, monospace';
  ctx.fillText(`${scannedItems.length}/${session.items.length} SCANNED`, 496, 25);

  // Table Column Header Bar
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 40, 512, 26);
  ctx.fillStyle = '#334155';
  ctx.font = '800 11px Plus Jakarta Sans, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('PRODUCT NAME', 16, 57);
  ctx.textAlign = 'center';
  ctx.fillText('UNIT', 280, 57);
  ctx.textAlign = 'right';
  ctx.fillText('PRICE', 385, 57);
  ctx.fillText('TOTAL', 494, 57);

  // Aggregate scanned products into clean line items
  const grouped = new Map<string, { name: string; unit: number; unitPrice: number; total: number }>();
  for (const it of scannedItems) {
    const prod = getProductById(it.productId);
    const existing = grouped.get(it.productId);
    if (existing) {
      existing.unit += 1;
      existing.total += it.pricePaise;
    } else {
      grouped.set(it.productId, {
        name: prod?.name ?? it.productId,
        unit: 1,
        unitPrice: it.pricePaise,
        total: it.pricePaise,
      });
    }
  }
  const rows = Array.from(grouped.values()).slice(-5);

  if (rows.length === 0) {
    ctx.fillStyle = '#64748b';
    ctx.textAlign = 'center';
    ctx.font = '600 17px Plus Jakarta Sans, sans-serif';
    ctx.fillText(`Customer: ${session.customerName}`, 256, 130);
    ctx.font = '500 14px Plus Jakarta Sans, sans-serif';
    ctx.fillText('Click products on belt to scan', 256, 160);
  } else {
    rows.forEach((r, idx) => {
      const y = 90 + idx * 30;
      if (idx % 2 === 1) {
        ctx.fillStyle = '#f1f5f9';
        ctx.fillRect(8, y - 18, 496, 26);
      }
      ctx.fillStyle = '#0f172a';
      ctx.font = '700 14px Plus Jakarta Sans, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(r.name.slice(0, 23), 16, y);
      ctx.textAlign = 'center';
      ctx.font = '700 14px JetBrains Mono, monospace';
      ctx.fillText(String(r.unit), 280, y);
      ctx.textAlign = 'right';
      ctx.fillText(formatINR(r.unitPrice), 385, y);
      ctx.fillStyle = '#047857';
      ctx.fillText(formatINR(r.total), 494, y);
    });
  }

  // Card prompt banner when allScanned & card
  if (session.allScanned && session.paymentMethod === 'card') {
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(14, 212, 484, 34);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 14px Plus Jakarta Sans, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      session.cardTapped
        ? 'Card Tapped — Enter Total on POS Keypad & Press OK'
        : 'All Scanned — Click Customer Card or POS Terminal to Tap',
      256,
      234,
    );
  }

  // Footer TOTAL ₹ bar
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 254, 512, 66);
  ctx.fillStyle = '#94a3b8';
  ctx.textAlign = 'left';
  ctx.font = '800 16px Plus Jakarta Sans, sans-serif';
  ctx.fillText('TOTAL', 18, 294);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#4ade80';
  ctx.font = '900 32px JetBrains Mono, monospace';
  ctx.fillText(formatINR(session.scannedTotalPaise), 494, 297);
  handle.monitorTex.needsUpdate = true;

  cCtx.fillStyle = '#86efac';
  cCtx.font = 'bold 15px JetBrains Mono, monospace';
  cCtx.textAlign = 'left';
  cCtx.textBaseline = 'middle';
  cCtx.fillText(
    session.allScanned && session.paymentMethod === 'card'
      ? session.cardTapped
        ? 'ENTER TOTAL ON POS'
        : 'TAP CARD / UPI'
      : `ITEMS ${scannedItems.length}/${session.items.length}`,
    14,
    26,
  );
  cCtx.fillStyle = '#4ade80';
  cCtx.font = 'bold 32px JetBrains Mono, monospace';
  cCtx.textAlign = 'right';
  cCtx.fillText(formatINR(session.scannedTotalPaise), 240, 66);
  handle.customerDisplayTex.needsUpdate = true;
}

export function createManagementDeskGroup(anisotropy: number, fixtureId = 'pc-office'): THREE.Group {
  const group = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: '#9c6b43', roughness: 0.6, metalness: 0.08 });
  const darkMetal = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.38, metalness: 0.55 });

  // Desk top + 4 legs
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.05, 0.72), woodMat);
  top.position.y = 0.76;
  top.castShadow = true;
  top.receiveShadow = true;
  group.add(top);

  [
    [-0.6, -0.3],
    [0.6, -0.3],
    [-0.6, 0.3],
    [0.6, 0.3],
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.74, 0.05), darkMetal);
    leg.position.set(lx, 0.37, lz);
    leg.castShadow = true;
    group.add(leg);
  });

  // PC Tower + Monitor + Keyboard + Mouse
  const tower = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.42, 0.42), darkMetal);
  tower.position.set(0.48, 0.995, -0.08);
  tower.castShadow = true;

  const monStand = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.046, 0.14, 10), darkMetal);
  monStand.position.set(-0.08, 0.85, -0.175);
  const monBody = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.4, 0.035), darkMetal);
  monBody.position.set(-0.08, 1.09, -0.15);

  const tex = createDesktopOsScreenTexture(anisotropy);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.59, 0.35), new THREE.MeshBasicMaterial({ map: tex }));
  screen.position.set(0, 0, 0.02);
  monBody.add(screen);

  const keyboard = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.018, 0.14), darkMetal);
  keyboard.position.set(-0.08, 0.795, 0.14);
  const mouse = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.02, 0.1), darkMetal);
  mouse.position.set(0.2, 0.795, 0.14);

  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.44), darkMetal);
  seat.position.set(-0.08, 0.48, 0.62);
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.44, 0.06), darkMetal);
  back.position.set(-0.08, 0.74, 0.82);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.42, 8), darkMetal);
  stem.position.set(-0.08, 0.24, 0.62);

  const hitbox = new THREE.Mesh(
    new THREE.BoxGeometry(1.4, 1.45, 0.9),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitbox.position.set(0, 0.75, 0);
  hitbox.userData = { interactType: 'management_pc', fixtureId };
  hitbox.layers.set(1);

  group.add(tower, monStand, monBody, keyboard, mouse, seat, back, stem, hitbox);
  return group;
}

export function createStoreHubDeskGroup(anisotropy: number, fixtureId = 'pc-hub'): THREE.Group {
  const group = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: '#b07d4f', roughness: 0.52, metalness: 0.06 });
  const darkMetal = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.35, metalness: 0.62 });
  const accentTeal = new THREE.MeshStandardMaterial({
    color: '#10b981',
    emissive: '#059669',
    emissiveIntensity: 0.35,
    roughness: 0.3,
  });

  // Main oak desktop + back modesty panel
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.055, 0.76), woodMat);
  top.position.y = 0.76;
  top.castShadow = true;
  top.receiveShadow = true;
  group.add(top);

  const modesty = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.48, 0.03), darkMetal);
  modesty.position.set(0, 0.5, -0.32);
  group.add(modesty);

  [
    [-0.68, -0.32],
    [0.68, -0.32],
    [-0.68, 0.32],
    [0.68, 0.32],
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.74, 0.055), darkMetal);
    leg.position.set(lx, 0.37, lz);
    leg.castShadow = true;
    group.add(leg);
  });

  // Helper to paint dual crisp screens
  const makeMonitor = (
    title: string,
    accent: string,
    cards: Array<[string, string]>,
    px: number,
    rotY: number,
  ) => {
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.042, 0.16, 10), darkMetal);
    stand.position.set(px, 0.86, -0.205);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.36, 0.032), darkMetal);
    body.position.set(px, 1.1, -0.18);
    body.rotation.y = rotY;

    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 320;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#09111f';
    ctx.fillRect(0, 0, 512, 320);
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, 512, 54);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px Outfit, sans-serif';
    ctx.fillText(title, 20, 35);

    cards.forEach(([label, col], idx) => {
      const y = 76 + idx * 76;
      ctx.fillStyle = col;
      ctx.fillRect(20, y, 472, 62);
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 22px Outfit, sans-serif';
      ctx.fillText(label, 38, y + 38);
    });

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.max(1, anisotropy);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.32), new THREE.MeshBasicMaterial({ map: tex }));
    screen.position.z = 0.018;
    body.add(screen);
    group.add(stand, body);
  };

  const desktopOsTex = createDesktopOsScreenTexture(anisotropy);
  const leftStand = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.042, 0.16, 10), darkMetal);
  leftStand.position.set(-0.31, 0.86, -0.205);
  const leftBody = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.36, 0.032), darkMetal);
  leftBody.position.set(-0.31, 1.1, -0.18);
  leftBody.rotation.y = 0.16;
  const leftScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.52, 0.32),
    new THREE.MeshBasicMaterial({ map: desktopOsTex }),
  );
  leftScreen.position.z = 0.018;
  leftBody.add(leftScreen);
  group.add(leftStand, leftBody);
  makeMonitor(
    'PAINTS · DECOR · EXPAND',
    '#059669',
    [
      ['WALL & EXTERIOR PAINTS', '#34d399'],
      ['LIGHTS & FURNITURE', '#6ee7b7'],
      ['EXPAND SHOP & SHELVES', '#fbbf24'],
    ],
    0.31,
    -0.16,
  );

  // Glowing overhead header marquee on desk riser
  const riserPostL = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.68, 8), darkMetal);
  riserPostL.position.set(-0.56, 1.12, -0.25);
  const riserPostR = riserPostL.clone();
  riserPostR.position.x = 0.56;

  const signPlate = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.19, 0.04), darkMetal);
  signPlate.position.set(0, 1.46, -0.25);
  const signCanvas = document.createElement('canvas');
  signCanvas.width = 512;
  signCanvas.height = 96;
  const sCtx = signCanvas.getContext('2d')!;
  sCtx.fillStyle = '#064e3b';
  sCtx.fillRect(0, 0, 512, 96);
  sCtx.strokeStyle = '#34d399';
  sCtx.lineWidth = 6;
  sCtx.strokeRect(5, 5, 502, 86);
  sCtx.fillStyle = '#ffffff';
  sCtx.font = 'bold 22px Outfit, sans-serif';
  sCtx.textAlign = 'center';
  sCtx.textBaseline = 'middle';
  sCtx.fillText('STORE HUB · ORDER · PAINTS · EXPAND', 256, 48, 476);
  const signTex = new THREE.CanvasTexture(signCanvas);
  signTex.colorSpace = THREE.SRGBColorSpace;
  signTex.anisotropy = Math.max(1, anisotropy);
  const signFace = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.16), new THREE.MeshBasicMaterial({ map: signTex }));
  signFace.position.z = 0.022;
  signPlate.add(signFace);

  // Desk lamp, succulent plant, coffee mug, keyboard & desk mat
  const deskMat = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.008, 0.3), darkMetal);
  deskMat.position.set(0, 0.79, 0.12);
  const keyboard = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.018, 0.14), accentTeal);
  keyboard.position.set(-0.06, 0.802, 0.12);
  const mouse = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.02, 0.1), darkMetal);
  mouse.position.set(0.24, 0.802, 0.12);

  // Desk plant
  const miniPot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.042, 0.09, 10),
    new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.4 }),
  );
  miniPot.position.set(-0.63, 0.83, 0.12);
  const miniLeaves = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.075, 0),
    new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.6 }),
  );
  miniLeaves.position.set(-0.63, 0.91, 0.12);

  // Desk lamp
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.025, 10), darkMetal);
  lampBase.position.set(0.62, 0.8, -0.15);
  const lampArm = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.34, 8), darkMetal);
  lampArm.position.set(0.62, 0.96, -0.15);
  lampArm.rotation.z = 0.2;
  const lampShade = new THREE.Mesh(
    new THREE.ConeGeometry(0.08, 0.1, 10),
    new THREE.MeshStandardMaterial({ color: '#f59e0b', emissive: '#fbbf24', emissiveIntensity: 0.35 }),
  );
  lampShade.position.set(0.56, 1.12, -0.12);
  lampShade.rotation.z = 0.55;

  // Ergonomic Chair
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.07, 0.46), darkMetal);
  seat.position.set(0, 0.48, 0.64);
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.5, 0.06), darkMetal);
  back.position.set(0, 0.78, 0.84);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.42, 8), darkMetal);
  stem.position.set(0, 0.24, 0.64);

  const hitbox = new THREE.Mesh(
    new THREE.BoxGeometry(1.65, 1.65, 1.1),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitbox.position.set(0, 0.84, 0.05);
  hitbox.userData = { interactType: 'management_pc', fixtureId };
  hitbox.layers.set(1);

  group.add(
    riserPostL,
    riserPostR,
    signPlate,
    deskMat,
    keyboard,
    mouse,
    miniPot,
    miniLeaves,
    lampBase,
    lampArm,
    lampShade,
    seat,
    back,
    stem,
    hitbox,
  );
  return group;
}

export interface CardboardBoxVisual {
  group: THREE.Group;
  flapFront: THREE.Group;
  flapBack: THREE.Group;
  flapLeft: THREE.Group;
  flapRight: THREE.Group;
  innerItemsGroup: THREE.Group;
  labelFrontMesh: THREE.Mesh;
  labelBackMesh: THREE.Mesh;
  hitbox: THREE.Mesh;
  currentProductId?: string;
}

const boxLabelMatCache = new Map<string, THREE.MeshStandardMaterial>();
function getSharedBoxLabelMat(product: ProductDef, anisotropy: number): THREE.MeshStandardMaterial {
  let mat = boxLabelMatCache.get(product.id);
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({
      map: createBoxProductLabelTexture(product, anisotropy),
      roughness: 0.56,
      metalness: 0.04,
    });
    boxLabelMatCache.set(product.id, mat);
  }
  return mat;
}

export function applyBoxProductLabel(
  visual: CardboardBoxVisual,
  product: ProductDef | undefined,
  anisotropy: number,
): void {
  const targetId = product?.id ?? '';
  if (visual.currentProductId === targetId) return;
  visual.currentProductId = targetId;
  if (!product) {
    visual.labelFrontMesh.visible = false;
    visual.labelBackMesh.visible = false;
    return;
  }
  const mat = getSharedBoxLabelMat(product, anisotropy);
  visual.labelFrontMesh.material = mat;
  visual.labelBackMesh.material = mat;
  visual.labelFrontMesh.visible = true;
  visual.labelBackMesh.visible = true;
}

export function createCardboardBoxGroup(
  boxId: string,
  cardboardTex: THREE.CanvasTexture,
): CardboardBoxVisual {
  const group = new THREE.Group();
  const outerMat = new THREE.MeshStandardMaterial({
    map: cardboardTex,
    color: 0xffffff,
    roughness: 0.84,
    metalness: 0.02,
  });
  const innerMat = new THREE.MeshStandardMaterial({
    color: '#9a7144',
    roughness: 0.9,
    side: THREE.DoubleSide,
  });

  // Hollow open-top box walls (5 panels)
  const w = 0.44;
  const h = 0.32;
  const d = 0.36;
  const t = 0.014;

  const bottom = new THREE.Mesh(new THREE.BoxGeometry(w, t, d), outerMat);
  bottom.position.y = t / 2;
  const wallF = new THREE.Mesh(new THREE.BoxGeometry(w, h, t), outerMat);
  wallF.position.set(0, h / 2, d / 2 - t / 2);
  const wallB = new THREE.Mesh(new THREE.BoxGeometry(w, h, t), outerMat);
  wallB.position.set(0, h / 2, -d / 2 + t / 2);
  const wallL = new THREE.Mesh(new THREE.BoxGeometry(t, h, d), outerMat);
  wallL.position.set(-w / 2 + t / 2, h / 2, 0);
  const wallR = new THREE.Mesh(new THREE.BoxGeometry(t, h, d), outerMat);
  wallR.position.set(w / 2 - t / 2, h / 2, 0);

  [bottom, wallF, wallB, wallL, wallR].forEach((m) => {
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
  });

  const defaultLabelMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.6 });
  const labelFrontMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.16), defaultLabelMat);
  labelFrontMesh.position.set(0, 0.16, d / 2 + 0.002);
  labelFrontMesh.visible = false;
  const labelBackMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.16), defaultLabelMat);
  labelBackMesh.rotation.y = Math.PI;
  labelBackMesh.position.set(0, 0.16, -d / 2 - 0.002);
  labelBackMesh.visible = false;
  group.add(labelFrontMesh, labelBackMesh);

  // 4 Hinged Top Flaps
  const makeFlap = (fw: number, fd: number, hx: number, hz: number, ox: number, oz: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(hx, h, hz);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(fw, 0.01, fd), innerMat);
    mesh.position.set(ox, 0, oz);
    mesh.castShadow = true;
    pivot.add(mesh);
    group.add(pivot);
    return pivot;
  };

  const flapFront = makeFlap(w, d * 0.5, 0, d / 2, 0, -d * 0.25);
  const flapBack = makeFlap(w, d * 0.5, 0, -d / 2, 0, d * 0.25);
  const flapLeft = makeFlap(w * 0.48, d, -w / 2, 0, w * 0.24, 0);
  const flapRight = makeFlap(w * 0.48, d, w / 2, 0, -w * 0.24, 0);

  const innerItemsGroup = new THREE.Group();
  innerItemsGroup.position.set(0, 0.02, 0);
  group.add(innerItemsGroup);

  const hitbox = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.34, 0.38),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitbox.position.y = 0.17;
  hitbox.userData = { interactType: 'box', boxId };
  hitbox.layers.set(1);
  group.add(hitbox);
  addContactShadow(group, 0.56, 0.48, 0.004, 0.32);

  return { group, flapFront, flapBack, flapLeft, flapRight, innerItemsGroup, labelFrontMesh, labelBackMesh, hitbox };
}

export function setCardboardBoxFlapProgress(visual: CardboardBoxVisual, openProgress: number): void {
  const p = Math.max(0, Math.min(1, openProgress));
  const angle = p * 1.95;
  visual.flapFront.rotation.x = angle;
  visual.flapBack.rotation.x = -angle;
  visual.flapLeft.rotation.z = angle;
  visual.flapRight.rotation.z = -angle;
}

export function setCardboardBoxFlaps(visual: CardboardBoxVisual, open: boolean): void {
  setCardboardBoxFlapProgress(visual, open ? 1 : 0);
}

export function createBasketMesh(colorHex = '#dc2626'): THREE.Group {
  const g = new THREE.Group();
  const plastic = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.48, metalness: 0.05 });
  const handleMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.35, metalness: 0.4 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.02, 0.24), plastic);
  base.position.y = 0.01;
  const f = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.02), plastic);
  f.position.set(0, 0.1, 0.12);
  const b = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.02), plastic);
  b.position.set(0, 0.1, -0.12);
  const l = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.18, 0.24), plastic);
  l.position.set(-0.17, 0.1, 0);
  const r = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.18, 0.24), plastic);
  r.position.set(0.17, 0.1, 0);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.012, 6, 14, Math.PI), handleMat);
  handle.position.set(0, 0.19, 0);
  g.add(base, f, b, l, r, handle);
  return g;
}

export interface DeliveryTruckVisualHandle {
  group: THREE.Group;
  hazardMats: THREE.MeshStandardMaterial[];
  brakeMats: THREE.MeshStandardMaterial[];
  wheels: THREE.Object3D[];
}

const vehicleGlbLoader = new GLTFLoader();
const vehicleGlbCache = new Map<VehicleModelVariant, Promise<THREE.Group | null>>();

function loadVehicleGlbTemplate(variant: VehicleModelVariant): Promise<THREE.Group | null> {
  let cached = vehicleGlbCache.get(variant);
  if (!cached) {
    cached = new Promise<THREE.Group | null>((resolve) => {
      vehicleGlbLoader.load(
        `/models/${variant}.glb`,
        (gltf) => resolve(gltf.scene),
        undefined,
        () => resolve(null),
      );
    });
    vehicleGlbCache.set(variant, cached);
  }
  return cached;
}

function prepareLoadedVehicleClone(
  template: THREE.Group,
  targetLength: number,
  bodyColorHex: string,
): {
  root: THREE.Group;
  wheels: THREE.Object3D[];
  headlightMats: THREE.MeshStandardMaterial[];
  brakeMats: THREE.MeshStandardMaterial[];
  hazardMats: THREE.MeshStandardMaterial[];
} {
  const clone = template.clone(true);
  clone.updateMatrixWorld(true);

  const rawBox = new THREE.Box3().setFromObject(clone);
  const rawSize = rawBox.getSize(new THREE.Vector3());
  const rawLen = Math.max(0.01, rawSize.x);
  const scaleFactor = targetLength / rawLen;
  clone.scale.multiplyScalar(scaleFactor);
  clone.updateMatrixWorld(true);

  const scaledBox = new THREE.Box3().setFromObject(clone);
  const centerX = (scaledBox.min.x + scaledBox.max.x) * 0.5;
  const centerZ = (scaledBox.min.z + scaledBox.max.z) * 0.5;
  clone.position.x -= centerX;
  clone.position.z -= centerZ;
  clone.position.y -= scaledBox.min.y;

  const wheels: THREE.Object3D[] = [];
  const headlightMats: THREE.MeshStandardMaterial[] = [];
  const brakeMats: THREE.MeshStandardMaterial[] = [];
  const hazardMats: THREE.MeshStandardMaterial[] = [];
  const clonedMaterials = new Map<THREE.Material, THREE.Material>();

  clone.traverse((obj) => {
    if (obj.name.startsWith('wheel_spin_')) {
      wheels.push(obj);
    }
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      const mat = mesh.material;
      if (mat && !Array.isArray(mat)) {
        let copy = clonedMaterials.get(mat);
        if (!copy) {
          copy = mat.clone();
          clonedMaterials.set(mat, copy);
          const std = copy as THREE.MeshStandardMaterial;
          if (std.name === 'vehicle_paint') {
            std.color.set(bodyColorHex);
          } else if (std.name === 'vehicle_headlight') {
            headlightMats.push(std);
          } else if (std.name === 'vehicle_brakelight') {
            brakeMats.push(std);
          } else if (std.name === 'vehicle_hazard') {
            hazardMats.push(std);
          } else if (std.name === 'vehicle_glass') {
            std.transparent = true;
            std.opacity = 0.34;
            std.depthWrite = false;
            std.side = THREE.DoubleSide;
          }
        }
        if ((copy as THREE.Material).name === 'vehicle_glass') {
          mesh.castShadow = false;
          mesh.renderOrder = 2;
        }
        mesh.material = copy;
      }
    }
  });

  const wrapper = new THREE.Group();
  wrapper.add(clone);
  return { root: wrapper, wheels, headlightMats, brakeMats, hazardMats };
}

export function createDeliveryTruckGroup(anisotropy = 4): DeliveryTruckVisualHandle {
  const truck = new THREE.Group();
  const fallback = buildRealisticVehicleCore('delivery_van', '#f8fafc');
  fallback.group.traverse((c) => {
    if ((c as THREE.Mesh).isMesh) {
      c.castShadow = true;
      c.receiveShadow = true;
    }
  });

  const modelSlot = new THREE.Group();
  modelSlot.add(fallback.group);
  truck.add(modelSlot);

  // VEXARO SUPPLY livery panels + plates (+X forward)
  const liveryMat = new THREE.MeshStandardMaterial({
    map: createDeliveryVanLiveryTexture(anisotropy),
    roughness: 0.48,
    metalness: 0.08,
    envMapIntensity: 0.32,
  });
  const liveryL = new THREE.Mesh(new THREE.PlaneGeometry(3.55, 1.65), liveryMat);
  liveryL.rotation.y = Math.PI;
  liveryL.position.set(-0.78, 1.58, -1.13);
  const liveryR = new THREE.Mesh(new THREE.PlaneGeometry(3.55, 1.65), liveryMat);
  liveryR.position.set(-0.78, 1.58, 1.13);

  const plateTex = createLicensePlateTexture('DL 1C VX409', anisotropy);
  const plateMat = new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.4 });
  const frontPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.12), plateMat);
  frontPlate.rotation.y = Math.PI / 2;
  frontPlate.position.set(2.86, 0.48, 0);
  const rearPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.12), plateMat);
  rearPlate.rotation.y = -Math.PI / 2;
  rearPlate.position.set(-2.76, 0.56, 0);

  truck.add(liveryL, liveryR, frontPlate, rearPlate);
  addContactShadow(truck, 6.2, 2.55, 0.015, 0.44);

  const hazardMats = [...fallback.hazardMats];
  const brakeMats = [...fallback.brakeMats];
  const wheels = [...fallback.wheels];

  void loadVehicleGlbTemplate('delivery_van').then((tpl) => {
    if (!tpl) return;
    const loaded = prepareLoadedVehicleClone(tpl, fallback.targetLength, '#f8fafc');
    modelSlot.clear();
    modelSlot.add(loaded.root);
    if (loaded.wheels.length > 0) {
      wheels.length = 0;
      wheels.push(...loaded.wheels);
    }
    if (loaded.hazardMats.length > 0) {
      hazardMats.length = 0;
      hazardMats.push(...loaded.hazardMats);
    }
    if (loaded.brakeMats.length > 0) {
      brakeMats.length = 0;
      brakeMats.push(...loaded.brakeMats);
    }
  });

  return { group: truck, hazardMats, brakeMats, wheels };
}

export type CustomerEmoteKind = 'thought' | 'happy' | 'angry' | 'expensive' | 'full_queue';

let cachedEmoteMats: Record<CustomerEmoteKind, THREE.SpriteMaterial> | null = null;
export function getSharedEmoteMaterials(): Record<CustomerEmoteKind, THREE.SpriteMaterial> {
  if (!cachedEmoteMats) {
    cachedEmoteMats = {
      thought: new THREE.SpriteMaterial({ map: createEmoteTexture('thought'), transparent: true, depthWrite: false }),
      happy: new THREE.SpriteMaterial({ map: createEmoteTexture('happy'), transparent: true, depthWrite: false }),
      angry: new THREE.SpriteMaterial({ map: createEmoteTexture('angry'), transparent: true, depthWrite: false }),
      expensive: new THREE.SpriteMaterial({ map: createEmoteTexture('expensive'), transparent: true, depthWrite: false }),
      full_queue: new THREE.SpriteMaterial({ map: createEmoteTexture('full_queue'), transparent: true, depthWrite: false }),
    };
  }
  return cachedEmoteMats;
}

export interface CustomerVisualHandle {
  group: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  legL: THREE.Object3D;
  legR: THREE.Object3D;
  armL: THREE.Group;
  armR: THREE.Group;
  basketGroup: THREE.Group;
  basketItemsGroup: THREE.Group;
  bagGroup: THREE.Group;
  paymentHandGroup: THREE.Group;
  cardPropMesh: THREE.Group;
  cashPropMesh: THREE.Group;
  paymentHitbox: THREE.Mesh;
  trolleyGroup: THREE.Group;
  trolleyItemsGroup: THREE.Group;
  trolleyWheels: THREE.Object3D[];
  umbrellaGroup: THREE.Group;
  emoteSprite: THREE.Sprite;
}

function buildRealisticLeg(pantsMat: THREE.Material, shoeMat: THREE.Material, soleMat: THREE.Material): THREE.Group {
  const leg = new THREE.Group();
  const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.25, 6, 12), pantsMat);
  thigh.position.y = -0.19;
  const calf = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.26, 6, 12), pantsMat);
  calf.position.y = -0.54;

  const shoe = new THREE.Group();
  shoe.position.set(0, -0.76, 0.032);
  const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.11, 6, 10), shoeMat);
  upper.rotation.x = Math.PI / 2;
  upper.scale.set(1.15, 1.0, 0.78);
  upper.position.y = 0.025;
  const heel = new THREE.Mesh(new THREE.CylinderGeometry(0.054, 0.058, 0.065, 10), shoeMat);
  heel.position.set(0, 0.035, -0.045);
  const sole = new THREE.Mesh(new THREE.CapsuleGeometry(0.059, 0.118, 6, 10), soleMat);
  sole.rotation.x = Math.PI / 2;
  sole.scale.set(1.16, 1.0, 0.34);
  sole.position.y = -0.008;
  shoe.add(upper, heel, sole);

  leg.add(thigh, calf, shoe);
  return leg;
}

function buildRealisticHead(
  skinMat: THREE.Material,
  hairMat: THREE.Material,
  hairStyle: CustomerAppearance['hairStyle'] | 'staff_cap',
  capMat?: THREE.Material,
): THREE.Group {
  const head = new THREE.Group();
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.116, 16, 12), skinMat);
  cranium.scale.set(0.92, 1.08, 0.98);
  cranium.position.y = 0.03;

  const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.086, 12, 10), skinMat);
  jaw.scale.set(0.88, 0.85, 0.92);
  jaw.position.set(0, -0.04, 0.015);
  head.add(cranium, jaw);

  const earGeo = new THREE.SphereGeometry(0.025, 8, 8);
  [-0.106, 0.106].forEach((ex) => {
    const ear = new THREE.Mesh(earGeo, skinMat);
    ear.scale.set(0.48, 1.05, 0.72);
    ear.position.set(ex, 0.015, -0.01);
    head.add(ear);
  });

  // Almond eyes + iris + brows + sculpted nose + natural lip contour
  const scleraMat = new THREE.MeshBasicMaterial({ color: '#f8fafc' });
  const irisMat = new THREE.MeshBasicMaterial({ color: '#3b2f2f' });
  const pupilMat = new THREE.MeshBasicMaterial({ color: '#0f172a' });
  [-0.042, 0.042].forEach((ex) => {
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), scleraMat);
    sclera.scale.set(1.15, 0.72, 0.45);
    sclera.position.set(ex, 0.032, 0.104);
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 8), irisMat);
    iris.scale.set(1, 1, 0.4);
    iris.position.set(ex, 0.032, 0.109);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.006, 6, 6), pupilMat);
    pupil.position.set(ex, 0.032, 0.112);
    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.0055, 0.028, 4, 6), hairMat);
    brow.rotation.z = Math.PI / 2 + (ex < 0 ? 0.08 : -0.08);
    brow.position.set(ex, 0.056, 0.108);
    head.add(sclera, iris, pupil, brow);
  });

  const nose = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.024, 4, 8), skinMat);
  nose.rotation.x = -0.25;
  nose.position.set(0, 0.006, 0.114);
  const mouth = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.006, 0.032, 4, 6),
    new THREE.MeshStandardMaterial({ color: '#8f473c', roughness: 0.55 }),
  );
  mouth.rotation.z = Math.PI / 2;
  mouth.position.set(0, -0.052, 0.102);
  head.add(nose, mouth);

  if (hairStyle === 'cap' || hairStyle === 'staff_cap') {
    const hatMat = capMat ?? hairMat;
    const crown = new THREE.Mesh(
      new THREE.SphereGeometry(0.124, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
      hatMat,
    );
    crown.scale.set(0.95, 1.0, 1.04);
    crown.position.set(0, 0.05, -0.005);
    const visor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.115, 0.125, 0.018, 14, 1, false, -Math.PI * 0.42, Math.PI * 0.84),
      hatMat,
    );
    visor.position.set(0, 0.068, 0.065);
    visor.rotation.x = 0.14;
    const backHair = new THREE.Mesh(new THREE.SphereGeometry(0.105, 12, 8), hairMat);
    backHair.scale.set(0.9, 0.72, 0.7);
    backHair.position.set(0, 0.01, -0.04);
    head.add(crown, visor, backHair);
  } else if (hairStyle === 'bob') {
    const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.126, 16, 12), hairMat);
    hairCap.scale.set(0.98, 1.06, 1.04);
    hairCap.position.set(0, 0.048, -0.015);
    const hairCurtain = new THREE.Mesh(
      new THREE.CylinderGeometry(0.122, 0.132, 0.18, 14, 1, false, Math.PI * 0.65, Math.PI * 1.7),
      hairMat,
    );
    hairCurtain.position.set(0, -0.025, -0.012);
    head.add(hairCap, hairCurtain);
  } else if (hairStyle === 'tall') {
    const hairBase = new THREE.Mesh(
      new THREE.SphereGeometry(0.12, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
      hairMat,
    );
    hairBase.position.set(0, 0.048, -0.01);
    const quiff = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.08, 6, 10), hairMat);
    quiff.rotation.x = Math.PI / 2 - 0.25;
    quiff.position.set(0, 0.145, 0.01);
    head.add(hairBase, quiff);
  } else {
    const hairCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.121, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.64),
      hairMat,
    );
    hairCap.scale.set(0.94, 1.02, 1.02);
    hairCap.position.set(0, 0.045, -0.012);
    head.add(hairCap);
  }

  return head;
}

function buildRealisticArm(shirtMat: THREE.Material, skinMat: THREE.Material, isLeft: boolean): THREE.Group {
  const arm = new THREE.Group();
  const deltoid = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 8), shirtMat);
  const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.155, 6, 10), shirtMat);
  sleeve.position.y = -0.115;
  const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.175, 6, 10), skinMat);
  forearm.position.set(isLeft ? 0.008 : -0.008, -0.32, 0.018);
  forearm.rotation.x = -0.08;
  const hand = new THREE.Mesh(new THREE.CapsuleGeometry(0.031, 0.036, 6, 8), skinMat);
  hand.scale.set(0.75, 1.0, 1.15);
  hand.position.set(isLeft ? 0.01 : -0.01, -0.455, 0.032);
  arm.add(deltoid, sleeve, forearm, hand);
  return arm;
}

export function createCustomerGroup(appearance: CustomerAppearance): CustomerVisualHandle {
  const group = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: appearance.skinColor, roughness: 0.58 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: appearance.shirtColor, roughness: 0.7 });
  const shirtAccentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(appearance.shirtColor).multiplyScalar(0.76),
    roughness: 0.75,
  });
  const pantsMat = new THREE.MeshStandardMaterial({ color: appearance.pantsColor, roughness: 0.78 });
  const hairMat = new THREE.MeshStandardMaterial({ color: appearance.hairColor, roughness: 0.65 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.52 });
  const soleMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.74 });
  const beltMat = new THREE.MeshStandardMaterial({ color: '#27272a', roughness: 0.44, metalness: 0.35 });

  // Ground contact shadow disc
  const shadowDisc = addContactShadow(group, 0.72, 0.72, 0.006, 0.32);

  // Articulated realistic legs (hip pivot at y = 0.79)
  const legL = buildRealisticLeg(pantsMat, shoeMat, soleMat);
  legL.position.set(-0.095, 0.79, 0);
  const legR = buildRealisticLeg(pantsMat, shoeMat, soleMat);
  legR.position.set(0.095, 0.79, 0);

  // Sculpted Anatomical Torso (pelvis, tapered ribcage, collar, jacket lapels, neck)
  const torso = new THREE.Group();
  torso.position.y = 0.79;
  const pelvis = new THREE.Mesh(new THREE.CapsuleGeometry(0.088, 0.14, 6, 12), pantsMat);
  pelvis.rotation.z = Math.PI / 2;
  pelvis.scale.set(1.0, 1.0, 0.85);
  pelvis.position.y = 0.01;

  const ribcage = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.135, 0.46, 16), shirtMat);
  ribcage.scale.set(1.16, 1.0, 0.68);
  ribcage.position.y = 0.28;

  const shoulderBridge = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.26, 6, 12), shirtMat);
  shoulderBridge.rotation.z = Math.PI / 2;
  shoulderBridge.scale.set(1.0, 1.0, 0.78);
  shoulderBridge.position.y = 0.49;

  const waistBelt = new THREE.Mesh(new THREE.CylinderGeometry(0.142, 0.144, 0.055, 16), beltMat);
  waistBelt.scale.set(1.15, 1.0, 0.72);
  waistBelt.position.y = 0.055;
  const buckle = new THREE.Mesh(
    new THREE.BoxGeometry(0.052, 0.042, 0.018),
    new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.72, roughness: 0.28 }),
  );
  buckle.position.set(0, 0.055, 0.108);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.02, 8, 14), shirtAccentMat);
  collar.rotation.x = Math.PI / 2 - 0.18;
  collar.position.set(0, 0.545, 0.01);

  [-0.038, 0.038].forEach((lx) => {
    const lapel = new THREE.Mesh(new THREE.CapsuleGeometry(0.016, 0.22, 4, 8), shirtAccentMat);
    lapel.position.set(lx, 0.39, 0.106);
    lapel.rotation.z = lx < 0 ? -0.14 : 0.14;
    torso.add(lapel);
  });

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.058, 0.11, 12), skinMat);
  neck.position.y = 0.6;
  torso.add(pelvis, ribcage, shoulderBridge, waistBelt, buckle, collar, neck);

  // Articulated Realistic Head
  const head = buildRealisticHead(skinMat, hairMat, appearance.hairStyle);
  head.position.y = 1.5;

  // Articulated Arms
  const armL = buildRealisticArm(shirtMat, skinMat, true);
  armL.position.set(-0.225, 1.3, 0);
  const armR = buildRealisticArm(shirtMat, skinMat, false);
  armR.position.set(0.225, 1.3, 0);

  // Shopping basket carried on right forearm
  const basketGroup = createBasketMesh('#2c4866');
  basketGroup.position.set(0.03, -0.5, 0.08);
  basketGroup.rotation.y = Math.PI / 2;
  basketGroup.visible = false;
  const basketItemsGroup = new THREE.Group();
  basketItemsGroup.position.set(0, 0.03, 0);
  basketGroup.add(basketItemsGroup);
  armR.add(basketGroup);

  // Payment prop held in customer's extended right hand at checkout (Card or Rupee Notes)
  const paymentHandGroup = new THREE.Group();
  paymentHandGroup.position.set(-0.01, -0.46, 0.075);
  paymentHandGroup.visible = false;

  const cardPropMesh = new THREE.Group();
  const cardCanvas = document.createElement('canvas');
  cardCanvas.width = 160;
  cardCanvas.height = 104;
  const cardCtx = cardCanvas.getContext('2d');
  if (cardCtx) {
    const cg = cardCtx.createLinearGradient(0, 0, 160, 104);
    cg.addColorStop(0, '#0f172a');
    cg.addColorStop(1, '#0284c7');
    cardCtx.fillStyle = cg;
    cardCtx.fillRect(0, 0, 160, 104);
    cardCtx.fillStyle = '#facc15';
    cardCtx.fillRect(18, 36, 26, 20);
    cardCtx.fillStyle = '#e0f2fe';
    cardCtx.font = 'bold 13px sans-serif';
    cardCtx.fillText('VEXARO BANK', 18, 22);
    cardCtx.font = 'bold 12px monospace';
    cardCtx.fillText('•••• 4821', 18, 84);
  }
  const cardTex = new THREE.CanvasTexture(cardCanvas);
  cardTex.colorSpace = THREE.SRGBColorSpace;
  const cardBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.072, 0.008, 0.112),
    new THREE.MeshStandardMaterial({ map: cardTex, roughness: 0.25, metalness: 0.35 }),
  );
  const cardChip = new THREE.Mesh(
    new THREE.BoxGeometry(0.018, 0.01, 0.022),
    new THREE.MeshStandardMaterial({ color: '#c9a13b', roughness: 0.26, metalness: 0.78 }),
  );
  cardChip.position.set(-0.014, 0.001, 0.018);
  cardPropMesh.add(cardBody, cardChip);
  cardPropMesh.visible = false;

  const cashPropMesh = new THREE.Group();
  const handNotes: Array<{ label: string; bg: string; accent: string }> = [
    { label: '₹500', bg: '#a89ab8', accent: '#6d28d9' },
    { label: '₹200', bg: '#f0a35e', accent: '#c2410c' },
    { label: '₹100', bg: '#9b8ce8', accent: '#4338ca' },
  ];
  handNotes.forEach((hn, nIdx) => {
    const nTex = getRupeeDenomTexture(hn.label, hn.bg, hn.accent);
    const note = new THREE.Mesh(
      new THREE.BoxGeometry(0.078, 0.006, 0.148),
      new THREE.MeshStandardMaterial({ map: nTex, roughness: 0.68 }),
    );
    note.position.set((nIdx - 1) * 0.007, nIdx * 0.005, nIdx * 0.005);
    note.rotation.y = (nIdx - 1) * 0.09;
    cashPropMesh.add(note);
  });
  cashPropMesh.visible = false;

  const paymentHitbox = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.36, 0.36),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  paymentHitbox.position.set(0, 0, 0.03);
  paymentHitbox.userData = { interactType: 'customer_payment', customerId: '' };
  paymentHitbox.layers.set(1);

  paymentHandGroup.add(cardPropMesh, cashPropMesh, paymentHitbox);
  armR.add(paymentHandGroup);

  // Retail shopping carrier bag held in left hand after checkout
  const bagGroup = new THREE.Group();
  const bagPaperMat = new THREE.MeshStandardMaterial({ color: '#059669', roughness: 0.72 });
  const bagStripeMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.55 });
  const bagCordMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.7 });
  const bagBody = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 0.14), bagPaperMat);
  bagBody.position.set(0, -0.14, 0);
  bagBody.castShadow = true;
  const bagBand = new THREE.Mesh(new THREE.BoxGeometry(0.246, 0.055, 0.146), bagStripeMat);
  bagBand.position.set(0, -0.09, 0);
  const bagHandle = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.008, 6, 12, Math.PI), bagCordMat);
  bagHandle.position.set(0, 0, 0);
  bagGroup.add(bagBody, bagBand, bagHandle);
  bagGroup.position.set(-0.04, -0.58, 0.04);
  bagGroup.rotation.y = Math.PI / 2;
  bagGroup.visible = false;
  armL.add(bagGroup);

  // Open umbrella held in left hand on rainy days
  const umbrellaGroup = new THREE.Group();
  const umbrellaPalette = ['#1d4ed8', '#0f766e', '#be123c', '#334155', '#6d28d9'];
  const umbrellaColor = umbrellaPalette[Math.abs(appearance.shirtColor.charCodeAt(1) || 0) % umbrellaPalette.length];
  const shaftMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.4, metalness: 0.65 });
  const canopyMat = new THREE.MeshStandardMaterial({
    color: umbrellaColor,
    roughness: 0.42,
    metalness: 0.08,
    side: THREE.DoubleSide,
  });
  const handleMesh = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.009, 6, 10, Math.PI), shaftMat);
  handleMesh.position.set(0, -0.02, 0);
  handleMesh.rotation.z = Math.PI;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.88, 8), shaftMat);
  shaft.position.set(0, 0.42, 0);
  const canopyDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.56, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.42),
    canopyMat,
  );
  canopyDome.scale.set(1, 0.48, 1);
  canopyDome.position.set(0, 0.78, 0);
  const finial = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.07, 8), shaftMat);
  finial.position.set(0, 1.07, 0);
  umbrellaGroup.add(handleMesh, shaft, canopyDome, finial);
  umbrellaGroup.position.set(-0.01, -0.45, 0.05);
  umbrellaGroup.rotation.x = 0.65;
  umbrellaGroup.visible = false;
  armL.add(umbrellaGroup);

  // 4-Wheeled Chrome Retail Shopping Trolley pushed forward (+Z)
  const trolleyGroup = new THREE.Group();
  trolleyGroup.visible = false;
  const trolleyChromeMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.22, metalness: 0.85 });
  const trolleyAccentMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.4 });
  const trolleyWireMat = new THREE.MeshStandardMaterial({
    color: '#e2e8f0',
    roughness: 0.28,
    metalness: 0.75,
    wireframe: true,
  });

  // Lower U-chassis frame + bottom wire tray
  const chassisBarL = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.56, 8), trolleyChromeMat);
  chassisBarL.rotation.x = Math.PI / 2;
  chassisBarL.position.set(-0.2, 0.14, 0.64);
  const chassisBarR = chassisBarL.clone();
  chassisBarR.position.x = 0.2;
  const lowerTray = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.018, 0.48), trolleyChromeMat);
  lowerTray.position.set(0, 0.16, 0.64);

  // Rear upright posts + red push handle bar at z = 0.34, y = 0.96
  [-0.2, 0.2].forEach((px) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.014, 0.84, 8), trolleyChromeMat);
    post.position.set(px, 0.55, 0.38);
    post.rotation.x = -0.1;
    trolleyGroup.add(post);
  });
  const pushHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.44, 10), trolleyAccentMat);
  pushHandle.rotation.z = Math.PI / 2;
  pushHandle.position.set(0, 0.96, 0.34);

  // Main wire basket cage (centered at z = 0.66, y = 0.72)
  const basketFloor = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.018, 0.48), trolleyChromeMat);
  basketFloor.position.set(0, 0.56, 0.66);
  const basketCage = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.34, 0.5), trolleyWireMat);
  basketCage.position.set(0, 0.73, 0.66);
  const topRimF = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.024, 0.024), trolleyAccentMat);
  topRimF.position.set(0, 0.9, 0.91);
  const topRimB = topRimF.clone();
  topRimB.position.z = 0.41;
  const topRimL = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.024, 0.52), trolleyAccentMat);
  topRimL.position.set(-0.22, 0.9, 0.66);
  const topRimR = topRimL.clone();
  topRimR.position.x = 0.22;

  const trolleyItemsGroup = new THREE.Group();
  trolleyItemsGroup.position.set(0, 0.58, 0.66);

  const trolleyWheels: THREE.Object3D[] = [];
  const wheelMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.78 });
  const casterWheelGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.026, 12);
  casterWheelGeo.rotateZ(Math.PI / 2);
  [
    [-0.2, 0.42],
    [0.2, 0.42],
    [-0.2, 0.88],
    [0.2, 0.88],
  ].forEach(([wx, wz]) => {
    const fork = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.06, 0.03), trolleyChromeMat);
    fork.position.set(wx, 0.095, wz);
    const wMesh = new THREE.Mesh(casterWheelGeo, wheelMat);
    wMesh.position.set(wx, 0.045, wz);
    trolleyWheels.push(wMesh);
    trolleyGroup.add(fork, wMesh);
  });

  trolleyGroup.add(
    chassisBarL,
    chassisBarR,
    lowerTray,
    pushHandle,
    basketFloor,
    basketCage,
    topRimF,
    topRimB,
    topRimL,
    topRimR,
    trolleyItemsGroup,
  );
  addContactShadow(trolleyGroup, 0.58, 0.68, 0.005, 0.24);

  const emoteSprite = new THREE.Sprite(getSharedEmoteMaterials().thought);
  emoteSprite.position.set(0, 2.02, 0);
  emoteSprite.scale.set(0.56, 0.56, 1);
  emoteSprite.visible = false;

  group.add(legL, legR, torso, head, armL, armR, trolleyGroup, emoteSprite);
  group.scale.setScalar(appearance.heightScale);
  group.traverse((c) => {
    const mesh = c as THREE.Mesh;
    if (mesh.isMesh && mesh !== shadowDisc && (mesh.material as THREE.Material).depthWrite !== false) {
      mesh.castShadow = true;
    }
  });

  return {
    group,
    torso,
    head,
    legL,
    legR,
    armL,
    armR,
    basketGroup,
    basketItemsGroup,
    bagGroup,
    paymentHandGroup,
    cardPropMesh,
    cashPropMesh,
    paymentHitbox,
    trolleyGroup,
    trolleyItemsGroup,
    trolleyWheels,
    umbrellaGroup,
    emoteSprite,
  };
}

export function createRealisticRemotePlayerGroup(colorHex: string, cardboardTex: THREE.CanvasTexture): {
  group: THREE.Group;
  heldBox: THREE.Mesh;
} {
  const group = new THREE.Group();
  const shirtMat = new THREE.MeshStandardMaterial({ color: colorHex || '#0ea5e9', roughness: 0.65 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.8 });
  const skinMat = new THREE.MeshStandardMaterial({ color: '#e0a984', roughness: 0.58 });
  const hairMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.72 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.5 });
  const soleMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.72 });

  const legL = buildRealisticLeg(pantsMat, shoeMat, soleMat);
  legL.position.set(-0.095, 0.79, 0);
  const legR = buildRealisticLeg(pantsMat, shoeMat, soleMat);
  legR.position.set(0.095, 0.79, 0);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.135, 0.48, 14), shirtMat);
  torso.scale.set(1.16, 1.0, 0.68);
  torso.position.y = 1.06;
  const shoulder = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.26, 6, 10), shirtMat);
  shoulder.rotation.z = Math.PI / 2;
  shoulder.scale.set(1, 1, 0.76);
  shoulder.position.y = 1.28;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.056, 0.1, 10), skinMat);
  neck.position.y = 1.38;

  const head = buildRealisticHead(skinMat, hairMat, 'staff_cap', shirtMat);
  head.position.y = 1.5;
  const armL = buildRealisticArm(shirtMat, skinMat, true);
  armL.position.set(-0.22, 1.28, 0);
  const armR = buildRealisticArm(shirtMat, skinMat, false);
  armR.position.set(0.22, 1.28, 0);

  const heldBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.38, 0.28, 0.32),
    new THREE.MeshStandardMaterial({ map: cardboardTex, roughness: 0.8 }),
  );
  heldBox.position.set(0, 1.08, -0.35);
  heldBox.visible = false;

  group.add(legL, legR, torso, shoulder, neck, head, armL, armR, heldBox);
  return { group, heldBox };
}

export interface FirstPersonHandsHandle {
  group: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  heldBoxVisual: CardboardBoxVisual;
  heldItemsGroup: THREE.Group;
}

export function createFirstPersonHandsGroup(cardboardTex: THREE.CanvasTexture): FirstPersonHandsHandle {
  const group = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: '#dba47e', roughness: 0.62 });
  const cuffMat = new THREE.MeshStandardMaterial({ color: '#0f766e', roughness: 0.72 });
  const watchMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.3, metalness: 0.6 });

  const makeArm = (side: -1 | 1) => {
    const arm = new THREE.Group();
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.052, 0.24, 10), cuffMat);
    sleeve.rotation.x = Math.PI / 2;
    sleeve.position.set(0, 0, 0.14);
    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.044, 0.22, 10), skinMat);
    forearm.rotation.x = Math.PI / 2;
    forearm.position.set(0, 0, -0.05);
    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.038, 0.095), skinMat);
    palm.position.set(0, 0, -0.19);
    const fingers = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.032, 0.055), skinMat);
    fingers.position.set(0, -0.008, -0.255);
    fingers.rotation.x = 0.28;
    const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.026, 0.052), skinMat);
    thumb.position.set(-side * 0.042, 0.014, -0.17);
    arm.add(sleeve, forearm, palm, fingers, thumb);
    if (side === -1) {
      const watch = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.028, 12), watchMat);
      watch.rotation.x = Math.PI / 2;
      watch.position.set(0, 0.002, -0.12);
      arm.add(watch);
    }
    return arm;
  };

  const leftArm = makeArm(-1);
  leftArm.position.set(-0.28, -0.44, -0.28);
  leftArm.rotation.set(0.28, -0.16, 0.08);

  const rightArm = makeArm(1);
  rightArm.position.set(0.28, -0.44, -0.28);
  rightArm.rotation.set(0.28, 0.16, -0.08);

  // Held open cardboard box positioned cleanly in lower-center of view (not obstructing center!)
  const heldBoxVisual = createCardboardBoxGroup('held', cardboardTex);
  heldBoxVisual.group.scale.setScalar(0.84);
  heldBoxVisual.group.position.set(0, -0.34, -0.52);
  heldBoxVisual.group.rotation.x = 0.16;
  setCardboardBoxFlaps(heldBoxVisual, true);
  heldBoxVisual.group.visible = false;

  group.add(leftArm, rightArm, heldBoxVisual.group);
  return {
    group,
    leftArm,
    rightArm,
    heldBoxVisual,
    heldItemsGroup: heldBoxVisual.innerItemsGroup,
  };
}

export function createDecorObject(
  decorId: string,
  anisotropy: number,
  backWallZ = -3.92,
): { group: THREE.Group; clockHands?: { hour: THREE.Mesh; minute: THREE.Mesh } } {
  const group = new THREE.Group();

  if (decorId === 'decor_potted_plant') {
    const pot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.18, 0.36, 12),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.4 }),
    );
    pot.position.y = 0.18;
    const soil = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.22, 0.04, 12),
      new THREE.MeshStandardMaterial({ color: '#3f2e21', roughness: 0.95 }),
    );
    soil.position.y = 0.35;
    const leafMat = new THREE.MeshStandardMaterial({ color: '#2e7d32', roughness: 0.55 });
    group.add(pot, soil);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.02, 0.45, 6), leafMat);
      stem.position.set(Math.cos(a) * 0.08, 0.56, Math.sin(a) * 0.08);
      stem.rotation.z = -Math.cos(a) * 0.35;
      stem.rotation.x = Math.sin(a) * 0.35;
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), leafMat);
      leaf.scale.set(1.2, 0.22, 1.5);
      leaf.position.set(Math.cos(a) * 0.22, 0.78 + (i % 2) * 0.1, Math.sin(a) * 0.22);
      group.add(stem, leaf);
    }
    group.position.set(3.5, 0, 3.6);
  } else if (decorId === 'decor_flower_pot') {
    const pot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.1, 0.2, 10),
      new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.75 }),
    );
    pot.position.y = 0.1;
    const foliage = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 8, 6),
      new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.7 }),
    );
    foliage.position.y = 0.24;
    group.add(pot, foliage);
    for (let i = 0; i < 4; i++) {
      const fl = new THREE.Mesh(
        new THREE.SphereGeometry(0.045, 6, 6),
        new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? '#f43f5e' : '#fbbf24', roughness: 0.5 }),
      );
      fl.position.set(Math.cos(i * 1.6) * 0.1, 0.34, Math.sin(i * 1.6) * 0.1);
      group.add(fl);
    }
    group.position.set(-3.5, 0, 3.6);
  } else if (decorId === 'decor_wall_clock') {
    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.28, 0.06, 20),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.35, metalness: 0.5 }),
    );
    rim.rotation.x = Math.PI / 2;
    const face = new THREE.Mesh(
      new THREE.CircleGeometry(0.24, 20),
      new THREE.MeshStandardMaterial({ map: createClockFaceTexture(anisotropy), roughness: 0.4 }),
    );
    face.position.z = 0.032;
    const hour = new THREE.Mesh(
      new THREE.BoxGeometry(0.02, 0.12, 0.01),
      new THREE.MeshBasicMaterial({ color: '#0f172a' }),
    );
    hour.geometry.translate(0, 0.05, 0);
    hour.position.z = 0.038;
    const minute = new THREE.Mesh(
      new THREE.BoxGeometry(0.014, 0.17, 0.01),
      new THREE.MeshBasicMaterial({ color: '#dc2626' }),
    );
    minute.geometry.translate(0, 0.075, 0);
    minute.position.z = 0.042;
    group.add(rim, face, hour, minute);
    group.position.set(-2.2, 2.55, backWallZ);
    return { group, clockHands: { hour, minute } };
  } else if (decorId === 'decor_poster_fresh' || decorId === 'decor_painting_harvest') {
    const isPoster = decorId === 'decor_poster_fresh';
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(0.92, 1.15, 0.04),
      new THREE.MeshStandardMaterial({ color: isPoster ? '#1e293b' : '#78350f', roughness: 0.5 }),
    );
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 320;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = isPoster ? '#ecfdf5' : '#fef3c7';
    ctx.fillRect(0, 0, 256, 320);
    ctx.fillStyle = isPoster ? '#15803d' : '#b45309';
    ctx.beginPath();
    ctx.arc(128, 130, 68, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1f2937';
    ctx.font = 'bold 26px Outfit, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(isPoster ? 'FRESH MARKET' : 'HARVEST', 128, 250);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const art = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 1.05), new THREE.MeshStandardMaterial({ map: tex }));
    art.position.z = 0.024;
    frame.add(art);
    group.add(frame);
    if (isPoster) {
      group.position.set(-3.92, 1.85, -1.2);
      group.rotation.y = Math.PI / 2;
    } else {
      group.position.set(3.92, 2.05, -2.6);
      group.rotation.y = -Math.PI / 2;
    }
  } else if (decorId === 'decor_waiting_chair') {
    const wood = new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.55 });
    const legMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.4, metalness: 0.5 });
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.06, 0.42), wood);
    seat.position.y = 0.45;
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.38, 0.05), wood);
    back.position.set(0, 0.68, -0.18);
    group.add(seat, back);
    [-0.48, 0.48].forEach((lx) => {
      [-0.16, 0.16].forEach((lz) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.45, 0.05), legMat);
        leg.position.set(lx, 0.225, lz);
        group.add(leg);
      });
    });
    group.position.set(-3.45, 0, 1.8);
    group.rotation.y = Math.PI / 2;
  } else if (decorId === 'decor_bistro_table') {
    const wood = new THREE.MeshStandardMaterial({ color: '#a16207', roughness: 0.5 });
    const iron = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.4, metalness: 0.6 });
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.04, 16), wood);
    top.position.y = 0.75;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.72, 10), iron);
    pole.position.y = 0.38;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.04, 12), iron);
    base.position.y = 0.02;
    group.add(top, pole, base);
    group.position.set(-3.2, 0, 2.75);
  } else if (decorId === 'decor_led_strips') {
    const ledMat = new THREE.MeshBasicMaterial({ color: '#38bdf8' });
    const depthLen = backWallZ < -5 ? 10.6 : 7.2;
    const centerZ = backWallZ < -5 ? -1.75 : 0;
    const stripL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, depthLen), ledMat);
    stripL.position.set(-3.88, 3.25, centerZ);
    const stripR = stripL.clone();
    stripR.position.x = 3.88;
    group.add(stripL, stripR);
  } else if (decorId === 'decor_neon_open') {
    const backing = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.42, 0.05),
      new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.4 }),
    );
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#09090b';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#fb923c';
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, 492, 108);
    ctx.fillStyle = '#fed7aa';
    ctx.font = 'bold 54px Outfit, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('FRESH MARKET', 256, 66);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(1.44, 0.36), new THREE.MeshBasicMaterial({ map: tex }));
    face.position.z = 0.03;
    backing.add(face);
    group.add(backing);
    group.position.set(1.6, 2.55, backWallZ);
  }

  return { group };
}

export function createPlaceableDecorGroup(
  fixtureId: string,
  catalogId: string,
  shopName: string,
  anisotropy: number,
): THREE.Group {
  const group = new THREE.Group();
  const def = getFurnitureById(catalogId);
  const variant = def?.variant ?? 'plant';

  if (variant === 'plant') {
    const pot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.18, 0.38, 14),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.35 }),
    );
    pot.position.y = 0.19;
    pot.castShadow = true;
    const soil = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.22, 0.04, 14),
      new THREE.MeshStandardMaterial({ color: '#3f2e21', roughness: 0.95 }),
    );
    soil.position.y = 0.37;
    const leafMat = new THREE.MeshStandardMaterial({ color: '#2e7d32', roughness: 0.55 });
    group.add(pot, soil);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.02, 0.45, 6), leafMat);
      stem.position.set(Math.cos(a) * 0.08, 0.58, Math.sin(a) * 0.08);
      stem.rotation.z = -Math.cos(a) * 0.35;
      stem.rotation.x = Math.sin(a) * 0.35;
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), leafMat);
      leaf.scale.set(1.2, 0.22, 1.5);
      leaf.position.set(Math.cos(a) * 0.22, 0.8 + (i % 2) * 0.1, Math.sin(a) * 0.22);
      leaf.castShadow = true;
      group.add(stem, leaf);
    }
  } else if (variant === 'flowers') {
    const pot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.13, 0.24, 12),
      new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.72 }),
    );
    pot.position.y = 0.12;
    pot.castShadow = true;
    const foliage = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.18, 1),
      new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.7 }),
    );
    foliage.position.y = 0.3;
    group.add(pot, foliage);
    for (let i = 0; i < 6; i++) {
      const fl = new THREE.Mesh(
        new THREE.SphereGeometry(0.05, 6, 6),
        new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? '#f43f5e' : '#fbbf24', roughness: 0.48 }),
      );
      fl.position.set(Math.cos(i * 1.05) * 0.12, 0.42 + (i % 2) * 0.04, Math.sin(i * 1.05) * 0.12);
      group.add(fl);
    }
  } else if (variant === 'bench') {
    const wood = new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.5 });
    const legMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.36, metalness: 0.55 });
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.06, 0.44), wood);
    seat.position.y = 0.45;
    seat.castShadow = true;
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.38, 0.05), wood);
    back.position.set(0, 0.68, -0.19);
    group.add(seat, back);
    [-0.48, 0.48].forEach((lx) => {
      [-0.17, 0.17].forEach((lz) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.45, 0.05), legMat);
        leg.position.set(lx, 0.225, lz);
        group.add(leg);
      });
    });
  } else if (variant === 'bistro') {
    const wood = new THREE.MeshStandardMaterial({ color: '#a16207', roughness: 0.48 });
    const iron = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.38, metalness: 0.65 });
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.41, 0.41, 0.04, 18), wood);
    top.position.y = 0.75;
    top.castShadow = true;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.72, 10), iron);
    pole.position.y = 0.38;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.04, 14), iron);
    base.position.y = 0.02;
    group.add(top, pole, base);
  } else if (variant === 'trolley_bay') {
    // Nested Shopping Trolley Corral (1.28m x 0.76m)
    const chrome = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.22, metalness: 0.85 });
    const gripRed = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.42 });
    const darkRubber = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.8 });

    // Corral floor rails
    [-0.36, 0.36].forEach((rz) => {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.22, 8), chrome);
      rail.rotation.z = Math.PI / 2;
      rail.position.set(0, 0.08, rz);
      const postF = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.34, 8), chrome);
      postF.position.set(0.58, 0.17, rz);
      const postB = postF.clone();
      postB.position.x = -0.58;
      group.add(rail, postF, postB);
    });

    // 3 nested trolleys
    [-0.24, 0, 0.24].forEach((tx) => {
      const basket = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.34, 0.48), chrome);
      basket.position.set(tx, 0.66, 0);
      basket.castShadow = true;
      const lowerTray = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.03, 0.44), chrome);
      lowerTray.position.set(tx, 0.24, 0);
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.48, 8), gripRed);
      handle.rotation.x = Math.PI / 2;
      handle.position.set(tx - 0.3, 0.96, 0);
      const handlePostL = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.34, 8), chrome);
      handlePostL.position.set(tx - 0.28, 0.8, 0.22);
      const handlePostR = handlePostL.clone();
      handlePostR.position.z = -0.22;
      group.add(basket, lowerTray, handle, handlePostL, handlePostR);
      [
        [tx - 0.2, -0.2],
        [tx + 0.2, -0.2],
        [tx - 0.2, 0.2],
        [tx + 0.2, 0.2],
      ].forEach(([wx, wz]) => {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 10), darkRubber);
        wheel.rotation.x = Math.PI / 2;
        wheel.position.set(wx, 0.05, wz);
        group.add(wheel);
      });
    });
  } else {
    // Promo chalkboard A-frame stand
    const wood = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.58 });
    const boardTex = createChalkboardSignTexture(shopName, anisotropy);
    const boardMat = new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.7 });
    const panelF = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.92, 0.04), wood);
    panelF.position.set(0, 0.48, 0.14);
    panelF.rotation.x = -0.2;
    panelF.castShadow = true;
    const panelFace = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.76), boardMat);
    panelFace.position.z = 0.022;
    panelF.add(panelFace);
    const panelB = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.92, 0.04), wood);
    panelB.position.set(0, 0.48, -0.14);
    panelB.rotation.x = 0.2;
    group.add(panelF, panelB);
  }

  const w = def?.width ?? 0.65;
  const d = def?.depth ?? 0.65;
  const h = def?.height ?? 0.95;
  const hitbox = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.1, h + 0.1, d + 0.1),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitbox.position.y = h * 0.5;
  hitbox.userData = { interactType: 'decor', fixtureId, catalogId };
  hitbox.layers.set(1);
  group.add(hitbox);

  return group;
}

export interface PlacementGhostHandle {
  group: THREE.Group;
  boxMat: THREE.MeshBasicMaterial;
  outlineMat: THREE.LineBasicMaterial;
  arrowMat: THREE.MeshBasicMaterial;
  setDimensions: (w: number, h: number, d: number) => void;
  setValid: (valid: boolean) => void;
}

export function createPlacementGhostGroup(): PlacementGhostHandle {
  const group = new THREE.Group();
  const boxMat = new THREE.MeshBasicMaterial({
    color: '#22c55e',
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
  });
  const outlineMat = new THREE.LineBasicMaterial({ color: '#4ade80' });
  const arrowMat = new THREE.MeshBasicMaterial({
    color: '#4ade80',
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
  });

  const body = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), boxMat);
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), outlineMat);
  const arrowGeo = new THREE.ConeGeometry(0.16, 0.34, 3);
  arrowGeo.rotateX(Math.PI / 2);
  const arrow = new THREE.Mesh(arrowGeo, arrowMat);

  group.add(body, edges, arrow);
  group.visible = false;

  const setDimensions = (w: number, h: number, d: number) => {
    body.scale.set(w, h, d);
    body.position.set(0, h * 0.5, 0);
    edges.scale.set(w, h, d);
    edges.position.set(0, h * 0.5, 0);
    arrow.position.set(0, 0.06, d * 0.5 + 0.25);
  };

  const setValid = (valid: boolean) => {
    boxMat.color.set(valid ? '#22c55e' : '#ef4444');
    outlineMat.color.set(valid ? '#4ade80' : '#f87171');
    arrowMat.color.set(valid ? '#4ade80' : '#f87171');
  };

  return { group, boxMat, outlineMat, arrowMat, setDimensions, setValid };
}

export interface StaffVisualHandle {
  group: THREE.Group;
  legL: THREE.Object3D;
  legR: THREE.Object3D;
  armL: THREE.Object3D;
  armR: THREE.Object3D;
  head: THREE.Object3D;
}

export function createStaffAvatarGroup(role: StaffRoleId): StaffVisualHandle {
  const group = new THREE.Group();
  const shirtHex =
    role === 'cashier'
      ? '#047857'
      : role === 'stocker'
        ? '#d97706'
        : role === 'cleaner'
          ? '#0284c7'
          : '#1e293b';
  const apronHex =
    role === 'cashier'
      ? '#ecfdf5'
      : role === 'stocker'
        ? '#fef3c7'
        : role === 'cleaner'
          ? '#e0f2fe'
          : '#f8fafc';

  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtHex, roughness: 0.65 });
  const apronMat = new THREE.MeshStandardMaterial({ color: apronHex, roughness: 0.55 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.8 });
  const skinMat = new THREE.MeshStandardMaterial({ color: '#e0a984', roughness: 0.58 });
  const hairMat = new THREE.MeshStandardMaterial({ color: '#27272a', roughness: 0.75 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.5 });
  const soleMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.72 });

  const legL = buildRealisticLeg(pantsMat, shoeMat, soleMat);
  legL.position.set(-0.095, 0.79, 0);
  const legR = buildRealisticLeg(pantsMat, shoeMat, soleMat);
  legR.position.set(0.095, 0.79, 0);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.135, 0.46, 14), shirtMat);
  torso.scale.set(1.16, 1.0, 0.68);
  torso.position.y = 1.05;
  torso.castShadow = true;

  const shoulder = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.26, 6, 10), shirtMat);
  shoulder.rotation.z = Math.PI / 2;
  shoulder.scale.set(1, 1, 0.76);
  shoulder.position.y = 1.27;

  const apron = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.165, 0.42, 12, 1, false, -0.75, 1.5), apronMat);
  apron.scale.set(1.12, 1.0, 0.72);
  apron.position.y = 0.94;

  const badge = new THREE.Mesh(
    new THREE.BoxGeometry(0.1, 0.045, 0.016),
    new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.3, metalness: 0.45 }),
  );
  badge.position.set(0.095, 1.15, 0.118);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.056, 0.1, 10), skinMat);
  neck.position.y = 1.37;

  const head = buildRealisticHead(skinMat, hairMat, 'staff_cap', shirtMat);
  head.position.y = 1.49;

  const armL = buildRealisticArm(shirtMat, skinMat, true);
  armL.position.set(-0.22, 1.27, 0);
  const armR = buildRealisticArm(shirtMat, skinMat, false);
  armR.position.set(0.22, 1.27, 0);

  group.add(legL, legR, torso, shoulder, apron, badge, neck, head, armL, armR);
  group.traverse((c) => {
    if ((c as THREE.Mesh).isMesh) {
      c.castShadow = true;
    }
  });
  return { group, legL, legR, armL, armR, head };
}

export function createCctvCameraGroup(): THREE.Group {
  const group = new THREE.Group();
  const bracketMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.42, metalness: 0.65 });
  const housingMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.35, metalness: 0.22 });
  const lensMat = new THREE.MeshPhysicalMaterial({
    color: '#0f172a',
    roughness: 0.08,
    metalness: 0.25,
    clearcoat: 1.0,
    reflectivity: 0.9,
  });
  const redLedMat = new THREE.MeshBasicMaterial({ color: '#ef4444' });

  // Ceiling/wall mounting plate + swivel neck
  const mountPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.1, 0.036, 12), bracketMat);
  mountPlate.position.y = -0.018;
  const armStem = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.16, 10), bracketMat);
  armStem.position.set(0, -0.095, 0.035);
  armStem.rotation.x = 0.32;

  // Articulated camera head (faces +Z locally so lookAt() aims lens toward floor center)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, -0.165, 0.065);
  headGroup.rotation.x = 0.38;

  const camBody = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.1, 0.22), housingMat);
  const sunShield = new THREE.Mesh(new THREE.BoxGeometry(0.125, 0.02, 0.25), housingMat);
  sunShield.position.set(0, 0.052, 0.02);
  const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.046, 0.04, 14), bracketMat);
  bezel.rotation.x = Math.PI / 2;
  bezel.position.set(0, 0, 0.115);
  const lens = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 10), lensMat);
  lens.position.set(0, 0, 0.126);
  const statusLed = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 6), redLedMat);
  statusLed.position.set(0.038, 0.028, 0.115);

  headGroup.add(camBody, sunShield, bezel, lens, statusLed);
  group.add(mountPlate, armStem, headGroup);
  return group;
}

export function createDepartmentSignGroup(
  title: string,
  accentHex: string,
  anisotropy: number,
): THREE.Group {
  const group = new THREE.Group();
  const rodMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.35, metalness: 0.7 });
  const frameMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.35, metalness: 0.15 });

  [-0.7, 0.7].forEach((rx) => {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.42, 6), rodMat);
    rod.position.set(rx, 0.34, 0);
    group.add(rod);
  });

  const board = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.32, 0.05), frameMat);
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 512, 96);
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, 22, 96);
  ctx.fillRect(490, 0, 22, 96);
  ctx.fillStyle = '#0f172a';
  ctx.font = '800 34px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title.toUpperCase(), 256, 50);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, anisotropy);
  const faceMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4 });
  const frontFace = new THREE.Mesh(new THREE.PlaneGeometry(1.74, 0.28), faceMat);
  frontFace.position.z = 0.027;
  const backFace = new THREE.Mesh(new THREE.PlaneGeometry(1.74, 0.28), faceMat);
  backFace.position.z = -0.027;
  backFace.rotation.y = Math.PI;

  group.add(board, frontFace, backFace);
  return group;
}

export interface WindSwayHandle {
  pivot: THREE.Object3D;
  baseRotX: number;
  baseRotZ: number;
  phase: number;
  amplitude: number;
}

/**
 * Multi-branch organic tree with flared roots, textured trunk, 4 angled branches,
 * and alpha-cutout leaf cluster cards that sway gently in the wind.
 */
export function createMultiBranchTreeGroup(
  barkMap: THREE.CanvasTexture,
  barkBump: THREE.CanvasTexture,
  leafTex: THREE.CanvasTexture,
  scale = 1,
  seedOffset = 0,
  options?: { treeGrate?: boolean },
): { group: THREE.Group; swayTargets: WindSwayHandle[] } {
  const group = new THREE.Group();
  const swayTargets: WindSwayHandle[] = [];

  const barkMat = new THREE.MeshStandardMaterial({
    map: barkMap,
    bumpMap: barkBump,
    bumpScale: 0.055,
    roughness: 0.92,
  });
  const leafMat = new THREE.MeshStandardMaterial({
    map: leafTex,
    alphaTest: 0.4,
    side: THREE.DoubleSide,
    roughness: 0.68,
    metalness: 0.02,
  });
  const leafHighlightMat = new THREE.MeshStandardMaterial({
    map: leafTex,
    color: '#d9f99d',
    alphaTest: 0.4,
    side: THREE.DoubleSide,
    roughness: 0.66,
    metalness: 0.02,
  });

  if (options?.treeGrate) {
    // Flush architectural cast-iron slotted sidewalk tree grate (1.42m × 1.42m)
    const ironMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.56, metalness: 0.65 });
    const soilPit = new THREE.Mesh(
      new THREE.BoxGeometry(1.36, 0.02, 1.36),
      new THREE.MeshStandardMaterial({ color: '#3b2c1d', roughness: 0.96 }),
    );
    soilPit.position.y = 0.012;
    const outerFrame = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.032, 1.48), ironMat);
    outerFrame.position.y = 0.018;
    outerFrame.receiveShadow = true;
    group.add(soilPit, outerFrame);
    for (let slot = -0.58; slot <= 0.58; slot += 0.145) {
      if (Math.abs(slot) < 0.24) continue;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.036, 0.042), ironMat);
      bar.position.set(0, 0.022, slot);
      const cross = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.036, 1.34), ironMat);
      cross.position.set(slot, 0.022, 0);
      group.add(bar, cross);
    }
  } else {
    // Architectural granite curb collar, mulch pit & decorative river pebbles
    const planterRing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.76, 0.82, 0.14, 16),
      new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.82 }),
    );
    planterRing.position.y = 0.07;
    const soil = new THREE.Mesh(
      new THREE.CylinderGeometry(0.66, 0.66, 0.15, 16),
      new THREE.MeshStandardMaterial({ color: '#3b2c1d', roughness: 0.96 }),
    );
    soil.position.y = 0.08;
    group.add(planterRing, soil);

    const grassMat = new THREE.MeshStandardMaterial({ color: '#3f7d32', roughness: 0.84 });
    const pebbleMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.72 });
    for (let g = 0; g < 8; g++) {
      const a = (g / 8) * Math.PI * 2 + seedOffset * 0.3;
      const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.18, 5), grassMat);
      tuft.position.set(Math.cos(a) * 0.48, 0.21, Math.sin(a) * 0.48);
      tuft.rotation.z = Math.cos(a) * 0.22;
      tuft.rotation.x = Math.sin(a) * 0.22;
      const pebble = new THREE.Mesh(new THREE.DodecahedronGeometry(0.055, 0), pebbleMat);
      pebble.scale.set(1.2, 0.65, 1.0);
      pebble.position.set(Math.cos(a + 0.35) * 0.56, 0.17, Math.sin(a + 0.35) * 0.56);
      group.add(tuft, pebble);
    }
  }

  // Flared buttress roots gripping soil
  for (let r = 0; r < 5; r++) {
    const a = (r / 5) * Math.PI * 2 + seedOffset * 0.5;
    const root = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.12, 0.56, 7), barkMat);
    root.position.set(Math.cos(a) * 0.26, 0.24, Math.sin(a) * 0.26);
    root.rotation.y = -a;
    root.rotation.z = 0.68;
    root.castShadow = true;
    group.add(root);
  }

  // Tapered organic two-segment trunk with natural fork bend
  const lowerTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.31, 1.38, 12), barkMat);
  lowerTrunk.position.set(0, 0.74, 0);
  lowerTrunk.rotation.z = 0.03;
  lowerTrunk.castShadow = true;
  const upperTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.19, 1.24, 12), barkMat);
  upperTrunk.position.set(-0.03, 1.94, 0.02);
  upperTrunk.rotation.z = -0.05;
  upperTrunk.castShadow = true;
  group.add(lowerTrunk, upperTrunk);

  const canopyPivot = new THREE.Group();
  canopyPivot.position.set(-0.04, 2.38, 0.02);
  group.add(canopyPivot);

  const branchSpecs = [
    { angle: 0.22, tilt: 0.62, len: 1.52, y: 0.04, rTop: 0.048, rBot: 0.11 },
    { angle: 1.32, tilt: 0.58, len: 1.38, y: 0.18, rTop: 0.044, rBot: 0.1 },
    { angle: 2.35, tilt: 0.66, len: 1.48, y: 0.08, rTop: 0.046, rBot: 0.105 },
    { angle: 3.45, tilt: 0.56, len: 1.54, y: 0.14, rTop: 0.048, rBot: 0.11 },
    { angle: 4.52, tilt: 0.62, len: 1.34, y: 0.24, rTop: 0.042, rBot: 0.095 },
    { angle: 5.55, tilt: 0.52, len: 1.26, y: 0.3, rTop: 0.04, rBot: 0.09 },
  ];

  const cardGeo = new THREE.PlaneGeometry(1.66, 1.56);

  const addLeafCluster = (
    parent: THREE.Object3D,
    px: number,
    py: number,
    pz: number,
    clusterScale: number,
    phase: number,
    highlight = false,
  ) => {
    const cluster = new THREE.Group();
    cluster.position.set(px, py, pz);
    cluster.scale.setScalar(clusterScale);
    const mat = highlight ? leafHighlightMat : leafMat;
    for (let c = 0; c < 3; c++) {
      const card = new THREE.Mesh(cardGeo, mat);
      card.rotation.y = (c / 3) * Math.PI + phase * 0.4;
      card.rotation.x = (c - 1) * 0.34;
      card.castShadow = true;
      cluster.add(card);
    }
    const cross = new THREE.Mesh(cardGeo, mat);
    cross.rotation.x = Math.PI * 0.38;
    cross.rotation.z = 0.4;
    cluster.add(cross);

    parent.add(cluster);
    swayTargets.push({
      pivot: cluster,
      baseRotX: cluster.rotation.x,
      baseRotZ: cluster.rotation.z,
      phase,
      amplitude: 0.05,
    });
  };

  branchSpecs.forEach((b, idx) => {
    const limbPivot = new THREE.Group();
    limbPivot.position.set(0, b.y, 0);
    limbPivot.rotation.y = b.angle;

    const limb = new THREE.Mesh(new THREE.CylinderGeometry(b.rTop, b.rBot, b.len, 8), barkMat);
    limb.position.set(Math.sin(b.tilt) * b.len * 0.48, Math.cos(b.tilt) * b.len * 0.48, 0);
    limb.rotation.z = -b.tilt;
    limb.castShadow = true;
    limbPivot.add(limb);

    const twigA = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.046, b.len * 0.62, 6), barkMat);
    twigA.position.set(Math.sin(b.tilt) * b.len * 0.64, Math.cos(b.tilt) * b.len * 0.64 + 0.26, 0.16);
    twigA.rotation.z = -b.tilt * 0.42;
    twigA.rotation.x = 0.38;
    const twigB = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.04, b.len * 0.5, 6), barkMat);
    twigB.position.set(Math.sin(b.tilt) * b.len * 0.56, Math.cos(b.tilt) * b.len * 0.56 + 0.22, -0.18);
    twigB.rotation.z = -b.tilt * 0.55;
    twigB.rotation.x = -0.4;
    limbPivot.add(twigA, twigB);

    const tipX = Math.sin(b.tilt) * b.len * 0.94;
    const tipY = Math.cos(b.tilt) * b.len * 0.94;
    addLeafCluster(limbPivot, tipX, tipY, 0, 1.06, seedOffset + idx * 1.4, idx % 2 === 1);
    addLeafCluster(limbPivot, tipX * 0.68, tipY * 0.74 + 0.48, 0.24, 0.86, seedOffset + idx * 1.4 + 0.7, false);
    canopyPivot.add(limbPivot);
  });

  // Layered central & upper crown clusters for rich volumetric canopy silhouette
  addLeafCluster(canopyPivot, 0, 1.06, 0, 1.24, seedOffset + 4.1, false);
  addLeafCluster(canopyPivot, 0.18, 1.42, -0.14, 0.96, seedOffset + 5.2, true);
  swayTargets.push({
    pivot: canopyPivot,
    baseRotX: 0,
    baseRotZ: 0,
    phase: seedOffset,
    amplitude: 0.022,
  });

  group.scale.setScalar(scale);
  return { group, swayTargets };
}

export function createSidewalkShrubGroup(
  leafTex: THREE.CanvasTexture,
  width = 1.4,
  seedOffset = 0,
): { group: THREE.Group; swayTargets: WindSwayHandle[] } {
  const group = new THREE.Group();
  const swayTargets: WindSwayHandle[] = [];

  const boxMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.74 });
  const woodSlatMat = new THREE.MeshStandardMaterial({ color: '#855836', roughness: 0.62 });
  const rimMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.52 });
  const soilMat = new THREE.MeshStandardMaterial({ color: '#3b2c1d', roughness: 0.95 });
  const leafMat = new THREE.MeshStandardMaterial({
    map: leafTex,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.68,
  });

  const planter = new THREE.Mesh(new THREE.BoxGeometry(width, 0.42, 0.68), boxMat);
  planter.position.y = 0.21;
  planter.castShadow = true;
  planter.receiveShadow = true;
  // Architectural cedar slat inlay bands on front/back
  const slatBand = new THREE.Mesh(new THREE.BoxGeometry(width - 0.12, 0.24, 0.7), woodSlatMat);
  slatBand.position.y = 0.22;
  const rim = new THREE.Mesh(new THREE.BoxGeometry(width + 0.08, 0.06, 0.76), rimMat);
  rim.position.y = 0.42;
  const soil = new THREE.Mesh(new THREE.BoxGeometry(width - 0.12, 0.05, 0.56), soilMat);
  soil.position.y = 0.41;
  group.add(planter, slatBand, rim, soil);

  const cardGeo = new THREE.PlaneGeometry(0.68, 0.64);
  const flowerColors = ['#f43f5e', '#fbbf24', '#ec4899', '#fb923c', '#a855f7'];
  const pollenMat = new THREE.MeshStandardMaterial({ color: '#fef08a', roughness: 0.4 });
  const count = Math.max(3, Math.round(width / 0.42));
  for (let i = 0; i < count; i++) {
    const px = -width * 0.36 + (i / Math.max(1, count - 1)) * width * 0.72;
    const pz = (i % 2 === 0 ? 1 : -1) * 0.08;
    const pivot = new THREE.Group();
    pivot.position.set(px, 0.56, pz);
    for (let c = 0; c < 3; c++) {
      const card = new THREE.Mesh(cardGeo, leafMat);
      card.rotation.y = (c / 3) * Math.PI + i * 0.6;
      card.rotation.x = (c - 1) * 0.28;
      pivot.add(card);
    }
    // Trailing fern frond peeking over front planter rim
    const trailCard = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.34), leafMat);
    trailCard.position.set(0, -0.14, 0.24);
    trailCard.rotation.x = 0.75;
    pivot.add(trailCard);

    // Multi-petal sculpted 5-petal flowers with yellow pollen centers
    const flowerMat = new THREE.MeshStandardMaterial({
      color: flowerColors[i % flowerColors.length],
      roughness: 0.44,
    });
    for (let f = 0; f < 3; f++) {
      const flower = new THREE.Group();
      flower.position.set((f - 1) * 0.12, 0.13 + (f % 2) * 0.05, (f % 2 === 0 ? 1 : -1) * 0.11);
      flower.rotation.x = (f % 2 === 0 ? 1 : -1) * 0.25;
      const center = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 5), pollenMat);
      flower.add(center);
      for (let p = 0; p < 5; p++) {
        const pa = (p / 5) * Math.PI * 2;
        const petal = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 5), flowerMat);
        petal.scale.set(1.2, 0.45, 0.85);
        petal.position.set(Math.cos(pa) * 0.024, 0, Math.sin(pa) * 0.024);
        petal.rotation.y = -pa;
        flower.add(petal);
      }
      pivot.add(flower);
    }
    group.add(pivot);
    swayTargets.push({
      pivot,
      baseRotX: 0,
      baseRotZ: 0,
      phase: seedOffset + i * 0.9,
      amplitude: 0.055,
    });
  }

  return { group, swayTargets };
}

export function createStreetLampGroup(): {
  group: THREE.Group;
  bulbMat: THREE.MeshStandardMaterial;
} {
  const group = new THREE.Group();
  const ironMat = new THREE.MeshStandardMaterial({ color: '#1a2028', roughness: 0.42, metalness: 0.72 });
  const bulbMat = new THREE.MeshStandardMaterial({
    color: '#fae6b8',
    emissive: '#f59e0b',
    emissiveIntensity: 0.25,
    roughness: 0.25,
  });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.52, 10), ironMat);
  base.position.y = 0.26;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 4.4, 10), ironMat);
  pole.position.y = 2.45;
  pole.castShadow = true;

  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 1.05), ironMat);
  arm.position.set(0, 4.55, 0.48);

  const hood = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.16, 12), ironMat);
  hood.position.set(0, 4.56, 0.94);

  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), bulbMat);
  bulb.scale.set(1, 0.7, 1);
  bulb.position.set(0, 4.44, 0.94);

  group.add(base, pole, arm, hood, bulb);
  return { group, bulbMat };
}

export function createCityBenchGroup(): THREE.Group {
  const group = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: '#6b472b', roughness: 0.68 });
  const ironMat = new THREE.MeshStandardMaterial({ color: '#1b2129', roughness: 0.44, metalness: 0.68 });

  [-0.75, 0.75].forEach((lx) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.44, 0.54), ironMat);
    leg.position.set(lx, 0.22, 0);
    leg.castShadow = true;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.24, 0.52), ironMat);
    arm.position.set(lx, 0.54, -0.02);
    group.add(leg, arm);
  });

  for (let i = 0; i < 3; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.045, 0.14), woodMat);
    slat.position.set(0, 0.44, -0.17 + i * 0.17);
    slat.castShadow = true;
    group.add(slat);
  }
  for (let i = 0; i < 2; i++) {
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.13, 0.045), woodMat);
    back.position.set(0, 0.64 + i * 0.16, -0.24);
    back.rotation.x = -0.14;
    group.add(back);
  }
  return group;
}

export function createCityTrashBinGroup(): THREE.Group {
  const group = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({ color: '#2e3742', roughness: 0.48, metalness: 0.58 });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#2d5945', roughness: 0.48 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.21, 0.78, 12), metalMat);
  body.position.y = 0.39;
  body.castShadow = true;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.08, 12), trimMat);
  band.position.y = 0.68;
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 0.16, 12), metalMat);
  lid.position.y = 0.86;
  group.add(body, band, lid);
  return group;
}

export function createOutdoorDumpsterGroup(): THREE.Group {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: '#14532d', roughness: 0.68, metalness: 0.25 });
  const lidMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.55 });
  const steelMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.35, metalness: 0.7 });

  const bin = new THREE.Mesh(new THREE.BoxGeometry(1.65, 1.05, 1.1), bodyMat);
  bin.position.y = 0.58;
  bin.castShadow = true;
  bin.receiveShadow = true;
  const lidL = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.06, 1.14), lidMat);
  lidL.position.set(-0.41, 1.14, 0);
  const lidR = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.06, 1.14), lidMat);
  lidR.position.set(0.41, 1.14, 0);
  const bar = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.1, 0.1), steelMat);
  bar.position.set(0, 0.86, 0);

  [-0.68, 0.68].forEach((wx) => {
    [-0.42, 0.42].forEach((wz) => {
      const caster = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.06, 10), lidMat);
      caster.rotation.z = Math.PI / 2;
      caster.position.set(wx, 0.08, wz);
      group.add(caster);
    });
  });

  group.add(bin, lidL, lidR, bar);
  return group;
}

export type TrafficVehicleVariant = 'sedan' | 'hatchback' | 'suv' | 'scooter' | 'van';

export function createTrafficVehicleGroup(
  bodyColorHex: string,
  variantOrVan: TrafficVehicleVariant | boolean = 'sedan',
  anisotropy = 4,
): {
  group: THREE.Group;
  headlightMat: THREE.MeshStandardMaterial;
  headlightMats: THREE.MeshStandardMaterial[];
  brakeMat: THREE.MeshStandardMaterial;
  wheels: THREE.Object3D[];
} {
  const variant: TrafficVehicleVariant =
    typeof variantOrVan === 'boolean' ? (variantOrVan ? 'van' : 'sedan') : variantOrVan;
  const group = new THREE.Group();
  const fallback = buildRealisticVehicleCore(variant, bodyColorHex);
  fallback.group.traverse((c) => {
    if ((c as THREE.Mesh).isMesh) {
      c.castShadow = true;
      c.receiveShadow = true;
    }
  });

  const modelSlot = new THREE.Group();
  modelSlot.add(fallback.group);
  group.add(modelSlot);

  if (variant !== 'scooter') {
    const plateTex = createLicensePlateTexture(
      variant === 'van' ? 'DL 4S 8821' : variant === 'suv' ? 'DL 9C 2104' : 'MH 02 VX71',
      anisotropy,
    );
    const plateMat = new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.4 });
    const halfL = fallback.targetLength * 0.5;
    const plateY = variant === 'suv' || variant === 'van' ? 0.42 : 0.36;
    const frontPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.1), plateMat);
    frontPlate.rotation.y = Math.PI / 2;
    frontPlate.position.set(halfL + 0.07, plateY, 0);
    const rearPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.1), plateMat);
    rearPlate.rotation.y = -Math.PI / 2;
    rearPlate.position.set(-halfL - 0.07, plateY + 0.08, 0);
    group.add(frontPlate, rearPlate);
  }

  const shadowLen = variant === 'scooter' ? 1.85 : fallback.targetLength * 1.1;
  const shadowWid = variant === 'scooter' ? 0.78 : variant === 'van' ? 2.4 : 2.25;
  addContactShadow(group, shadowLen, shadowWid, 0.014, variant === 'scooter' ? 0.36 : 0.42);

  const wheels = [...fallback.wheels];
  const headlightMats = [...fallback.headlightMats];
  const headlightMat = fallback.headlightMats[0];
  const brakeMat = fallback.brakeMats[0];

  void loadVehicleGlbTemplate(variant).then((tpl) => {
    if (!tpl) return;
    const loaded = prepareLoadedVehicleClone(tpl, fallback.targetLength, bodyColorHex);
    modelSlot.clear();
    modelSlot.add(loaded.root);
    if (loaded.wheels.length > 0) {
      wheels.length = 0;
      wheels.push(...loaded.wheels);
    }
    if (loaded.headlightMats.length > 0) {
      headlightMats.length = 0;
      headlightMats.push(...loaded.headlightMats);
    }
  });

  return { group, headlightMat, headlightMats, brakeMat, wheels };
}

export interface PromoBoardVisualHandle {
  group: THREE.Group;
  canvas: HTMLCanvasElement;
  tex: THREE.CanvasTexture;
  hitbox: THREE.Mesh;
}

export function updatePromoBoardCanvas(
  handle: PromoBoardVisualHandle,
  shopName: string,
  promo: PromoOfferState | null,
  effectivePricePaise?: number,
  marketPricePaise?: number,
): void {
  const ctx = handle.canvas.getContext('2d')!;
  const w = handle.canvas.width;
  const h = handle.canvas.height;

  ctx.fillStyle = '#151c24';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = promo ? '#34d399' : '#f59e0b';
  ctx.lineWidth = 10;
  ctx.strokeRect(16, 16, w - 32, h - 32);

  ctx.fillStyle = promo ? '#065f46' : '#78350f';
  ctx.fillRect(26, 26, w - 52, 84);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 34px Outfit, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(promo ? "TODAY'S STORE DEAL" : 'FRESH SPECIALS', w / 2, 68);

  const prod = promo ? getProductById(promo.productId) : null;
  if (promo && prod) {
    ctx.fillStyle = '#34d399';
    ctx.font = '900 76px Outfit, sans-serif';
    ctx.fillText(`${promo.discountPct}% OFF`, w / 2, 185);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 32px Plus Jakarta Sans, sans-serif';
    ctx.fillText(prod.name.slice(0, 20), w / 2, 278);

    const salePrice = effectivePricePaise ?? Math.round((prod.sellPricePaise * (100 - promo.discountPct)) / 100);
    const origPrice = marketPricePaise ?? prod.sellPricePaise;
    ctx.fillStyle = '#fde047';
    ctx.font = '800 46px JetBrains Mono, monospace';
    ctx.fillText(`NOW ${formatINR(salePrice)}`, w / 2, 360);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 22px JetBrains Mono, monospace';
    ctx.fillText(`WAS ${formatINR(origPrice)}`, w / 2, 416);

    ctx.fillStyle = '#a7f3d0';
    ctx.font = '600 22px Plus Jakarta Sans, sans-serif';
    ctx.fillText('CLICK OR [E] TO EDIT DEAL', w / 2, 516);
  } else {
    ctx.fillStyle = '#fde68a';
    ctx.font = '800 36px Outfit, sans-serif';
    ctx.fillText((shopName || 'VEXARO').slice(0, 16).toUpperCase(), w / 2, 185);

    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(68, 232);
    ctx.lineTo(w - 68, 232);
    ctx.stroke();

    ctx.fillStyle = '#86efac';
    ctx.font = '700 26px Plus Jakarta Sans, sans-serif';
    ctx.fillText('DAILY FRESH DAIRY', w / 2, 294);
    ctx.fillText('COLD DRINKS & SNACKS', w / 2, 344);
    ctx.fillText('NO ACTIVE PROMO', w / 2, 410);

    ctx.fillStyle = '#38bdf8';
    ctx.font = '700 22px Plus Jakarta Sans, sans-serif';
    ctx.fillText('PRESS [E] TO SET 10% / 15% DEAL', w / 2, 514);
  }

  handle.tex.needsUpdate = true;
}

export function createPromoBoardGroup(
  shopName: string,
  promo: PromoOfferState | null,
  anisotropy: number,
): PromoBoardVisualHandle {
  const group = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.56 });
  const hingeMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.4, metalness: 0.6 });

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 640;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, anisotropy);

  const boardMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.68 });

  const panelF = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.96, 0.045), woodMat);
  panelF.position.set(0, 0.49, 0.16);
  panelF.rotation.x = -0.22;
  panelF.castShadow = true;
  panelF.receiveShadow = true;

  const faceF = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.82), boardMat);
  faceF.position.z = 0.025;
  panelF.add(faceF);

  const panelB = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.96, 0.045), woodMat);
  panelB.position.set(0, 0.49, -0.16);
  panelB.rotation.x = 0.22;
  panelB.castShadow = true;

  const faceB = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.82), boardMat);
  faceB.position.z = -0.025;
  faceB.rotation.y = Math.PI;
  panelB.add(faceB);

  const chain = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.02, 0.34), hingeMat);
  chain.position.set(0, 0.25, 0);

  const hitbox = new THREE.Mesh(
    new THREE.BoxGeometry(0.74, 1.06, 0.66),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitbox.position.set(0, 0.52, 0);
  hitbox.userData = { interactType: 'promo_board' };
  hitbox.layers.set(1);

  group.add(panelF, panelB, chain, hitbox);

  const handle: PromoBoardVisualHandle = { group, canvas, tex, hitbox };
  updatePromoBoardCanvas(handle, shopName, promo);
  return handle;
}

export function createFloorSpillGroup(spillId: string): { group: THREE.Group; hitbox: THREE.Mesh } {
  const group = new THREE.Group();
  const huePick = spillId.charCodeAt(spillId.length - 1) % 3;
  const spillColor = huePick === 0 ? '#78350f' : huePick === 1 ? '#d97706' : '#0284c7';
  const puddleMat = new THREE.MeshPhysicalMaterial({
    color: spillColor,
    roughness: 0.12,
    metalness: 0.05,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });

  const mainPuddle = new THREE.Mesh(new THREE.CircleGeometry(0.32, 18), puddleMat);
  mainPuddle.rotation.x = -Math.PI / 2;
  mainPuddle.scale.set(1.18, 0.86, 1);
  mainPuddle.position.y = 0.008;

  const lobeA = new THREE.Mesh(new THREE.CircleGeometry(0.16, 14), puddleMat);
  lobeA.rotation.x = -Math.PI / 2;
  lobeA.position.set(0.24, 0.009, 0.12);

  const lobeB = new THREE.Mesh(new THREE.CircleGeometry(0.11, 12), puddleMat);
  lobeB.rotation.x = -Math.PI / 2;
  lobeB.position.set(-0.22, 0.009, -0.14);

  // Crumpled paper/snack wrapper litter bits alongside puddle for tactile broom sweeping
  const paperMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.88 });
  const foilMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.42, metalness: 0.45 });
  const crumbA = new THREE.Mesh(new THREE.DodecahedronGeometry(0.042, 0), paperMat);
  crumbA.position.set(0.18, 0.028, -0.14);
  crumbA.scale.set(1.3, 0.65, 0.9);
  const crumbB = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.015, 0.055), foilMat);
  crumbB.position.set(-0.16, 0.015, 0.16);
  crumbB.rotation.y = 0.6;

  const hitbox = new THREE.Mesh(
    new THREE.BoxGeometry(0.78, 0.28, 0.78),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitbox.position.y = 0.14;
  hitbox.userData = { interactType: 'spill', spillId };
  hitbox.layers.set(1);

  group.add(mainPuddle, lobeA, lobeB, crumbA, crumbB, hitbox);
  return { group, hitbox };
}

export function createBuildingBalconyGroup(width = 1.95): THREE.Group {
  const group = new THREE.Group();
  const concreteMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.78 });
  const railMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.38, metalness: 0.7 });
  const slab = new THREE.Mesh(new THREE.BoxGeometry(width, 0.12, 0.82), concreteMat);
  slab.position.set(0, 0, 0.41);
  slab.castShadow = true;
  slab.receiveShadow = true;
  const topRailF = new THREE.Mesh(new THREE.BoxGeometry(width, 0.045, 0.05), railMat);
  topRailF.position.set(0, 0.82, 0.79);
  const topRailL = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 0.82), railMat);
  topRailL.position.set(-width * 0.48, 0.82, 0.41);
  const topRailR = topRailL.clone();
  topRailR.position.x = width * 0.48;
  group.add(slab, topRailF, topRailL, topRailR);

  const postCount = Math.max(5, Math.round(width / 0.24));
  for (let i = 0; i <= postCount; i++) {
    const bx = -width * 0.48 + (i / postCount) * width * 0.96;
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.78, 6), railMat);
    bar.position.set(bx, 0.42, 0.79);
    group.add(bar);
  }
  return group;
}

export function createWallAcUnitGroup(): THREE.Group {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.48, metalness: 0.22 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.55 });
  const unit = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.52, 0.32), bodyMat);
  unit.position.set(0, 0.26, 0.18);
  const fan = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.04, 14), darkMat);
  fan.rotation.x = Math.PI / 2;
  fan.position.set(-0.14, 0.26, 0.34);
  const louver = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.36, 0.03), darkMat);
  louver.position.set(0.2, 0.26, 0.34);
  [-0.28, 0.28].forEach((bx) => {
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.34), darkMat);
    bracket.position.set(bx, 0, 0.17);
    group.add(bracket);
  });
  group.add(unit, fan, louver);
  return group;
}

export function createRooftopWaterTankGroup(): THREE.Group {
  const group = new THREE.Group();
  const tankMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.5, metalness: 0.18 });
  const steelMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.45, metalness: 0.6 });
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 1.45, 16), tankMat);
  tank.position.y = 1.18;
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.1, 12), tankMat);
  lid.position.y = 1.94;
  [0.8, 1.25, 1.65].forEach((ry) => {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.69, 0.025, 6, 16), tankMat);
    rib.rotation.x = Math.PI / 2;
    rib.position.y = ry;
    group.add(rib);
  });
  [
    [-0.48, -0.48],
    [0.48, -0.48],
    [-0.48, 0.48],
    [0.48, 0.48],
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.5, 0.08), steelMat);
    leg.position.set(lx, 0.25, lz);
    group.add(leg);
  });
  group.add(tank, lid);
  return group;
}

export function createStormDrainGrateGroup(): THREE.Group {
  const group = new THREE.Group();
  const ironMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.65, metalness: 0.62 });
  const pitMat = new THREE.MeshBasicMaterial({ color: '#090d16' });
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.03, 0.48), ironMat);
  const pit = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.36), pitMat);
  pit.rotation.x = -Math.PI / 2;
  pit.position.y = 0.017;
  group.add(frame, pit);
  for (let x = -0.3; x <= 0.3; x += 0.1) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.02, 0.38), ironMat);
    bar.position.set(x, 0.02, 0);
    group.add(bar);
  }
  return group;
}

export function createSidewalkBollardGroup(): THREE.Group {
  const group = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.34, metalness: 0.72 });
  const bandMat = new THREE.MeshStandardMaterial({
    color: '#facc15',
    emissive: '#ca8a04',
    emissiveIntensity: 0.22,
    roughness: 0.35,
  });
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.082, 0.82, 12), steelMat);
  post.position.y = 0.41;
  post.castShadow = true;
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 8), steelMat);
  cap.position.y = 0.82;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.078, 0.11, 12), bandMat);
  band.position.y = 0.68;
  group.add(post, cap, band);
  return group;
}

export function createUtilityPoleGroup(): THREE.Group {
  const group = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: '#4a3525', roughness: 0.9 });
  const ironMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.4, metalness: 0.65 });
  const insMat = new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.25 });

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 7.6, 10), woodMat);
  pole.position.y = 3.8;
  pole.castShadow = true;
  const crossArm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 1.5), ironMat);
  crossArm.position.set(0, 7.15, 0);
  const transformer = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.68, 12), ironMat);
  transformer.position.set(0, 5.7, -0.32);

  [-0.62, 0, 0.62].forEach((iz) => {
    const ins = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.12, 8), insMat);
    ins.position.set(0, 7.25, iz);
    group.add(ins);
  });

  group.add(pole, crossArm, transformer);
  return group;
}

export function createCatenaryWire(start: THREE.Vector3, end: THREE.Vector3, sag = 0.55): THREE.Mesh {
  const mid = start.clone().lerp(end, 0.5);
  mid.y -= sag;
  const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
  const geo = new THREE.TubeGeometry(curve, 14, 0.015, 5, false);
  return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#1e293b' }));
}

export function createCeilingAcDiffuserGroup(): THREE.Group {
  const group = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.38, metalness: 0.2 });
  const plenumMat = new THREE.MeshBasicMaterial({ color: '#1e293b' });
  const outer = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.04, 0.66), frameMat);
  const plenum = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.045, 0.52), plenumMat);
  group.add(outer, plenum);
  [0.44, 0.28, 0.14].forEach((sz, i) => {
    const vane = new THREE.Mesh(new THREE.BoxGeometry(sz, 0.048, sz), frameMat);
    vane.position.y = -0.004 * (i + 1);
    group.add(vane);
  });
  return group;
}

export function createWetFloorSignGroup(anisotropy: number): THREE.Group {
  const group = new THREE.Group();
  const tex = createWetFloorSignTexture(anisotropy);
  const signMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.42 });
  const frameMat = new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.45 });
  const legF = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.62, 0.022), frameMat);
  legF.position.set(0, 0.29, 0.11);
  legF.rotation.x = -0.32;
  legF.castShadow = true;
  const faceF = new THREE.Mesh(new THREE.PlaneGeometry(0.29, 0.54), signMat);
  faceF.position.z = 0.012;
  legF.add(faceF);

  const legB = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.62, 0.022), frameMat);
  legB.position.set(0, 0.29, -0.11);
  legB.rotation.x = 0.32;
  legB.castShadow = true;
  const faceB = new THREE.Mesh(new THREE.PlaneGeometry(0.29, 0.54), signMat);
  faceB.position.z = -0.012;
  faceB.rotation.y = Math.PI;
  legB.add(faceB);

  group.add(legF, legB);
  return group;
}

export function createNeighborStorefrontGroup(
  brandName: string,
  subtitle: string,
  width: number,
  bgHex: string,
  accentHex: string,
  anisotropy: number,
): THREE.Group {
  const group = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: '#1c232b', roughness: 0.36, metalness: 0.68 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#18222e',
    roughness: 0.08,
    metalness: 0.45,
    envMapIntensity: 0.62,
    emissive: '#e5a95e',
    emissiveIntensity: 0.07,
  });
  const plinthMat = new THREE.MeshStandardMaterial({ color: '#2b323b', roughness: 0.78 });

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(width, 0.42, 0.14), plinthMat);
  plinth.position.set(0, 0.21, 0.04);
  const windowBay = new THREE.Mesh(new THREE.BoxGeometry(width - 0.36, 1.85, 0.06), glassMat);
  windowBay.position.set(0, 1.35, 0.03);
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.06, 2.15, 0.09), frameMat);
  doorFrame.position.set(-width * 0.24, 1.12, 0.05);

  const fasciaTex = createNeighborStorefrontTexture(brandName, subtitle, bgHex, accentHex, anisotropy);
  const fascia = new THREE.Mesh(
    new THREE.BoxGeometry(width - 0.24, 0.56, 0.1),
    new THREE.MeshStandardMaterial({ map: fasciaTex, roughness: 0.38 }),
  );
  fascia.position.set(0, 2.78, 0.06);

  [-width * 0.48, 0, width * 0.48].forEach((mx) => {
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.4, 0.12), frameMat);
    mullion.position.set(mx, 1.25, 0.06);
    group.add(mullion);
  });

  group.add(plinth, windowBay, doorFrame, fascia);
  return group;
}

export function createRooftopHvacUnitGroup(): THREE.Group {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.45, metalness: 0.42 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.55 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.72, 1.15), bodyMat);
  base.position.y = 0.36;
  [-0.4, 0.4].forEach((fx) => {
    const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, 0.12, 12), darkMat);
    shroud.position.set(fx, 0.76, 0);
    group.add(shroud);
  });
  const duct = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.65), bodyMat);
  duct.position.set(-0.96, 0.24, 0);
  group.add(base, duct);
  return group;
}

export function createStreetSignpostGroup(
  label: string,
  bgHex: string,
  anisotropy: number,
): THREE.Group {
  const group = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.35, metalness: 0.75 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 2.55, 8), poleMat);
  pole.position.y = 1.275;
  pole.castShadow = true;
  const signTex = createStreetSignTexture(label, bgHex, anisotropy);
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.46, 0.03),
    new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.32 }),
  );
  board.position.set(0, 2.35, 0);
  group.add(pole, board);
  return group;
}

export function createInteriorWallPosterGroup(
  title: string,
  subtitle: string,
  accentHex: string,
  anisotropy: number,
): THREE.Group {
  const group = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.35, metalness: 0.65 });
  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.16, 1.56, 0.04), frameMat);
  const tex = createShopPosterTexture(title, subtitle, accentHex, anisotropy);
  const art = new THREE.Mesh(
    new THREE.PlaneGeometry(1.06, 1.46),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.78, metalness: 0.04 }),
  );
  art.position.z = 0.022;
  group.add(frame, art);
  return group;
}

export function createMallGalleryMezzanineGroup(hallWidth: number, anisotropy: number): THREE.Group {
  const group = new THREE.Group();
  const deckW = Math.min(13.5, hallWidth - 4.2);
  const deckD = 3.2;
  const deckY = 3.18;

  const steelMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.35, metalness: 0.68 });
  const floorMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.45, metalness: 0.14 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#bae6fd',
    roughness: 0.06,
    metalness: 0.08,
    clearcoat: 0.9,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  });
  const oakMat = new THREE.MeshStandardMaterial({ color: '#a16207', roughness: 0.55 });

  // Elevated gallery balcony slab + structural I-columns + under-balcony LED cove strip
  const deck = new THREE.Mesh(new THREE.BoxGeometry(deckW, 0.18, deckD), floorMat);
  deck.position.set(0, deckY, 0);
  deck.castShadow = true;
  deck.receiveShadow = true;
  const fascia = new THREE.Mesh(new THREE.BoxGeometry(deckW + 0.08, 0.22, 0.14), steelMat);
  fascia.position.set(0, deckY, deckD * 0.5 + 0.02);
  const underLed = new THREE.Mesh(
    new THREE.BoxGeometry(deckW - 0.6, 0.03, 0.06),
    new THREE.MeshBasicMaterial({ color: '#fde68a' }),
  );
  underLed.position.set(0, deckY - 0.1, deckD * 0.5 - 0.25);

  // Support pillars positioned clearly near outer ends so aisles remain unobstructed
  [-deckW * 0.46, 0, deckW * 0.46].forEach((px) => {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, deckY - 0.08, 12), steelMat);
    col.position.set(px, (deckY - 0.08) * 0.5, deckD * 0.44);
    col.castShadow = true;
    group.add(col);
  });

  // Glass balustrade + brushed stainless top handrail
  const glassRail = new THREE.Mesh(new THREE.BoxGeometry(deckW - 0.2, 0.94, 0.035), glassMat);
  glassRail.position.set(0, deckY + 0.56, deckD * 0.5 - 0.05);
  const topRail = new THREE.Mesh(new THREE.BoxGeometry(deckW, 0.05, 0.08), steelMat);
  topRail.position.set(0, deckY + 1.05, deckD * 0.5 - 0.05);

  // Mezzanine directory banner
  const bannerTex = createNeighborStorefrontTexture(
    'UPPER GALLERY · LEVEL 2',
    'ELECTRONICS · HOME LIVING · CAFE LOUNGE',
    '#0f172a',
    '#38bdf8',
    anisotropy,
  );
  const banner = new THREE.Mesh(
    new THREE.PlaneGeometry(5.2, 0.58),
    new THREE.MeshBasicMaterial({ map: bannerTex }),
  );
  banner.position.set(0, deckY + 1.38, deckD * 0.5 - 0.04);

  // Architectural side staircase on left edge leading cleanly up to the mezzanine deck
  const stairGroup = new THREE.Group();
  const steps = 11;
  const stairX = -deckW * 0.5 - 0.65;
  for (let i = 0; i < steps; i++) {
    const sy = ((i + 1) / steps) * (deckY - 0.06);
    const sz = deckD * 0.5 + 2.4 - (i / steps) * 2.4;
    const tread = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.12, 0.28), oakMat);
    tread.position.set(stairX, sy, sz);
    tread.castShadow = true;
    stairGroup.add(tread);
  }
  const handrailL = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.05, 3.65), steelMat);
  handrailL.position.set(stairX - 0.55, deckY * 0.5 + 0.95, deckD * 0.5 + 1.2);
  handrailL.rotation.x = 0.85;
  const handrailR = handrailL.clone();
  handrailR.position.x = stairX + 0.55;
  stairGroup.add(handrailL, handrailR);

  // Decorative upper lounge display pods visible from the main sales floor
  [-2.6, 2.6].forEach((lx) => {
    const pod = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.82, 0.72), steelMat);
    pod.position.set(lx, deckY + 0.5, -0.35);
    const glowScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(1.2, 0.52),
      new THREE.MeshBasicMaterial({ color: lx < 0 ? '#38bdf8' : '#34d399' }),
    );
    glowScreen.position.set(lx, deckY + 0.54, 0.02);
    group.add(pod, glowScreen);
  });

  group.add(deck, fascia, underLed, glassRail, topRail, banner, stairGroup);
  return group;
}

export function createFoodCourtZoneGroup(anisotropy: number): THREE.Group {
  const group = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.52 });
  const marbleMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.24, metalness: 0.06 });
  const steelMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.36, metalness: 0.65 });
  const boothMat = new THREE.MeshStandardMaterial({ color: '#991b1b', roughness: 0.65 });

  // Bistro Counter against rear-right wall
  const counterBase = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.96, 0.88), woodMat);
  counterBase.position.set(0, 0.48, -0.45);
  counterBase.castShadow = true;
  counterBase.receiveShadow = true;
  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(4.56, 0.06, 0.98), marbleMat);
  counterTop.position.set(0, 0.99, -0.45);

  const espressoMachine = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.42, 0.46), steelMat);
  espressoMachine.position.set(-1.1, 1.22, -0.45);
  const pastryDome = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 0.42, 0.52),
    new THREE.MeshPhysicalMaterial({ color: '#fef3c7', roughness: 0.08, transparent: true, opacity: 0.32 }),
  );
  pastryDome.position.set(0.3, 1.22, -0.45);

  const menuTex = createNeighborStorefrontTexture(
    'VEXARO BISTRO & FOOD COURT',
    'FRESH COFFEE · ARTISAN GRILL · GELATO',
    '#431407',
    '#fbbf24',
    anisotropy,
  );
  const menuBoard = new THREE.Mesh(
    new THREE.BoxGeometry(4.2, 0.72, 0.08),
    new THREE.MeshBasicMaterial({ map: menuTex }),
  );
  menuBoard.position.set(0, 2.55, -0.82);

  // Two cafe dining tables + cushioned chairs
  [-1.35, 1.35].forEach((tx) => {
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.18, 0.74, 10), steelMat);
    pedestal.position.set(tx, 0.37, 1.35);
    const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.04, 18), marbleMat);
    tableTop.position.set(tx, 0.76, 1.35);
    tableTop.castShadow = true;
    const lamp = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.14, 0.16, 12),
      new THREE.MeshBasicMaterial({ color: '#fde047' }),
    );
    lamp.position.set(tx, 2.32, 1.35);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 1.1, 6), steelMat);
    cord.position.set(tx, 2.9, 1.35);
    group.add(pedestal, tableTop, lamp, cord);

    [-0.64, 0.64].forEach((cx) => {
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.42), boothMat);
      seat.position.set(tx + cx, 0.44, 1.35);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.42, 8), steelMat);
      leg.position.set(tx + cx, 0.21, 1.35);
      group.add(seat, leg);
    });
  });

  addContactShadow(group, 4.9, 3.2, 0.006, 0.28);
  group.add(counterBase, counterTop, espressoMachine, pastryDome, menuBoard);
  return group;
}

export function createNeighborhoodHouseGroup(
  width: number,
  depth: number,
  wallColorHex: string,
  roofColorHex: string,
  windowMat: THREE.MeshStandardMaterial,
  anisotropy: number,
): THREE.Group {
  const group = new THREE.Group();
  const wallTex = createFacadeTexture(wallColorHex, 'stucco', anisotropy, 3, 2);
  const wallMat = new THREE.MeshStandardMaterial({
    map: wallTex.map,
    bumpMap: wallTex.bumpMap,
    roughnessMap: wallTex.roughnessMap,
    bumpScale: 0.018,
    color: 0xffffff,
    roughness: 0.92,
    metalness: 0.03,
  });
  const roofMat = new THREE.MeshStandardMaterial({ color: roofColorHex, roughness: 0.78, metalness: 0.06 });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#d8d2c6', roughness: 0.72 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: '#5c636c', roughness: 0.9 });
  const doorMat = new THREE.MeshStandardMaterial({ color: '#5e3822', roughness: 0.68 });
  const shutterMat = new THREE.MeshStandardMaterial({ color: '#222a34', roughness: 0.7 });

  const h = 6.0;
  // Ground plinth + 2-story house body
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(width + 0.16, 0.36, depth + 0.16), stoneMat);
  plinth.position.y = 0.18;
  const body = new THREE.Mesh(new THREE.BoxGeometry(width, h, depth), wallMat);
  body.position.y = h * 0.5 + 0.2;
  body.castShadow = true;
  body.receiveShadow = true;

  // Pitched gabled roof (angled two-slope planes, zero ExtrudeGeometry spikes)
  const ridgeH = 2.0;
  const slopeLen = Math.hypot(depth * 0.56, ridgeH);
  const slopeAngle = Math.atan2(ridgeH, depth * 0.5);
  const roofF = new THREE.Mesh(new THREE.BoxGeometry(width + 0.65, 0.16, slopeLen), roofMat);
  roofF.position.set(0, h + 0.2 + ridgeH * 0.5, depth * 0.26);
  roofF.rotation.x = slopeAngle;
  roofF.castShadow = true;
  const roofB = new THREE.Mesh(new THREE.BoxGeometry(width + 0.65, 0.16, slopeLen), roofMat);
  roofB.position.set(0, h + 0.2 + ridgeH * 0.5, -depth * 0.26);
  roofB.rotation.x = -slopeAngle;
  roofB.castShadow = true;

  const ridgeBeam = new THREE.Mesh(new THREE.BoxGeometry(width + 0.7, 0.18, 0.22), trimMat);
  ridgeBeam.position.set(0, h + 0.2 + ridgeH, 0);

  // Chimney
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.5, 0.62), stoneMat);
  chimney.position.set(width * 0.28, h + 1.4, -depth * 0.18);

  // Front Porch + Roof + Pillars + Door
  const faceZ = depth * 0.5;
  const porchDeck = new THREE.Mesh(new THREE.BoxGeometry(width * 0.52, 0.22, 1.35), stoneMat);
  porchDeck.position.set(0, 0.11, faceZ + 0.68);
  const porchRoof = new THREE.Mesh(new THREE.BoxGeometry(width * 0.56, 0.14, 1.5), roofMat);
  porchRoof.position.set(0, 2.75, faceZ + 0.72);
  porchRoof.rotation.x = 0.16;
  [-width * 0.22, width * 0.22].forEach((px) => {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 2.45, 10), trimMat);
    col.position.set(px, 1.45, faceZ + 1.24);
    group.add(col);
  });

  const door = new THREE.Mesh(new THREE.BoxGeometry(0.98, 2.1, 0.08), doorMat);
  door.position.set(0, 1.25, faceZ + 0.02);
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.16, 2.24, 0.06), trimMat);
  doorFrame.position.set(0, 1.28, faceZ + 0.01);

  // Front windows on 1st & 2nd floor with sills & shutters
  [-width * 0.34, width * 0.34].forEach((wx) => {
    [1.65, 4.4].forEach((wy) => {
      const win = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.2, 0.06), windowMat);
      win.position.set(wx, wy, faceZ + 0.02);
      const sill = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.1, 0.14), trimMat);
      sill.position.set(wx, wy - 0.64, faceZ + 0.05);
      [-0.64, 0.64].forEach((sx) => {
        const shutter = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.18, 0.04), shutterMat);
        shutter.position.set(wx + sx, wy, faceZ + 0.03);
        group.add(shutter);
      });
      group.add(win, sill);
    });
  });

  // Middle upper window
  const midWin = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.2, 0.06), windowMat);
  midWin.position.set(0, 4.4, faceZ + 0.02);
  const midSill = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.1, 0.14), trimMat);
  midSill.position.set(0, 4.4 - 0.64, faceZ + 0.05);

  // Low garden boundary wall with pedestrian opening
  const wallH = 1.05;
  const fenceZ = faceZ + 1.85;
  const wallL = new THREE.Mesh(new THREE.BoxGeometry(width * 0.36, wallH, 0.18), stoneMat);
  wallL.position.set(-width * 0.32, wallH * 0.5, fenceZ);
  const wallR = wallL.clone();
  wallR.position.x = width * 0.32;

  // House nameplate sign
  const signTex = createNeighborStorefrontTexture('RESIDENCE', 'OAKWOOD AVENUE', '#1e293b', '#38bdf8', anisotropy);
  const plaque = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 0.32),
    new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.45 }),
  );
  plaque.position.set(width * 0.32, 1.9, faceZ + 0.06);

  group.add(
    plinth,
    body,
    roofF,
    roofB,
    ridgeBeam,
    chimney,
    porchDeck,
    porchRoof,
    door,
    doorFrame,
    midWin,
    midSill,
    wallL,
    wallR,
    plaque,
  );
  return group;
}

export function createSoftSkyCloudsGroup(): THREE.Group {
  const group = new THREE.Group();
  const cloudMat = new THREE.MeshStandardMaterial({
    color: '#d4e0ed',
    emissive: '#94acc4',
    emissiveIntensity: 0.03,
    roughness: 0.98,
    metalness: 0.0,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const puffGeo = new THREE.SphereGeometry(1, 12, 10);
  const clusters: Array<{ x: number; y: number; z: number; scale: number; puffs: Array<[number, number, number, number]> }> = [
    { x: -58, y: 58, z: -72, scale: 1.25, puffs: [[-4, 0, 0, 4.2], [0, 1.3, 0.6, 5.1], [4.4, 0.2, -0.4, 3.9], [1.6, -0.5, 1.8, 3.4]] },
    { x: -12, y: 64, z: -86, scale: 1.4, puffs: [[-4.8, -0.2, 0.3, 4.4], [-0.4, 1.4, 0, 5.6], [4.6, 0.4, 0.5, 4.2], [-2.2, 0.6, -1.6, 3.6]] },
    { x: 46, y: 60, z: -76, scale: 1.2, puffs: [[-3.6, 0, 0, 3.8], [0.2, 1.1, 0.4, 4.9], [4.2, -0.1, -0.3, 3.7]] },
    { x: -42, y: 62, z: 78, scale: 1.3, puffs: [[-4.2, 0, 0, 4.0], [0, 1.2, 0.2, 5.2], [4.1, 0.2, -0.4, 3.8]] },
    { x: 24, y: 66, z: 84, scale: 1.35, puffs: [[-4.4, -0.1, 0, 4.1], [0.4, 1.3, 0.3, 5.3], [4.8, 0.1, 0.2, 4.0]] },
    { x: 76, y: 56, z: -18, scale: 1.15, puffs: [[-3.4, 0, 0, 3.6], [0.2, 1.0, 0.3, 4.5], [3.6, 0, -0.2, 3.4]] },
    { x: -78, y: 58, z: 12, scale: 1.2, puffs: [[-3.6, 0, 0, 3.8], [0, 1.1, 0.2, 4.7], [3.8, -0.1, 0.3, 3.5]] },
  ];
  for (const c of clusters) {
    const cg = new THREE.Group();
    cg.position.set(c.x, c.y, c.z);
    for (const [px, py, pz, r] of c.puffs) {
      const puff = new THREE.Mesh(puffGeo, cloudMat);
      puff.position.set(px * c.scale, py * c.scale, pz * c.scale);
      puff.scale.set(r * c.scale * 1.35, r * c.scale * 0.62, r * c.scale * 1.05);
      cg.add(puff);
    }
    group.add(cg);
  }
  group.userData.cloudMat = cloudMat;
  return group;
}

export function createBackroomRackGroup(cardboardTex: THREE.CanvasTexture): THREE.Group {
  const group = new THREE.Group();
  const postMat = new THREE.MeshStandardMaterial({ color: '#1e3a8a', roughness: 0.44, metalness: 0.58 });
  const beamMat = new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.4, metalness: 0.32 });
  const deckMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.48, metalness: 0.52 });
  const cartonMat = new THREE.MeshStandardMaterial({ map: cardboardTex, roughness: 0.88 });
  const palletMat = new THREE.MeshStandardMaterial({ color: '#a16207', roughness: 0.85 });

  const w = 1.9;
  const d = 0.72;
  const h = 2.2;
  [-w * 0.47, w * 0.47].forEach((px) => {
    [-d * 0.44, d * 0.44].forEach((pz) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, h, 0.06), postMat);
      post.position.set(px, h * 0.5, pz);
      post.castShadow = true;
      group.add(post);
    });
  });

  [0.18, 0.92, 1.66].forEach((ty, idx) => {
    [-d * 0.44, d * 0.44].forEach((bz) => {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(w - 0.04, 0.065, 0.032), beamMat);
      beam.position.set(0, ty, bz);
      group.add(beam);
    });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(w - 0.08, 0.028, d - 0.06), deckMat);
    deck.position.set(0, ty + 0.025, 0);
    deck.receiveShadow = true;
    group.add(deck);

    if (idx === 0) {
      const pallet = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.08, 0.6), palletMat);
      pallet.position.set(-0.42, ty + 0.08, 0);
      const reserveBox = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, 0.38), cartonMat);
      reserveBox.position.set(-0.42, ty + 0.29, 0);
      reserveBox.castShadow = true;
      group.add(pallet, reserveBox);
    } else if (idx === 1) {
      [-0.45, 0.42].forEach((cx) => {
        const box = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.3, 0.36), cartonMat);
        box.position.set(cx, ty + 0.19, 0);
        box.castShadow = true;
        group.add(box);
      });
    }
  });
  return group;
}

export interface WallLightSwitchHandle {
  group: THREE.Group;
  rockerPivot: THREE.Group;
  ledMat: THREE.MeshBasicMaterial;
  highlightMesh: THREE.Mesh;
  hitbox: THREE.Mesh;
}

export function createWallLightSwitchGroup(): WallLightSwitchHandle {
  const group = new THREE.Group();
  const plateMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.34, metalness: 0.12 });
  const bezelMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.45, metalness: 0.35 });
  const rockerMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.28, metalness: 0.08 });
  const ledMat = new THREE.MeshBasicMaterial({ color: '#22c55e' });

  const backplate = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.24, 0.025), plateMat);
  backplate.castShadow = true;
  const innerBezel = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.16, 0.028), bezelMat);
  innerBezel.position.z = 0.008;

  const rockerPivot = new THREE.Group();
  rockerPivot.position.set(0, 0, 0.02);
  const rocker = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.12, 0.026), rockerMat);
  rocker.castShadow = true;
  rockerPivot.add(rocker);
  rockerPivot.rotation.x = -0.26;

  const indicatorLed = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.012, 0.012), ledMat);
  indicatorLed.position.set(0, 0.095, 0.015);

  const highlightMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.19, 0.27, 0.055),
    new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
    }),
  );
  highlightMesh.position.z = 0.016;
  highlightMesh.visible = false;

  const hitbox = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.42, 0.24),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitbox.position.z = 0.06;
  hitbox.userData = { interactType: 'light_switch' };
  hitbox.layers.set(1);

  group.add(backplate, innerBezel, rockerPivot, indicatorLed, highlightMesh, hitbox);
  return { group, rockerPivot, ledMat, highlightMesh, hitbox };
}

export function createFireEscapeGroup(floors = 3, floorHeight = 4.6, bayWidth = 2.5): THREE.Group {
  const group = new THREE.Group();
  const ironMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.52, metalness: 0.68 });

  for (let f = 0; f < floors; f++) {
    const y = (f + 1) * floorHeight;
    // Balcony grating landing
    const deck = new THREE.Mesh(new THREE.BoxGeometry(bayWidth, 0.08, 1.08), ironMat);
    deck.position.set(0, y, 0.54);
    deck.castShadow = true;
    const frontRail = new THREE.Mesh(new THREE.BoxGeometry(bayWidth, 0.045, 0.045), ironMat);
    frontRail.position.set(0, y + 0.9, 1.06);
    const sideRailL = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 1.08), ironMat);
    sideRailL.position.set(-bayWidth * 0.48, y + 0.9, 0.54);
    const sideRailR = sideRailL.clone();
    sideRailR.position.x = bayWidth * 0.48;
    group.add(deck, frontRail, sideRailL, sideRailR);

    for (let p = -bayWidth * 0.46; p <= bayWidth * 0.46; p += 0.28) {
      const baluster = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.86, 6), ironMat);
      baluster.position.set(p, y + 0.46, 1.06);
      group.add(baluster);
    }

    // Diagonal metal stairs between upper floors
    if (f < floors - 1) {
      const dir = f % 2 === 0 ? 1 : -1;
      const runX = bayWidth * 0.72;
      const stairLen = Math.hypot(runX, floorHeight);
      const slope = Math.atan2(floorHeight, runX);
      const stringer = new THREE.Mesh(new THREE.BoxGeometry(stairLen, 0.07, 0.56), ironMat);
      stringer.position.set(0, y + floorHeight * 0.5, 0.64);
      stringer.rotation.z = dir * slope;
      stringer.castShadow = true;
      const stairRail = new THREE.Mesh(new THREE.BoxGeometry(stairLen, 0.04, 0.04), ironMat);
      stairRail.position.set(0, y + floorHeight * 0.5 + 0.85, 0.92);
      stairRail.rotation.z = dir * slope;
      group.add(stringer, stairRail);
    }
  }

  // Retractable drop ladder from Floor 2 landing stopping cleanly above ground-floor storefront awning
  const ladderH = floorHeight * 0.36;
  const ladderY = floorHeight - ladderH * 0.5;
  [-0.22, 0.22].forEach((lx) => {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, ladderH, 6), ironMat);
    rail.position.set(-bayWidth * 0.3 + lx, ladderY, 0.92);
    group.add(rail);
  });
  for (let ry = floorHeight - 0.35; ry >= floorHeight - ladderH + 0.18; ry -= 0.34) {
    const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.44, 6), ironMat);
    rung.rotation.z = Math.PI / 2;
    rung.position.set(-bayWidth * 0.3, ry, 0.92);
    group.add(rung);
  }

  return group;
}

export interface TrafficSignalHandle {
  group: THREE.Group;
  redMat: THREE.MeshBasicMaterial;
  yellowMat: THREE.MeshBasicMaterial;
  greenMat: THREE.MeshBasicMaterial;
  pedWalkMat: THREE.MeshBasicMaterial;
  pedStopMat: THREE.MeshBasicMaterial;
}

export function createTrafficSignalGroup(): TrafficSignalHandle {
  const group = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.38, metalness: 0.65 });
  const housingMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.42, metalness: 0.4 });
  const visorMat = new THREE.MeshStandardMaterial({ color: '#090d16', roughness: 0.5 });

  // Vertical pole + horizontal mast arm over road
  const baseFlange = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.18, 12), steelMat);
  baseFlange.position.y = 0.09;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.11, 5.4, 12), steelMat);
  pole.position.y = 2.7;
  pole.castShadow = true;

  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 3.1, 10), steelMat);
  arm.rotation.x = Math.PI / 2;
  arm.position.set(0, 5.18, 1.5);
  arm.castShadow = true;
  group.add(baseFlange, pole, arm);

  // Main traffic signal box facing +/-X traffic lanes
  const signalBox = new THREE.Mesh(new THREE.BoxGeometry(0.36, 1.05, 0.34), housingMat);
  signalBox.position.set(0, 4.78, 2.75);
  signalBox.castShadow = true;
  group.add(signalBox);

  const redMat = new THREE.MeshBasicMaterial({ color: '#450a0a' });
  const yellowMat = new THREE.MeshBasicMaterial({ color: '#451a03' });
  const greenMat = new THREE.MeshBasicMaterial({ color: '#22c55e' });

  const lensSpecs: Array<{ y: number; mat: THREE.MeshBasicMaterial }> = [
    { y: 5.08, mat: redMat },
    { y: 4.78, mat: yellowMat },
    { y: 4.48, mat: greenMat },
  ];

  for (const spec of lensSpecs) {
    [-0.185, 0.185].forEach((lx) => {
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.105, 16), spec.mat);
      lens.position.set(lx, spec.y, 2.75);
      lens.rotation.y = lx > 0 ? Math.PI / 2 : -Math.PI / 2;
      const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.12, 12, 1, true, 0, Math.PI), visorMat);
      visor.rotation.z = Math.PI / 2;
      visor.rotation.y = lx > 0 ? Math.PI / 2 : -Math.PI / 2;
      visor.position.set(lx + (lx > 0 ? 0.05 : -0.05), spec.y + 0.02, 2.75);
      group.add(lens, visor);
    });
  }

  // Pedestrian WALK / STOP signal box on pole at eye level (2.4m)
  const pedBox = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.42, 0.22), housingMat);
  pedBox.position.set(0, 2.45, 0.14);
  const pedStopMat = new THREE.MeshBasicMaterial({ color: '#ef4444' });
  const pedWalkMat = new THREE.MeshBasicMaterial({ color: '#064e3b' });
  const stopIndicator = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.14), pedStopMat);
  stopIndicator.position.set(0, 2.54, 0.255);
  const walkIndicator = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.14), pedWalkMat);
  walkIndicator.position.set(0, 2.36, 0.255);
  group.add(pedBox, stopIndicator, walkIndicator);

  return { group, redMat, yellowMat, greenMat, pedWalkMat, pedStopMat };
}

export function createOutdoorCafeSetGroup(
  umbrellaHex = '#33473b',
  withUmbrella = true,
): THREE.Group {
  const group = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({ color: '#1b2027', roughness: 0.46, metalness: 0.68 });
  const woodMat = new THREE.MeshStandardMaterial({ color: '#6e492e', roughness: 0.64 });
  const cupMat = new THREE.MeshStandardMaterial({ color: '#e6e2da', roughness: 0.3 });
  const cafeBulbMat = new THREE.MeshStandardMaterial({
    color: '#fef3c7',
    emissive: '#f59e0b',
    emissiveIntensity: 0.14,
    roughness: 0.25,
  });

  const baseDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.04, 14), metalMat);
  baseDisc.position.y = 0.02;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.72, 10), metalMat);
  stem.position.y = 0.38;
  const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.038, 18), woodMat);
  tableTop.position.y = 0.75;
  tableTop.castShadow = true;
  tableTop.receiveShadow = true;
  group.add(baseDisc, stem, tableTop);

  // Tabletop glass lantern + two ceramic cups & saucers
  const lanternBase = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.025, 10), metalMat);
  lanternBase.position.set(0, 0.78, 0);
  const lanternBulb = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 8), cafeBulbMat);
  lanternBulb.position.set(0, 0.83, 0);
  const lanternCap = new THREE.Mesh(new THREE.ConeGeometry(0.072, 0.04, 10), metalMat);
  lanternCap.position.set(0, 0.89, 0);
  group.add(lanternBase, lanternBulb, lanternCap);

  [
    [-0.18, 0.14],
    [0.18, -0.12],
  ].forEach(([cx, cz]) => {
    const saucer = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.046, 0.012, 12), cupMat);
    saucer.position.set(cx, 0.775, cz);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.028, 0.062, 10), cupMat);
    cup.position.set(cx, 0.81, cz);
    group.add(saucer, cup);
  });

  // 2 bistro chairs
  [-0.68, 0.68].forEach((cx) => {
    const dir = cx < 0 ? -1 : 1;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.04, 0.38), woodMat);
    seat.position.set(cx, 0.45, 0);
    seat.castShadow = true;
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.42, 0.36), woodMat);
    back.position.set(cx + dir * 0.17, 0.68, 0);
    group.add(seat, back);
    [-0.15, 0.15].forEach((lx) => {
      [-0.15, 0.15].forEach((lz) => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.014, 0.44, 6), metalMat);
        leg.position.set(cx + lx, 0.22, lz);
        group.add(leg);
      });
    });
  });

  if (withUmbrella) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.65, 8), woodMat);
    pole.position.y = 1.56;
    const canopy = new THREE.Mesh(
      new THREE.ConeGeometry(1.18, 0.42, 8),
      new THREE.MeshStandardMaterial({ color: umbrellaHex, roughness: 0.78, side: THREE.DoubleSide }),
    );
    canopy.position.y = 2.38;
    canopy.castShadow = true;
    group.add(pole, canopy);

    // Warm under-canopy string bulbs for evening cafe ambience
    for (let bi = 0; bi < 4; bi++) {
      const ang = (bi / 4) * Math.PI * 2 + Math.PI * 0.25;
      const underBulb = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 6), cafeBulbMat);
      underBulb.position.set(Math.cos(ang) * 0.68, 2.18, Math.sin(ang) * 0.68);
      group.add(underBulb);
    }
  }

  group.userData.cafeBulbMats = [cafeBulbMat];
  addContactShadow(group, 1.9, 1.1, 0.005, 0.26);
  return group;
}

export function createBasementStaircaseGroup(
  stairLength: number,
  dropHeight: number,
  width = 1.88,
  headhouseMat?: THREE.Material,
): THREE.Group {
  const group = new THREE.Group();
  const stepMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.74 });
  const riserMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.78 });
  const nosingMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.42 });
  const railMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.28, metalness: 0.72 });
  const wallInnerMat = new THREE.MeshStandardMaterial({
    color: '#dcd8cf',
    roughness: 0.78,
  });
  const stoneCopingMat = new THREE.MeshStandardMaterial({
    color: '#aba499',
    roughness: 0.78,
  });
  const brickCapMat =
    headhouseMat ??
    new THREE.MeshStandardMaterial({
      color: '#8b5343',
      roughness: 0.88,
    });
  const ledMat = new THREE.MeshBasicMaterial({ color: '#f8fafc' });

  const steps = 14;
  const dz = stairLength / steps;
  const dy = dropHeight / steps;

  // Solid concrete steps + dark risers + yellow safety nosing
  for (let i = 0; i < steps; i++) {
    const topY = -i * dy;
    const stepFrontZ = -i * dz;
    const tread = new THREE.Mesh(new THREE.BoxGeometry(width - 0.14, dy + 0.04, dz + 0.04), stepMat);
    tread.position.set(0, topY - dy * 0.5, stepFrontZ - dz * 0.5);
    tread.receiveShadow = true;
    tread.castShadow = true;

    const riser = new THREE.Mesh(new THREE.BoxGeometry(width - 0.14, dy, 0.03), riserMat);
    riser.position.set(0, topY - dy * 0.5, stepFrontZ - 0.01);

    const nose = new THREE.Mesh(new THREE.BoxGeometry(width - 0.18, 0.022, 0.042), nosingMat);
    nose.position.set(0, topY + 0.008, stepFrontZ - 0.022);
    group.add(tread, riser, nose);
  }

  // Enclosing stairwell side walls strictly below ground (y = -dropHeight..0) + clean brick headhouse above
  const slopeAngle = Math.atan2(dropHeight, stairLength);
  const railLen = Math.hypot(stairLength, dropHeight);
  [-width * 0.5 - 0.06, width * 0.5 + 0.06].forEach((wx) => {
    const innerSign = wx < 0 ? 1 : -1;

    // Subterranean stairwell retaining walls (strictly below y = -0.02)
    const lowerSideWall = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, dropHeight + 0.08, stairLength + 0.28),
      wallInnerMat,
    );
    lowerSideWall.position.set(wx, -dropHeight * 0.5 - 0.06, -stairLength * 0.5);
    lowerSideWall.receiveShadow = true;
    group.add(lowerSideWall);

    // Architectural brick exterior stairwell housing above ground behind shop
    const upperHousingWall = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 2.74, stairLength + 0.24),
      brickCapMat,
    );
    upperHousingWall.position.set(wx + innerSign * -0.02, 1.37, -stairLength * 0.5);
    upperHousingWall.castShadow = true;
    upperHousingWall.receiveShadow = true;
    group.add(upperHousingWall);

    // Solid inset plaster inner cheek (non-overlapping thickness so zero Z-fighting)
    const upperInnerPlaster = new THREE.Mesh(
      new THREE.BoxGeometry(0.03, 2.72, stairLength + 0.16),
      wallInnerMat,
    );
    upperInnerPlaster.position.set(wx + innerSign * 0.065, 1.36, -stairLength * 0.5);
    upperInnerPlaster.receiveShadow = true;
    group.add(upperInnerPlaster);

    // Tubular stainless handrails with vertical stanchion posts
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, railLen, 8), railMat);
    rail.position.set(wx * 0.84, -dropHeight * 0.5 + 0.92, -stairLength * 0.5);
    rail.rotation.x = Math.PI / 2 - slopeAngle;
    group.add(rail);

    [0.18, 0.5, 0.84].forEach((frac) => {
      const postY = -dropHeight * frac + 0.45;
      const postZ = -stairLength * frac;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.92, 6), railMat);
      post.position.set(wx * 0.84, postY, postZ);
      group.add(post);
    });
  });

  // Clean brick headhouse roof + matching limestone coping (zero dark slate block or z-fighting planes)
  const roof = new THREE.Mesh(new THREE.BoxGeometry(width + 0.34, 0.22, stairLength + 0.32), brickCapMat);
  roof.position.set(0, 2.86, -stairLength * 0.5);
  roof.castShadow = true;
  roof.receiveShadow = true;
  const coping = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.42, 0.08, stairLength + 0.4),
    stoneCopingMat,
  );
  coping.position.set(0, 3.01, -stairLength * 0.5);
  coping.receiveShadow = true;
  const stairCeilingSoffit = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.06, 0.04, stairLength + 0.16),
    wallInnerMat,
  );
  stairCeilingSoffit.position.set(0, 2.73, -stairLength * 0.5);
  const stairLed = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.028, stairLength * 0.72), ledMat);
  stairLed.position.set(0, 2.695, -stairLength * 0.5);

  const backCap = new THREE.Mesh(new THREE.BoxGeometry(width + 0.34, 2.96, 0.16), brickCapMat);
  backCap.position.set(0, 1.48, -stairLength - 0.1);
  backCap.castShadow = true;
  backCap.receiveShadow = true;
  const backInnerPlaster = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.06, 2.74, 0.03),
    wallInnerMat,
  );
  backInnerPlaster.position.set(0, 1.37, -stairLength - 0.005);
  group.add(roof, coping, stairCeilingSoffit, stairLed, backCap, backInnerPlaster);

  return group;
}

export interface StorageDoorVisualHandle {
  group: THREE.Group;
  doorPivot: THREE.Group;
  hitbox: THREE.Mesh;
}

export function createStorageDoorGroup(anisotropy: number, doorWidth = 1.82): StorageDoorVisualHandle {
  const group = new THREE.Group();
  const doorPivot = new THREE.Group();
  // Hinged at left jamb (-doorWidth * 0.5)
  doorPivot.position.set(-doorWidth * 0.5, 0, 0);

  const leafW = doorWidth - 0.04;
  const leafH = 2.64;
  const steelMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.42, metalness: 0.45 });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.3, metalness: 0.75 });
  const visionGlassMat = new THREE.MeshPhysicalMaterial({
    color: '#dbeafe',
    roughness: 0.12,
    transparent: true,
    opacity: 0.34,
  });

  const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(leafW, leafH, 0.055), steelMat);
  doorLeaf.position.set(leafW * 0.5, leafH * 0.5, 0);
  doorLeaf.castShadow = true;
  doorLeaf.receiveShadow = true;

  // Kickplate + Safety Vision Glass Pane + Stainless Push Bar
  const kickplate = new THREE.Mesh(new THREE.BoxGeometry(leafW - 0.08, 0.28, 0.064), trimMat);
  kickplate.position.set(leafW * 0.5, 0.16, 0);

  const visionFrame = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.62, 0.065), trimMat);
  visionFrame.position.set(leafW * 0.5 + 0.28, 1.88, 0);
  const visionGlass = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.52, 0.072), visionGlassMat);
  visionGlass.position.set(leafW * 0.5 + 0.28, 1.88, 0);

  const pushBar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, leafW * 0.68, 8), trimMat);
  pushBar.rotation.z = Math.PI / 2;
  pushBar.position.set(leafW * 0.5, 1.06, 0.058);
  const pushBarBack = pushBar.clone();
  pushBarBack.position.z = -0.058;

  // Door plaque ("STAFF ONLY - BACKROOM STORAGE")
  const plaqueCanvas = document.createElement('canvas');
  plaqueCanvas.width = 512;
  plaqueCanvas.height = 128;
  const pCtx = plaqueCanvas.getContext('2d');
  if (pCtx) {
    pCtx.fillStyle = '#0f172a';
    pCtx.fillRect(0, 0, 512, 128);
    pCtx.strokeStyle = '#facc15';
    pCtx.lineWidth = 6;
    pCtx.strokeRect(6, 6, 500, 116);
    pCtx.fillStyle = '#facc15';
    pCtx.font = 'bold 34px system-ui, sans-serif';
    pCtx.textAlign = 'center';
    pCtx.fillText('STAFF ONLY', 256, 52);
    pCtx.fillStyle = '#f8fafc';
    pCtx.font = 'bold 26px system-ui, sans-serif';
    pCtx.fillText('BACKROOM STORAGE · BASEMENT', 256, 94);
  }
  const plaqueTex = new THREE.CanvasTexture(plaqueCanvas);
  plaqueTex.colorSpace = THREE.SRGBColorSpace;
  plaqueTex.anisotropy = Math.max(1, anisotropy);
  const plaqueMat = new THREE.MeshBasicMaterial({ map: plaqueTex });
  const plaqueFront = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.18), plaqueMat);
  plaqueFront.position.set(leafW * 0.36, 1.62, 0.032);
  const plaqueBack = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.18), plaqueMat);
  plaqueBack.position.set(leafW * 0.36, 1.62, -0.032);
  plaqueBack.rotation.y = Math.PI;

  const hitbox = new THREE.Mesh(
    new THREE.BoxGeometry(leafW, leafH, 0.24),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitbox.position.set(leafW * 0.5, leafH * 0.5, 0);
  hitbox.userData = { interactType: 'storage_door' };
  hitbox.layers.set(1);

  doorPivot.add(
    doorLeaf,
    kickplate,
    visionFrame,
    visionGlass,
    pushBar,
    pushBarBack,
    plaqueFront,
    plaqueBack,
    hitbox,
  );
  group.add(doorPivot);
  return { group, doorPivot, hitbox };
}

export function createUpperFloorStaircaseGroup(
  stairLength: number,
  riseHeight: number,
  floorLabel: string,
  anisotropy: number,
  width = 1.52,
): THREE.Group {
  const group = new THREE.Group();
  const oakMat = new THREE.MeshStandardMaterial({ color: '#b47b48', roughness: 0.58 });
  const stringerMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.4, metalness: 0.55 });
  const railMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.25, metalness: 0.78 });

  const steps = 16;
  const dz = stairLength / steps;
  const dy = riseHeight / steps;

  for (let i = 0; i < steps; i++) {
    const sy = (i + 0.5) * dy;
    const sz = -(i + 0.5) * dz;
    const tread = new THREE.Mesh(new THREE.BoxGeometry(width - 0.1, 0.14, dz + 0.05), oakMat);
    tread.position.set(0, sy, sz);
    tread.castShadow = true;
    tread.receiveShadow = true;
    group.add(tread);
  }

  const slopeAngle = Math.atan2(riseHeight, stairLength);
  const railLen = Math.hypot(stairLength, riseHeight);
  [-width * 0.46, width * 0.46].forEach((rx) => {
    const stringer = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, railLen), stringerMat);
    stringer.position.set(rx, riseHeight * 0.5 - 0.05, -stairLength * 0.5);
    stringer.rotation.x = slopeAngle;
    const handrail = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, railLen, 8), railMat);
    handrail.position.set(rx, riseHeight * 0.5 + 0.92, -stairLength * 0.5);
    handrail.rotation.x = Math.PI / 2 + slopeAngle;
    group.add(stringer, handrail);
  });

  const signTex = createNeighborStorefrontTexture(floorLabel, 'WALK UPSTAIRS', '#0f172a', '#38bdf8', anisotropy);
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(1.18, 0.34),
    new THREE.MeshBasicMaterial({ map: signTex }),
  );
  sign.position.set(0, 2.38, -0.35);
  group.add(sign);

  return group;
}

export function createBroomToolGroup(): THREE.Group {
  const group = new THREE.Group();
  const handleMat = new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.6 });
  const capMat = new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.42 });
  const bristleMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.88 });

  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.32, 8), handleMat);
  handle.position.y = 0.72;
  const headCap = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 0.08), capMat);
  headCap.position.y = 0.1;
  const bristles = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.075), bristleMat);
  bristles.position.y = 0.02;
  group.add(handle, headCap, bristles);
  return group;
}

export function createBroomStandGroup(): { group: THREE.Group; hitbox: THREE.Mesh; broomMesh: THREE.Group } {
  const group = new THREE.Group();
  const rackMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.45, metalness: 0.55 });
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.04), rackMat);
  plate.position.set(0, 1.35, 0);
  const dustpanMat = new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.48 });
  const pan = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.09), dustpanMat);
  pan.position.set(-0.12, 0.15, 0.05);
  const broomMesh = createBroomToolGroup();
  broomMesh.position.set(0.11, 0.08, 0.05);

  const hitbox = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 1.5, 0.35),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitbox.position.set(0, 0.75, 0.08);
  hitbox.userData = { interactType: 'broom_stand' };
  hitbox.layers.set(1);

  group.add(plate, pan, broomMesh, hitbox);
  return { group, hitbox, broomMesh };
}





