import * as THREE from 'three';
import type { CustomerAppearance } from '../game/types';
import {
  addContactShadow,
  createBasketMesh,
  getRupeeDenomTexture,
  getSharedEmoteMaterials,
  type CustomerVisualHandle,
} from './models';

export interface ArticulatedNPCHandle extends CustomerVisualHandle {
  gender: 'boy' | 'girl';
  kneeL: THREE.Group;
  kneeR: THREE.Group;
  ankleL: THREE.Group;
  ankleR: THREE.Group;
  elbowL: THREE.Group;
  elbowR: THREE.Group;
  walkPhase: number;
}

export interface NPCPoseInput {
  moving: boolean;
  moveDist: number;
  walkSpeed: number;
  timeSec: number;
  hasBasket: boolean;
  hasTrolley: boolean;
  atCounter: boolean;
  browsingShelf?: boolean;
  headLookYaw?: number;
  headLookPitch?: number;
  phaseOffset?: number;
}

function inferGender(appearance: CustomerAppearance): 'boy' | 'girl' {
  if (appearance.gender) return appearance.gender;
  if (appearance.hairStyle === 'bob') return 'girl';
  const code = (appearance.shirtColor.charCodeAt(1) || 0) + (appearance.hairColor.charCodeAt(1) || 0);
  return code % 2 === 0 ? 'girl' : 'boy';
}

function buildArticulatedLeg(
  pantsMat: THREE.Material,
  shoeMat: THREE.Material,
  soleMat: THREE.Material,
  gender: 'boy' | 'girl',
): { hip: THREE.Group; knee: THREE.Group; ankle: THREE.Group } {
  const hip = new THREE.Group();
  const thighRad = gender === 'girl' ? 0.066 : 0.072;
  const calfRad = gender === 'girl' ? 0.05 : 0.056;

  // Hip-to-knee length ~0.38m
  const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(thighRad, 0.25, 6, 12), pantsMat);
  thigh.position.y = -0.19;
  hip.add(thigh);

  const knee = new THREE.Group();
  knee.position.set(0, -0.37, 0);
  hip.add(knee);

  const kneeJoint = new THREE.Mesh(new THREE.SphereGeometry(thighRad * 0.86, 10, 8), pantsMat);
  knee.add(kneeJoint);

  // Knee-to-ankle length ~0.37m
  const calf = new THREE.Mesh(new THREE.CapsuleGeometry(calfRad, 0.25, 6, 12), pantsMat);
  calf.position.y = -0.185;
  knee.add(calf);

  const ankle = new THREE.Group();
  ankle.position.set(0, -0.38, 0.025);
  knee.add(ankle);

  const shoeScale = gender === 'girl' ? 0.92 : 1.0;
  const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.054 * shoeScale, 0.11 * shoeScale, 6, 10), shoeMat);
  upper.rotation.x = Math.PI / 2;
  upper.scale.set(1.14, 1.0, 0.76);
  upper.position.set(0, 0.022, 0.01);

  const heel = new THREE.Mesh(new THREE.CylinderGeometry(0.05 * shoeScale, 0.054 * shoeScale, 0.062, 10), shoeMat);
  heel.position.set(0, 0.032, -0.042);

  const sole = new THREE.Mesh(new THREE.CapsuleGeometry(0.057 * shoeScale, 0.118 * shoeScale, 6, 10), soleMat);
  sole.rotation.x = Math.PI / 2;
  sole.scale.set(1.16, 1.0, 0.34);
  sole.position.set(0, -0.006, 0.01);

  ankle.add(upper, heel, sole);
  return { hip, knee, ankle };
}

function buildArticulatedArm(
  shirtMat: THREE.Material,
  skinMat: THREE.Material,
  isLeft: boolean,
  gender: 'boy' | 'girl',
  longSleeve: boolean,
): { shoulder: THREE.Group; elbow: THREE.Group } {
  const shoulder = new THREE.Group();
  const deltoidR = gender === 'girl' ? 0.039 : 0.045;
  const armR = gender === 'girl' ? 0.037 : 0.043;
  const foreR = gender === 'girl' ? 0.031 : 0.036;

  const deltoid = new THREE.Mesh(new THREE.SphereGeometry(deltoidR, 10, 8), shirtMat);
  deltoid.position.set(isLeft ? 0.012 : -0.012, -0.014, 0);
  const upperArm = new THREE.Mesh(new THREE.CapsuleGeometry(armR, 0.15, 6, 10), shirtMat);
  upperArm.position.y = -0.11;
  shoulder.add(deltoid, upperArm);

  const elbow = new THREE.Group();
  elbow.position.set(isLeft ? 0.005 : -0.005, -0.225, 0);
  shoulder.add(elbow);

  const foreMat = longSleeve ? shirtMat : skinMat;
  const elbowCap = new THREE.Mesh(new THREE.SphereGeometry(foreR * 1.04, 8, 8), foreMat);
  const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(foreR, 0.16, 6, 10), foreMat);
  forearm.position.set(0, -0.1, 0.008);

  const hand = new THREE.Mesh(new THREE.CapsuleGeometry(foreR * 0.84, 0.038, 6, 8), skinMat);
  hand.scale.set(0.74, 1.0, 1.18);
  hand.position.set(0, -0.225, 0.016);

  elbow.add(elbowCap, forearm, hand);
  return { shoulder, elbow };
}

function buildDetailedHead(
  skinMat: THREE.Material,
  hairMat: THREE.Material,
  hairStyle: CustomerAppearance['hairStyle'],
  gender: 'boy' | 'girl',
  accentColor: string,
): THREE.Group {
  const head = new THREE.Group();

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.114, 16, 12), skinMat);
  cranium.scale.set(gender === 'girl' ? 0.89 : 0.93, 1.08, 0.97);
  cranium.position.y = 0.03;

  const jaw = new THREE.Mesh(new THREE.SphereGeometry(gender === 'girl' ? 0.078 : 0.086, 12, 10), skinMat);
  jaw.scale.set(gender === 'girl' ? 0.82 : 0.88, 0.84, 0.92);
  jaw.position.set(0, -0.04, 0.015);
  head.add(cranium, jaw);

  const earGeo = new THREE.SphereGeometry(0.023, 8, 8);
  const earOffset = gender === 'girl' ? 0.1 : 0.106;
  [-earOffset, earOffset].forEach((ex) => {
    const ear = new THREE.Mesh(earGeo, skinMat);
    ear.scale.set(0.46, 1.02, 0.72);
    ear.position.set(ex, 0.014, -0.01);
    head.add(ear);
  });

  // Facial features: sclera + iris + pupil + arched/defined brows + sculpted nose + lips
  const scleraMat = new THREE.MeshBasicMaterial({ color: '#f8fafc' });
  const irisMat = new THREE.MeshBasicMaterial({ color: '#3b2f2f' });
  const pupilMat = new THREE.MeshBasicMaterial({ color: '#0f172a' });
  [-0.04, 0.04].forEach((ex) => {
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.017, 8, 8), scleraMat);
    sclera.scale.set(1.16, gender === 'girl' ? 0.76 : 0.68, 0.45);
    sclera.position.set(ex, 0.032, 0.102);

    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.0105, 8, 8), irisMat);
    iris.scale.set(1, 1, 0.42);
    iris.position.set(ex, 0.032, 0.107);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.0058, 6, 6), pupilMat);
    pupil.position.set(ex, 0.032, 0.11);

    const brow = new THREE.Mesh(
      new THREE.CapsuleGeometry(gender === 'girl' ? 0.0042 : 0.0056, 0.028, 4, 6),
      hairMat,
    );
    brow.rotation.z = Math.PI / 2 + (ex < 0 ? 0.09 : -0.09);
    brow.position.set(ex, 0.056, 0.106);
    head.add(sclera, iris, pupil, brow);
  });

  const nose = new THREE.Mesh(new THREE.CapsuleGeometry(0.01, 0.023, 4, 8), skinMat);
  nose.rotation.x = -0.24;
  nose.position.set(0, 0.006, 0.112);

  const lipColor = gender === 'girl' ? '#9e4742' : '#8a4c42';
  const mouth = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.0055, 0.028, 4, 6),
    new THREE.MeshStandardMaterial({ color: lipColor, roughness: 0.5 }),
  );
  mouth.rotation.z = Math.PI / 2;
  mouth.position.set(0, -0.052, 0.1);
  head.add(nose, mouth);

  // Gender-authentic hairstyles
  if (gender === 'girl') {
    const crown = new THREE.Mesh(new THREE.SphereGeometry(0.123, 16, 12), hairMat);
    crown.scale.set(0.95, 1.04, 1.04);
    crown.position.set(0, 0.048, -0.014);
    head.add(crown);

    // Side bangs framing temples cleanly
    [-0.072, 0.072].forEach((bx) => {
      const bang = new THREE.Mesh(new THREE.CapsuleGeometry(0.028, 0.078, 4, 8), hairMat);
      bang.position.set(bx, 0.048, 0.055);
      bang.rotation.z = bx < 0 ? 0.24 : -0.24;
      bang.rotation.x = 0.15;
      head.add(bang);
    });

    if (hairStyle === 'tall') {
      // High sculpted ponytail with colored hairband & flowing back tail
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(0.032, 0.009, 6, 12),
        new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.55 }),
      );
      band.position.set(0, 0.075, -0.122);
      band.rotation.x = Math.PI * 0.35;

      const ponytail = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.22, 6, 10), hairMat);
      ponytail.position.set(0, -0.02, -0.155);
      ponytail.rotation.x = 0.28;
      head.add(band, ponytail);
    } else if (hairStyle === 'bob') {
      // Shoulder-length layered open hair cascading behind ears
      const backCurtain = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.145, 0.24, 14, 1, false, Math.PI * 0.58, Math.PI * 1.84),
        hairMat,
      );
      backCurtain.position.set(0, -0.048, -0.015);
      head.add(backCurtain);
    } else {
      // Chic chin-length layered bob
      const bobCurtain = new THREE.Mesh(
        new THREE.CylinderGeometry(0.118, 0.128, 0.16, 14, 1, false, Math.PI * 0.65, Math.PI * 1.7),
        hairMat,
      );
      bobCurtain.position.set(0, -0.02, -0.014);
      head.add(bobCurtain);
    }
  } else {
    if (hairStyle === 'cap') {
      const capMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.62 });
      const crown = new THREE.Mesh(
        new THREE.SphereGeometry(0.124, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
        capMat,
      );
      crown.scale.set(0.95, 1.0, 1.04);
      crown.position.set(0, 0.05, -0.005);
      const visor = new THREE.Mesh(
        new THREE.CylinderGeometry(0.115, 0.125, 0.018, 14, 1, false, -Math.PI * 0.42, Math.PI * 0.84),
        capMat,
      );
      visor.position.set(0, 0.068, 0.065);
      visor.rotation.x = 0.14;
      const backHair = new THREE.Mesh(new THREE.SphereGeometry(0.105, 12, 8), hairMat);
      backHair.scale.set(0.9, 0.72, 0.7);
      backHair.position.set(0, 0.01, -0.04);
      head.add(crown, visor, backHair);
    } else if (hairStyle === 'tall') {
      const hairBase = new THREE.Mesh(
        new THREE.SphereGeometry(0.119, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
        hairMat,
      );
      hairBase.position.set(0, 0.048, -0.01);
      const quiff = new THREE.Mesh(new THREE.CapsuleGeometry(0.058, 0.085, 6, 10), hairMat);
      quiff.rotation.x = Math.PI / 2 - 0.28;
      quiff.position.set(0, 0.142, 0.015);
      head.add(hairBase, quiff);
    } else {
      const hairCap = new THREE.Mesh(
        new THREE.SphereGeometry(0.12, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.64),
        hairMat,
      );
      hairCap.scale.set(0.94, 1.02, 1.02);
      hairCap.position.set(0, 0.045, -0.012);
      head.add(hairCap);
    }
  }

  return head;
}

export function createNPCHumanoidRig(appearance: CustomerAppearance): ArticulatedNPCHandle {
  const gender = inferGender(appearance);
  const group = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({ color: appearance.skinColor, roughness: 0.56 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: appearance.shirtColor, roughness: 0.72 });
  const shirtAccentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(appearance.shirtColor).multiplyScalar(0.75),
    roughness: 0.76,
  });
  const pantsMat = new THREE.MeshStandardMaterial({ color: appearance.pantsColor, roughness: 0.78 });
  const hairMat = new THREE.MeshStandardMaterial({ color: appearance.hairColor, roughness: 0.62 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.5 });
  const soleMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.74 });
  const beltMat = new THREE.MeshStandardMaterial({ color: '#27272a', roughness: 0.44, metalness: 0.32 });

  const seed = Math.abs((appearance.shirtColor.charCodeAt(2) || 1) + (appearance.pantsColor.charCodeAt(1) || 2));
  const longSleeve = seed % 2 === 0;

  const shadowDisc = addContactShadow(group, 0.72, 0.72, 0.006, 0.32);

  // Articulated legs with hip, knee, and ankle pivots
  const hipOffsetX = gender === 'girl' ? 0.088 : 0.095;
  const legLeftRig = buildArticulatedLeg(pantsMat, shoeMat, soleMat, gender);
  legLeftRig.hip.position.set(-hipOffsetX, 0.78, 0);
  const legRightRig = buildArticulatedLeg(pantsMat, shoeMat, soleMat, gender);
  legRightRig.hip.position.set(hipOffsetX, 0.78, 0);

  // Anatomical torso differentiated between Boy and Girl builds
  const torso = new THREE.Group();
  torso.position.y = 0.78;

  const pelvis = new THREE.Mesh(
    new THREE.CapsuleGeometry(gender === 'girl' ? 0.09 : 0.086, gender === 'girl' ? 0.145 : 0.135, 6, 12),
    pantsMat,
  );
  pelvis.rotation.z = Math.PI / 2;
  pelvis.scale.set(1.0, 1.0, 0.85);
  pelvis.position.y = 0.01;

  const topRadius = gender === 'girl' ? 0.142 : 0.166;
  const waistRadius = gender === 'girl' ? 0.118 : 0.136;
  const ribcage = new THREE.Mesh(new THREE.CylinderGeometry(topRadius, waistRadius, 0.44, 16), shirtMat);
  ribcage.scale.set(gender === 'girl' ? 1.08 : 1.16, 1.0, gender === 'girl' ? 0.66 : 0.69);
  ribcage.position.y = 0.28;

  const shoulderBridge = new THREE.Mesh(
    new THREE.CapsuleGeometry(gender === 'girl' ? 0.068 : 0.084, gender === 'girl' ? 0.21 : 0.26, 6, 12),
    shirtMat,
  );
  shoulderBridge.rotation.z = Math.PI / 2;
  shoulderBridge.scale.set(1.0, 1.0, 0.76);
  shoulderBridge.position.y = 0.485;

  const waistBelt = new THREE.Mesh(
    new THREE.CylinderGeometry(waistRadius * 1.04, waistRadius * 1.06, 0.052, 16),
    beltMat,
  );
  waistBelt.scale.set(1.12, 1.0, 0.7);
  waistBelt.position.y = 0.06;

  // Tunic hem / shirt hem drape for layered urban / Indian casual silhouette
  const hemDrape = new THREE.Mesh(
    new THREE.CylinderGeometry(waistRadius * 1.08, waistRadius * (gender === 'girl' ? 1.24 : 1.14), gender === 'girl' ? 0.18 : 0.09, 16),
    shirtMat,
  );
  hemDrape.scale.set(1.12, 1.0, 0.7);
  hemDrape.position.y = gender === 'girl' ? 0.02 : 0.065;

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.019, 8, 14), shirtAccentMat);
  collar.rotation.x = Math.PI / 2 - 0.18;
  collar.position.set(0, 0.54, 0.01);

  if (gender === 'boy') {
    [-0.036, 0.036].forEach((lx) => {
      const lapel = new THREE.Mesh(new THREE.CapsuleGeometry(0.015, 0.21, 4, 8), shirtAccentMat);
      lapel.position.set(lx, 0.38, 0.104);
      lapel.rotation.z = lx < 0 ? -0.14 : 0.14;
      torso.add(lapel);
    });
  } else {
    // Subtle scarf/dupatta collar accent or cardigan placket
    const placket = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.32, 0.014), shirtAccentMat);
    placket.position.set(0, 0.36, 0.098);
    torso.add(placket);
  }

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.054, 0.11, 12), skinMat);
  neck.position.y = 0.59;
  torso.add(pelvis, ribcage, shoulderBridge, waistBelt, hemDrape, collar, neck);

  // Head mounted at neck top
  const head = buildDetailedHead(skinMat, hairMat, appearance.hairStyle, gender, appearance.shirtColor);
  head.position.y = 1.49;

  // Articulated shoulders + elbows + hands
  const armOffsetX = gender === 'girl' ? 0.178 : 0.205;
  const armLeftRig = buildArticulatedArm(shirtMat, skinMat, true, gender, longSleeve);
  armLeftRig.shoulder.position.set(-armOffsetX, 1.29, 0);
  const armRightRig = buildArticulatedArm(shirtMat, skinMat, false, gender, longSleeve);
  armRightRig.shoulder.position.set(armOffsetX, 1.29, 0);

  // Shopping basket attached to right elbow forearm
  const basketGroup = createBasketMesh('#2c4866');
  basketGroup.position.set(0.025, -0.24, 0.065);
  basketGroup.rotation.y = Math.PI / 2;
  basketGroup.visible = false;
  const basketItemsGroup = new THREE.Group();
  basketItemsGroup.position.set(0, 0.03, 0);
  basketGroup.add(basketItemsGroup);
  armRightRig.elbow.add(basketGroup);

  // Payment hand group held forward during checkout (Card or INR Cash)
  const paymentHandGroup = new THREE.Group();
  paymentHandGroup.position.set(-0.01, -0.23, 0.065);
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
  armRightRig.elbow.add(paymentHandGroup);

  // Carrier shopping bag on left hand after purchase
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
  bagGroup.add(bagBody, bagBand, bagHandle);
  bagGroup.position.set(-0.03, -0.27, 0.03);
  bagGroup.rotation.y = Math.PI / 2;
  bagGroup.visible = false;
  armLeftRig.elbow.add(bagGroup);

  // Rainy-day umbrella attached to left hand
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
  umbrellaGroup.position.set(-0.01, -0.22, 0.035);
  umbrellaGroup.rotation.x = 0.62;
  umbrellaGroup.visible = false;
  armLeftRig.elbow.add(umbrellaGroup);

  // 4-Wheeled Chrome Shopping Trolley pushed forward (+Z)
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

  const chassisBarL = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.56, 8), trolleyChromeMat);
  chassisBarL.rotation.x = Math.PI / 2;
  chassisBarL.position.set(-0.2, 0.14, 0.64);
  const chassisBarR = chassisBarL.clone();
  chassisBarR.position.x = 0.2;
  const lowerTray = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.018, 0.48), trolleyChromeMat);
  lowerTray.position.set(0, 0.16, 0.64);

  [-0.2, 0.2].forEach((px) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.014, 0.84, 8), trolleyChromeMat);
    post.position.set(px, 0.55, 0.38);
    post.rotation.x = -0.1;
    trolleyGroup.add(post);
  });
  const pushHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.44, 10), trolleyAccentMat);
  pushHandle.rotation.z = Math.PI / 2;
  pushHandle.position.set(0, 0.96, 0.34);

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

  group.add(
    legLeftRig.hip,
    legRightRig.hip,
    torso,
    head,
    armLeftRig.shoulder,
    armRightRig.shoulder,
    trolleyGroup,
    emoteSprite,
  );
  group.scale.setScalar(appearance.heightScale);
  group.traverse((c) => {
    const mesh = c as THREE.Mesh;
    if (mesh.isMesh && mesh !== shadowDisc && (mesh.material as THREE.Material).depthWrite !== false) {
      mesh.castShadow = true;
    }
  });

  return {
    gender,
    group,
    torso,
    head,
    legL: legLeftRig.hip,
    legR: legRightRig.hip,
    kneeL: legLeftRig.knee,
    kneeR: legRightRig.knee,
    ankleL: legLeftRig.ankle,
    ankleR: legRightRig.ankle,
    armL: armLeftRig.shoulder,
    armR: armRightRig.shoulder,
    elbowL: armLeftRig.elbow,
    elbowR: armRightRig.elbow,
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
    walkPhase: 0,
  };
}

/**
 * Updates articulated human posture, distance-synced leg & knee gait, hip sway,
 * elbow counter-swing, breathing idle, shelf browsing reach, and checkout hand-off.
 */
export function updateNPCHumanoidPose(
  vis: CustomerVisualHandle,
  pose: NPCPoseInput,
  dt: number,
): void {
  const art = vis as Partial<ArticulatedNPCHandle>;
  const hasJoints = Boolean(art.kneeL && art.kneeR && art.elbowL && art.elbowR);
  const phaseOffset = pose.phaseOffset ?? 0;

  if (pose.moving) {
    const strideInc = pose.moveDist > 0.0005 ? pose.moveDist * 3.85 : dt * Math.max(1.2, pose.walkSpeed) * 5.2;
    const prevPhase = art.walkPhase ?? 0;
    const nextPhase = prevPhase + strideInc;
    if (hasJoints) {
      art.walkPhase = nextPhase;
    }
    const ph = hasJoints ? nextPhase + phaseOffset : pose.timeSec * 6.8 + phaseOffset;
    const sinPh = Math.sin(ph);
    const cosPh = Math.cos(ph);

    // Hip swing & natural knee lift on trailing/swinging leg
    const swing = sinPh * 0.46;
    vis.legL.rotation.x = THREE.MathUtils.damp(vis.legL.rotation.x, swing, 16, dt);
    vis.legR.rotation.x = THREE.MathUtils.damp(vis.legR.rotation.x, -swing, 16, dt);

    if (art.kneeL && art.kneeR) {
      const kneeBendL = Math.max(0.05, -cosPh * 0.52 + 0.14);
      const kneeBendR = Math.max(0.05, cosPh * 0.52 + 0.14);
      art.kneeL.rotation.x = THREE.MathUtils.damp(art.kneeL.rotation.x, kneeBendL, 16, dt);
      art.kneeR.rotation.x = THREE.MathUtils.damp(art.kneeR.rotation.x, kneeBendR, 16, dt);
    }

    // Subtle hip sway & natural stride bounce
    const bounce = Math.abs(sinPh) * 0.024;
    vis.torso.position.y = THREE.MathUtils.damp(vis.torso.position.y, 0.78 + bounce, 14, dt);
    vis.torso.rotation.z = THREE.MathUtils.damp(vis.torso.rotation.z, sinPh * 0.032, 12, dt);
    vis.torso.rotation.y = THREE.MathUtils.damp(vis.torso.rotation.y, -sinPh * 0.055, 12, dt);

    if (pose.hasTrolley) {
      vis.armL.rotation.x = THREE.MathUtils.damp(vis.armL.rotation.x, -0.68, 12, dt);
      vis.armR.rotation.x = THREE.MathUtils.damp(vis.armR.rotation.x, -0.68, 12, dt);
      if (art.elbowL && art.elbowR) {
        art.elbowL.rotation.x = THREE.MathUtils.damp(art.elbowL.rotation.x, -0.35, 12, dt);
        art.elbowR.rotation.x = THREE.MathUtils.damp(art.elbowR.rotation.x, -0.35, 12, dt);
      }
    } else {
      const targetArmL = -swing * 0.62;
      const targetArmR = pose.hasBasket ? -0.44 + cosPh * 0.04 : swing * 0.62;
      vis.armL.rotation.x = THREE.MathUtils.damp(vis.armL.rotation.x, targetArmL, 14, dt);
      vis.armR.rotation.x = THREE.MathUtils.damp(vis.armR.rotation.x, targetArmR, 14, dt);
      vis.armR.rotation.y = THREE.MathUtils.damp(vis.armR.rotation.y, 0, 12, dt);
      if (art.elbowL && art.elbowR) {
        art.elbowL.rotation.x = THREE.MathUtils.damp(art.elbowL.rotation.x, -0.26 - Math.max(0, -sinPh) * 0.2, 14, dt);
        art.elbowR.rotation.x = THREE.MathUtils.damp(
          art.elbowR.rotation.x,
          pose.hasBasket ? -0.65 : -0.26 - Math.max(0, sinPh) * 0.2,
          14,
          dt,
        );
      }
    }

    const lookYaw = pose.headLookYaw ?? 0;
    const lookPitch = pose.headLookPitch ?? 0;
    vis.head.rotation.y = THREE.MathUtils.damp(vis.head.rotation.y, lookYaw, 8, dt);
    vis.head.rotation.x = THREE.MathUtils.damp(vis.head.rotation.x, lookPitch, 8, dt);
  } else {
    // Relaxed standing idle / browsing shelf / checkout hand-off
    vis.legL.rotation.x = THREE.MathUtils.damp(vis.legL.rotation.x, 0, 10, dt);
    vis.legR.rotation.x = THREE.MathUtils.damp(vis.legR.rotation.x, 0, 10, dt);
    if (art.kneeL && art.kneeR) {
      art.kneeL.rotation.x = THREE.MathUtils.damp(art.kneeL.rotation.x, 0.02, 10, dt);
      art.kneeR.rotation.x = THREE.MathUtils.damp(art.kneeR.rotation.x, 0.02, 10, dt);
    }

    const breath = Math.sin(pose.timeSec * 2.1 + phaseOffset) * 0.007;
    vis.torso.position.y = THREE.MathUtils.damp(vis.torso.position.y, 0.78 + breath, 10, dt);
    vis.torso.rotation.z = THREE.MathUtils.damp(vis.torso.rotation.z, 0, 10, dt);
    vis.torso.rotation.y = THREE.MathUtils.damp(vis.torso.rotation.y, 0, 10, dt);

    if (pose.hasTrolley) {
      vis.armL.rotation.x = THREE.MathUtils.damp(vis.armL.rotation.x, -0.68, 10, dt);
      vis.armR.rotation.x = THREE.MathUtils.damp(vis.armR.rotation.x, -0.68, 10, dt);
      if (art.elbowL && art.elbowR) {
        art.elbowL.rotation.x = THREE.MathUtils.damp(art.elbowL.rotation.x, -0.35, 10, dt);
        art.elbowR.rotation.x = THREE.MathUtils.damp(art.elbowR.rotation.x, -0.35, 10, dt);
      }
    } else if (pose.atCounter) {
      vis.armL.rotation.x = THREE.MathUtils.damp(vis.armL.rotation.x, -0.05, 10, dt);
      vis.armR.rotation.x = THREE.MathUtils.damp(vis.armR.rotation.x, -0.82, 10, dt);
      vis.armR.rotation.y = THREE.MathUtils.damp(vis.armR.rotation.y, -0.14, 10, dt);
      if (art.elbowL && art.elbowR) {
        art.elbowL.rotation.x = THREE.MathUtils.damp(art.elbowL.rotation.x, -0.18, 10, dt);
        art.elbowR.rotation.x = THREE.MathUtils.damp(art.elbowR.rotation.x, -0.42, 10, dt);
      }
    } else if (pose.browsingShelf) {
      const reachWave = Math.max(0, Math.sin(pose.timeSec * 2.4 + phaseOffset));
      vis.armL.rotation.x = THREE.MathUtils.damp(vis.armL.rotation.x, -0.08, 10, dt);
      vis.armR.rotation.x = THREE.MathUtils.damp(vis.armR.rotation.x, -0.62 - reachWave * 0.28, 10, dt);
      vis.armR.rotation.y = THREE.MathUtils.damp(vis.armR.rotation.y, 0.08, 10, dt);
      if (art.elbowL && art.elbowR) {
        art.elbowL.rotation.x = THREE.MathUtils.damp(art.elbowL.rotation.x, -0.22, 10, dt);
        art.elbowR.rotation.x = THREE.MathUtils.damp(art.elbowR.rotation.x, -0.45, 10, dt);
      }
    } else {
      vis.armL.rotation.x = THREE.MathUtils.damp(vis.armL.rotation.x, 0, 10, dt);
      const idleRight = pose.hasBasket ? -0.44 : 0;
      vis.armR.rotation.x = THREE.MathUtils.damp(vis.armR.rotation.x, idleRight, 10, dt);
      vis.armR.rotation.y = THREE.MathUtils.damp(vis.armR.rotation.y, 0, 10, dt);
      if (art.elbowL && art.elbowR) {
        art.elbowL.rotation.x = THREE.MathUtils.damp(art.elbowL.rotation.x, -0.16, 10, dt);
        art.elbowR.rotation.x = THREE.MathUtils.damp(art.elbowR.rotation.x, pose.hasBasket ? -0.64 : -0.16, 10, dt);
      }
    }

    const defaultLook = pose.atCounter
      ? Math.sin(pose.timeSec * 0.8 + phaseOffset) * 0.04
      : Math.sin(pose.timeSec * 1.4 + phaseOffset) * 0.16;
    const targetLookYaw = pose.headLookYaw ?? defaultLook;
    const targetLookPitch = pose.headLookPitch ?? 0;
    vis.head.rotation.y = THREE.MathUtils.damp(vis.head.rotation.y, targetLookYaw, 8, dt);
    vis.head.rotation.x = THREE.MathUtils.damp(vis.head.rotation.x, targetLookPitch, 8, dt);
  }
}
