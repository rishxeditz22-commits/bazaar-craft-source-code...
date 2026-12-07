import * as THREE from 'three';

export type VehicleModelVariant = 'sedan' | 'suv' | 'hatchback' | 'van' | 'scooter' | 'delivery_van';

export interface BuiltVehicleGroup {
  group: THREE.Group;
  wheels: THREE.Object3D[];
  wheelRadius: number;
  paintMats: THREE.MeshStandardMaterial[];
  headlightMats: THREE.MeshStandardMaterial[];
  brakeMats: THREE.MeshStandardMaterial[];
  hazardMats: THREE.MeshStandardMaterial[];
  targetLength: number;
}

function makeWheelAssembly(
  radius: number,
  width: number,
  tireMat: THREE.Material,
  rimMat: THREE.Material,
  spokeMat: THREE.Material,
  darkHubMat: THREE.Material,
  caliperMat: THREE.Material,
  outerSide: 1 | -1,
  index: number,
): { mount: THREE.Group; spinPivot: THREE.Group } {
  const mount = new THREE.Group();
  mount.name = `wheel_mount_${index}`;

  const spinPivot = new THREE.Group();
  spinPivot.name = `wheel_spin_${index}`;

  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 24);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;

  const wallGeo = new THREE.CylinderGeometry(radius * 0.96, radius * 0.62, width * 0.12, 18);
  wallGeo.rotateZ(Math.PI / 2);
  const wallOuter = new THREE.Mesh(wallGeo, tireMat);
  wallOuter.position.x = outerSide * width * 0.45;
  const wallInner = new THREE.Mesh(wallGeo, tireMat);
  wallInner.position.x = -outerSide * width * 0.45;

  const treadGeo = new THREE.BoxGeometry(width * 0.86, radius * 0.055, radius * 0.13);
  for (let t = 0; t < 8; t++) {
    const a = (t / 8) * Math.PI * 2;
    const lug = new THREE.Mesh(treadGeo, tireMat);
    lug.position.set(0, Math.cos(a) * (radius - 0.008), Math.sin(a) * (radius - 0.008));
    lug.rotation.x = -a;
    spinPivot.add(lug);
  }

  const rimGeo = new THREE.CylinderGeometry(radius * 0.58, radius * 0.58, width * 0.96, 18);
  rimGeo.rotateZ(Math.PI / 2);
  const rim = new THREE.Mesh(rimGeo, rimMat);

  for (let s = 0; s < 5; s++) {
    const a = (s / 5) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(width * 0.14, radius * 0.46, radius * 0.11), spokeMat);
    spoke.position.set(outerSide * width * 0.46, Math.cos(a) * radius * 0.28, Math.sin(a) * radius * 0.28);
    spoke.rotation.x = -a;
    spinPivot.add(spoke);
  }

  const hubGeo = new THREE.CylinderGeometry(radius * 0.16, radius * 0.16, width * 1.04, 12);
  hubGeo.rotateZ(Math.PI / 2);
  const hub = new THREE.Mesh(hubGeo, darkHubMat);
  spinPivot.add(tire, wallOuter, wallInner, rim, hub);

  const caliper = new THREE.Mesh(
    new THREE.BoxGeometry(width * 0.24, radius * 0.24, radius * 0.18),
    caliperMat,
  );
  caliper.position.set(outerSide * width * 0.1, radius * 0.28, -radius * 0.24);

  mount.add(spinPivot, caliper);
  return { mount, spinPivot };
}

/**
 * Pure Three.js multi-part realistic vehicle builder (zero ExtrudeGeometry / zero protruding plane glitches).
 * Canonical coordinates:
 * - Forward direction: +X
 * - Up direction: +Y
 * - Ground contact: tire bottoms touch exactly y = 0
 */
export function buildRealisticVehicleCore(
  variant: VehicleModelVariant,
  bodyColorHex = '#2563eb',
): BuiltVehicleGroup {
  const group = new THREE.Group();
  group.name = `vehicle_${variant}`;

  const paintMat = new THREE.MeshStandardMaterial({
    name: 'vehicle_paint',
    color: bodyColorHex,
    roughness: 0.3,
    metalness: 0.42,
    envMapIntensity: 0.55,
  });
  const cargoMat = new THREE.MeshStandardMaterial({
    name: 'vehicle_cargo',
    color: variant === 'delivery_van' ? '#dadde2' : bodyColorHex,
    roughness: 0.52,
    metalness: 0.16,
    envMapIntensity: 0.34,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    name: 'vehicle_glass',
    color: '#88a7bf',
    roughness: 0.08,
    metalness: 0.16,
    envMapIntensity: 0.55,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const interiorMat = new THREE.MeshStandardMaterial({
    name: 'vehicle_interior',
    color: '#22252a',
    roughness: 0.88,
    metalness: 0.04,
  });
  const seatMat = new THREE.MeshStandardMaterial({
    name: 'vehicle_seat',
    color: '#373a40',
    roughness: 0.85,
    metalness: 0.04,
  });
  const driverJacketMat = new THREE.MeshStandardMaterial({
    name: 'vehicle_driver_jacket',
    color: variant === 'delivery_van' ? '#2c4a3e' : variant === 'scooter' ? '#7c4728' : '#28384d',
    roughness: 0.78,
  });
  const driverPantsMat = new THREE.MeshStandardMaterial({
    name: 'vehicle_driver_pants',
    color: '#1e293b',
    roughness: 0.82,
  });
  const driverSkinMat = new THREE.MeshStandardMaterial({
    name: 'vehicle_driver_skin',
    color: '#e0a984',
    roughness: 0.62,
  });
  const driverHairMat = new THREE.MeshStandardMaterial({
    name: 'vehicle_driver_hair',
    color: '#1c1917',
    roughness: 0.76,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    name: 'vehicle_trim',
    color: '#18181b',
    roughness: 0.78,
    metalness: 0.08,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    name: 'vehicle_tire',
    color: '#18181b',
    roughness: 0.88,
    metalness: 0.02,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    name: 'vehicle_chrome',
    color: '#cbd5e1',
    roughness: 0.24,
    metalness: 0.84,
    envMapIntensity: 0.45,
  });
  const spokeMat = new THREE.MeshStandardMaterial({
    name: 'vehicle_spoke',
    color: '#e2e8f0',
    roughness: 0.2,
    metalness: 0.86,
    envMapIntensity: 0.45,
  });
  const caliperMat = new THREE.MeshStandardMaterial({
    name: 'vehicle_caliper',
    color: '#8c272c',
    roughness: 0.38,
    metalness: 0.4,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    name: 'vehicle_headlight',
    color: '#fef9c3',
    emissive: '#fef08a',
    emissiveIntensity: 0.5,
    roughness: 0.2,
  });
  const brakeMat = new THREE.MeshStandardMaterial({
    name: 'vehicle_brakelight',
    color: '#ef4444',
    emissive: '#dc2626',
    emissiveIntensity: 0.55,
    roughness: 0.25,
  });
  const hazardMat = new THREE.MeshStandardMaterial({
    name: 'vehicle_hazard',
    color: '#f59e0b',
    emissive: '#f59e0b',
    emissiveIntensity: 0.15,
    roughness: 0.25,
  });

  const wheels: THREE.Object3D[] = [];

  if (variant === 'scooter') {
    const wheelR = 0.24;
    const frontWheel = makeWheelAssembly(wheelR, 0.12, tireMat, chromeMat, spokeMat, trimMat, caliperMat, 1, 0);
    frontWheel.mount.rotation.y = -Math.PI / 2;
    frontWheel.mount.position.set(0.58, wheelR, 0);
    const rearWheel = makeWheelAssembly(wheelR, 0.13, tireMat, chromeMat, spokeMat, trimMat, caliperMat, 1, 1);
    rearWheel.mount.rotation.y = -Math.PI / 2;
    rearWheel.mount.position.set(-0.56, wheelR, 0);
    wheels.push(frontWheel.spinPivot, rearWheel.spinPivot);

    const floorboard = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.1, 0.38), trimMat);
    floorboard.position.set(-0.02, 0.28, 0);
    const frontFender = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.28, 0.15, 14, 1, false, 0, Math.PI),
      paintMat,
    );
    frontFender.rotation.y = Math.PI / 2;
    frontFender.rotation.z = -0.35;
    frontFender.position.set(0.58, 0.28, 0);

    const apron = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.54, 6, 12), paintMat);
    apron.position.set(0.43, 0.68, 0);
    apron.rotation.z = 0.24;

    const forkL = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.52, 8), chromeMat);
    forkL.position.set(0.49, 0.46, -0.09);
    forkL.rotation.z = 0.26;
    const forkR = forkL.clone();
    forkR.position.z = 0.09;

    const screen = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.32, 0.32), glassMat);
    screen.rotation.z = 0.24;
    screen.position.set(0.42, 1.06, 0);
    screen.renderOrder = 2;

    const handlebar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.56, 8), chromeMat);
    handlebar.rotation.x = Math.PI / 2;
    handlebar.position.set(0.36, 0.96, 0);

    const seat = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.44, 6, 10), trimMat);
    seat.rotation.z = Math.PI / 2;
    seat.position.set(-0.22, 0.68, 0);

    const rearBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.34, 6, 10), paintMat);
    rearBody.rotation.z = Math.PI / 2;
    rearBody.position.set(-0.42, 0.52, 0);

    const muffler = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 0.44, 8), chromeMat);
    muffler.rotation.z = Math.PI / 2;
    muffler.position.set(-0.48, 0.26, 0.15);

    const rearBox = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, 0.42), paintMat);
    rearBox.position.set(-0.62, 0.8, 0);
    const boxStripe = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.05, 0.44), headlightMat);
    boxStripe.position.set(-0.62, 0.8, 0);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), headlightMat);
    head.name = 'headlight_0';
    head.position.set(0.56, 0.84, 0);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.08, 0.14), brakeMat);
    tail.name = 'brakelight_0';
    tail.position.set(-0.84, 0.62, 0);

    // Seated Scooter Rider NPC (helmet + visor + jacket torso + arms gripping handlebars + bent legs on floorboard)
    const riderGroup = new THREE.Group();
    riderGroup.name = 'scooter_rider';
    const pelvis = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.1, 6, 10), driverPantsMat);
    pelvis.position.set(-0.18, 0.8, 0);
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.125, 0.28, 6, 12), driverJacketMat);
    torso.position.set(-0.1, 1.07, 0);
    torso.rotation.z = -0.22;
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.052, 0.08, 8), driverSkinMat);
    neck.position.set(-0.04, 1.29, 0);
    const helmetMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.22, metalness: 0.18 });
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.128, 14, 12), helmetMat);
    helmet.position.set(-0.02, 1.4, 0);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 0.17), trimMat);
    visor.position.set(0.085, 1.39, 0);
    [-0.14, 0.14].forEach((sideZ) => {
      const upperLeg = new THREE.Mesh(new THREE.CapsuleGeometry(0.058, 0.24, 4, 8), driverPantsMat);
      upperLeg.position.set(0.02, 0.72, sideZ);
      upperLeg.rotation.z = 1.25;
      const lowerLeg = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.26, 4, 8), driverPantsMat);
      lowerLeg.position.set(0.18, 0.48, sideZ);
      lowerLeg.rotation.z = -0.22;
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.065, 0.085), trimMat);
      boot.position.set(0.22, 0.34, sideZ);
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.32, 4, 8), driverJacketMat);
      arm.position.set(0.12, 1.06, sideZ * 1.45);
      arm.rotation.z = 1.18;
      arm.rotation.y = sideZ > 0 ? 0.18 : -0.18;
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 6), trimMat);
      hand.position.set(0.34, 0.96, sideZ * 1.6);
      riderGroup.add(upperLeg, lowerLeg, boot, arm, hand);
    });
    riderGroup.add(pelvis, torso, neck, helmet, visor);

    group.add(
      frontWheel.mount,
      rearWheel.mount,
      floorboard,
      frontFender,
      apron,
      forkL,
      forkR,
      screen,
      handlebar,
      seat,
      rearBody,
      muffler,
      rearBox,
      boxStripe,
      head,
      tail,
      riderGroup,
    );
    return {
      group,
      wheels,
      wheelRadius: wheelR,
      paintMats: [paintMat],
      headlightMats: [headlightMat],
      brakeMats: [brakeMat],
      hazardMats: [hazardMat],
      targetLength: 1.75,
    };
  }

  if (variant === 'delivery_van') {
    const wheelR = 0.4;
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(5.52, 0.22, 2.02), trimMat);
    chassis.position.set(0, 0.42, 0);

    const fuelTank = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.95, 12), chromeMat);
    fuelTank.rotation.z = Math.PI / 2;
    fuelTank.position.set(0.35, 0.42, 0.95);
    const batteryBox = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.26, 0.28), trimMat);
    batteryBox.position.set(0.35, 0.42, -0.92);

    // Insulated cargo bay (rear/mid)
    const cargo = new THREE.Mesh(new THREE.BoxGeometry(3.84, 2.02, 2.24), cargoMat);
    cargo.position.set(-0.78, 1.56, 0);
    group.add(chassis, fuelTank, batteryBox, cargo);

    for (let rx = -2.45; rx <= 0.95; rx += 0.48) {
      const roofRib = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.045, 2.2), cargoMat);
      roofRib.position.set(rx, 2.59, 0);
      group.add(roofRib);
    }

    const rearDoor = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.72, 1.94), chromeMat);
    rearDoor.position.set(-2.71, 1.48, 0);
    const latchBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 1.4), trimMat);
    latchBar.position.set(-2.74, 0.72, 0);
    [-0.92, 0.92].forEach((bz) => {
      const dockPad = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.24, 0.16), trimMat);
      dockPad.position.set(-2.74, 0.56, bz);
      group.add(dockPad);
    });

    // Sculpted aerodynamic cab (zero ExtrudeGeometry!)
    const cabLower = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.68, 2.04), paintMat);
    cabLower.position.set(1.94, 0.82, 0);
    const cabHood = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.24, 1.98), paintMat);
    cabHood.position.set(2.44, 1.18, 0);
    cabHood.rotation.z = -0.22;

    // Hollow Cab Interior (seats, dash, steering wheel, visible driver) + Semi-Transparent Framed Windows
    const cabDash = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 1.76), interiorMat);
    cabDash.position.set(2.04, 1.24, 0);
    const cabBackBulkhead = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.72, 1.88), interiorMat);
    cabBackBulkhead.position.set(1.18, 1.54, 0);
    [-0.46, 0.46].forEach((sz) => {
      const seatBase = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.12, 0.48), seatMat);
      seatBase.position.set(1.56, 1.18, sz);
      const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.48, 0.46), seatMat);
      seatBack.position.set(1.36, 1.44, sz);
      seatBack.rotation.z = 0.12;
      const headRest = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.16, 0.2), seatMat);
      headRest.position.set(1.32, 1.72, sz);
      group.add(seatBase, seatBack, headRest);
    });
    const vanDriverZ = 0.46;
    const vanCol = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.26, 8), trimMat);
    vanCol.rotation.z = 0.72;
    vanCol.position.set(1.94, 1.36, vanDriverZ);
    const vanWheel = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.022, 8, 16), trimMat);
    vanWheel.rotation.y = Math.PI / 2;
    vanWheel.rotation.x = -0.35;
    vanWheel.position.set(1.86, 1.44, vanDriverZ);
    const vanDriverTorso = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.28, 6, 10), driverJacketMat);
    vanDriverTorso.position.set(1.5, 1.46, vanDriverZ);
    vanDriverTorso.rotation.z = -0.14;
    const vanDriverHead = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), driverSkinMat);
    vanDriverHead.position.set(1.52, 1.74, vanDriverZ);
    const vanDriverHair = new THREE.Mesh(new THREE.SphereGeometry(0.114, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.56), driverHairMat);
    vanDriverHair.position.set(1.51, 1.755, vanDriverZ);
    [-0.14, 0.14].forEach((az) => {
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.28, 4, 8), driverJacketMat);
      arm.position.set(1.68, 1.47, vanDriverZ + az);
      arm.rotation.z = 1.24;
      group.add(arm);
    });
    group.add(cabDash, cabBackBulkhead, vanCol, vanWheel, vanDriverTorso, vanDriverHead, vanDriverHair);

    const sideWinL = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.66, 0.03), glassMat);
    sideWinL.position.set(1.68, 1.54, -0.95);
    sideWinL.renderOrder = 2;
    const sideWinR = sideWinL.clone();
    sideWinR.position.z = 0.95;
    sideWinR.renderOrder = 2;
    const windshieldSlab = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.72, 1.84), glassMat);
    windshieldSlab.position.set(2.22, 1.54, 0);
    windshieldSlab.rotation.z = 0.36;
    windshieldSlab.renderOrder = 2;

    const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.12, 2.02), paintMat);
    cabRoof.position.set(1.62, 1.96, 0);

    // Painted A-pillars & B-pillars framing windshield flush
    [-0.96, 0.96].forEach((pz) => {
      const aPillar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.76, 0.1), paintMat);
      aPillar.position.set(2.22, 1.54, pz);
      aPillar.rotation.z = 0.36;
      const bPillar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.78, 0.1), paintMat);
      bPillar.position.set(1.2, 1.54, pz);
      group.add(aPillar, bPillar);
    });

    // Aerodynamic roof fairing wedge (clean BoxGeometry sloped cleanly, zero spike)
    const deflectorBase = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.34, 1.88), paintMat);
    deflectorBase.position.set(1.52, 2.16, 0);
    deflectorBase.rotation.z = -0.34;
    const deflectorRear = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.48, 1.88), paintMat);
    deflectorRear.position.set(1.32, 2.24, 0);

    // Wipers, door handles, cab steps, side mirrors
    [-0.42, 0.36].forEach((wz) => {
      const wiper = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.44), trimMat);
      wiper.position.set(2.34, 1.32, wz);
      wiper.rotation.x = 0.2;
      group.add(wiper);
    });
    [-1.05, 1.05].forEach((dz) => {
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.04), trimMat);
      handle.position.set(1.56, 1.12, dz);
      const step = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.05, 0.14), chromeMat);
      step.position.set(1.65, 0.45, dz * 0.96);
      const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.22), trimMat);
      stalk.position.set(2.12, 1.54, dz * 1.03);
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.26, 0.06), trimMat);
      mirror.position.set(2.12, 1.54, dz * 1.12);
      group.add(handle, step, stalk, mirror);
    });

    [-0.72, 0, 0.72].forEach((mz) => {
      const marker = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.1), hazardMat);
      marker.position.set(1.94, 2.04, mz);
      group.add(marker);
    });

    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 1.42), trimMat);
    grille.position.set(2.73, 0.84, 0);
    const chromeBar = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.05, 1.32), chromeMat);
    chromeBar.position.set(2.74, 0.88, 0);
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 2.14), trimMat);
    bumper.position.set(2.76, 0.46, 0);

    const headL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.32), headlightMat);
    headL.name = 'headlight_l';
    headL.position.set(2.73, 0.8, -0.78);
    const headR = headL.clone();
    headR.name = 'headlight_r';
    headR.position.z = 0.78;

    const hazFL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.12, 0.16), hazardMat);
    hazFL.position.set(2.73, 0.8, -0.96);
    const hazFR = hazFL.clone();
    hazFR.position.z = 0.96;
    const hazRL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.12, 0.18), hazardMat);
    hazRL.position.set(-2.73, 0.66, -0.98);
    const hazRR = hazRL.clone();
    hazRR.position.z = 0.98;

    const brakeL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.14, 0.3), brakeMat);
    brakeL.name = 'brakelight_l';
    brakeL.position.set(-2.73, 0.66, -0.72);
    const brakeR = brakeL.clone();
    brakeR.name = 'brakelight_r';
    brakeR.position.z = 0.72;

    group.add(
      rearDoor,
      latchBar,
      cabLower,
      cabHood,
      sideWinL,
      sideWinR,
      windshieldSlab,
      cabRoof,
      deflectorBase,
      deflectorRear,
      grille,
      chromeBar,
      bumper,
      headL,
      headR,
      hazFL,
      hazFR,
      hazRL,
      hazRR,
      brakeL,
      brakeR,
    );

    const wheelCoords: Array<[number, number]> = [
      [1.98, -1.04],
      [1.98, 1.04],
      [-1.28, -1.04],
      [-1.28, 1.04],
      [-2.14, -1.04],
      [-2.14, 1.04],
    ];
    wheelCoords.forEach(([wx, wz], idx) => {
      const outerSide: 1 | -1 = wz > 0 ? -1 : 1;
      const wheel = makeWheelAssembly(wheelR, 0.25, tireMat, chromeMat, spokeMat, trimMat, caliperMat, outerSide, idx);
      wheel.mount.rotation.y = -Math.PI / 2;
      wheel.mount.position.set(wx, wheelR, wz);
      wheels.push(wheel.spinPivot);
      group.add(wheel.mount);
    });

    return {
      group,
      wheels,
      wheelRadius: wheelR,
      paintMats: [paintMat],
      headlightMats: [headlightMat],
      brakeMats: [brakeMat],
      hazardMats: [hazardMat],
      targetLength: 5.65,
    };
  }

  // Sculpted Multi-Part Passenger Cars & Commercial Van (sedan, suv, hatchback, van) — ZERO ExtrudeGeometry!
  const isVan = variant === 'van';
  const isSuv = variant === 'suv';
  const isHatch = variant === 'hatchback';

  const length = isVan ? 4.55 : isSuv ? 4.42 : isHatch ? 3.78 : 4.32;
  const width = isVan ? 1.9 : isSuv ? 1.86 : 1.76;
  const wheelR = isSuv || isVan ? 0.35 : 0.31;
  const halfL = length * 0.5;
  const rideY = isSuv ? 0.32 : isVan ? 0.3 : 0.26;

  // Lower rocker chassis & dark underbody sill
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(length - 0.16, 0.14, width - 0.14), trimMat);
  chassis.position.set(0, rideY + 0.03, 0);

  // Hollow multi-part beltline lower body (engine bay + trunk + floor pan + painted door skins — ZERO solid block inside cabin)
  const lowerH = isVan ? 0.62 : isSuv ? 0.56 : 0.48;
  const hoodY = rideY + 0.1 + lowerH;
  const cabLen = isVan ? 3.04 : isSuv ? 2.62 : isHatch ? 2.18 : 1.98;
  const cabH = isVan ? 0.76 : isSuv ? 0.56 : 0.48;
  const cabX = isVan ? -0.34 : isSuv ? -0.32 : isHatch ? -0.36 : -0.14;
  const cabCenterY = hoodY + cabH * 0.5;
  const cabHalfW = (width - 0.2) * 0.5;
  const cabFrontX = cabX + cabLen * 0.5 - 0.05;
  const cabRearX = cabX - cabLen * 0.5 + 0.05;

  const frontBayLen = Math.max(0.28, halfL - 0.04 - cabFrontX);
  const frontBay = new THREE.Mesh(new THREE.BoxGeometry(frontBayLen, lowerH, width - 0.06), paintMat);
  frontBay.position.set(cabFrontX + frontBayLen * 0.5, rideY + 0.1 + lowerH * 0.5, 0);
  const rearBayLen = Math.max(0.24, cabRearX - (-halfL + 0.04));
  const rearBay = new THREE.Mesh(new THREE.BoxGeometry(rearBayLen, lowerH, width - 0.06), paintMat);
  rearBay.position.set(-halfL + 0.04 + rearBayLen * 0.5, rideY + 0.1 + lowerH * 0.5, 0);
  const floorPan = new THREE.Mesh(new THREE.BoxGeometry(cabLen + 0.04, 0.08, width - 0.06), trimMat);
  floorPan.position.set(cabX, rideY + 0.14, 0);
  [-1, 1].forEach((side) => {
    const doorSkin = new THREE.Mesh(new THREE.BoxGeometry(cabLen + 0.06, lowerH, 0.08), paintMat);
    doorSkin.position.set(cabX, rideY + 0.1 + lowerH * 0.5, side * (width * 0.5 - 0.07));
    group.add(doorSkin);
  });

  // Sculpted tapered front hood
  const hoodLen = isVan ? 0.66 : isHatch ? 0.88 : 1.12;
  const hood = new THREE.Mesh(new THREE.BoxGeometry(hoodLen, 0.11, width - 0.14), paintMat);
  hood.position.set(halfL - hoodLen * 0.5 - 0.06, hoodY - 0.02, 0);
  hood.rotation.z = isVan ? -0.18 : -0.07;

  // Rear deck / trunk (for sedan)
  if (!isVan && !isSuv && !isHatch) {
    const trunk = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.11, width - 0.14), paintMat);
    trunk.position.set(-halfL + 0.44, hoodY - 0.02, 0);
    trunk.rotation.z = 0.06;
    const spoiler = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.045, width * 0.78), trimMat);
    spoiler.position.set(-halfL + 0.16, hoodY + 0.06, 0);
    group.add(trunk, spoiler);
  }

  // Hollow Interior Cabin (carpet floor, dashboard + instrument cluster, center console, sculpted seats, seated driver)
  const cabFloorY = rideY + 0.18;
  const cabFloor = new THREE.Mesh(new THREE.BoxGeometry(cabLen - 0.08, 0.03, width - 0.22), interiorMat);
  cabFloor.position.set(cabX, cabFloorY + 0.015, 0);
  const cabDash = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, width - 0.28), interiorMat);
  cabDash.position.set(cabFrontX - 0.16, hoodY - 0.08, 0);
  const dashScreen = new THREE.Mesh(
    new THREE.BoxGeometry(0.02, 0.08, 0.18),
    new THREE.MeshBasicMaterial({ color: '#0284c7' }),
  );
  dashScreen.position.set(cabFrontX - 0.305, hoodY - 0.02, 0.08);
  const centerConsole = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.16, 0.2), interiorMat);
  centerConsole.position.set(cabX + 0.16, cabFloorY + 0.09, 0);
  group.add(cabFloor, cabDash, dashScreen, centerConsole);

  // Front & Rear sculpted seats
  const seatRowXs = isVan ? [cabX + 0.72, cabX - 0.15, cabX - 0.92] : [cabX + 0.34, cabX - 0.48];
  seatRowXs.forEach((sx, rowIdx) => {
    [-0.36, 0.36].forEach((sz) => {
      const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.11, 0.42), seatMat);
      cushion.position.set(sx, cabFloorY + 0.1, sz);
      const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.11, rowIdx === 0 ? 0.42 : 0.36, 0.4), seatMat);
      backrest.position.set(sx - 0.17, cabFloorY + 0.32, sz);
      backrest.rotation.z = 0.14;
      const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.13, 0.18), seatMat);
      headrest.position.set(sx - 0.2, cabFloorY + (rowIdx === 0 ? 0.56 : 0.51), sz);
      group.add(cushion, backrest, headrest);
    });
  });

  // Steering column, steering wheel & visible seated Driver NPC
  const driverSeatX = seatRowXs[0];
  const driverSideZ = 0.36;
  const steerCol = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.24, 8), trimMat);
  steerCol.rotation.z = 0.75;
  steerCol.position.set(driverSeatX + 0.38, cabFloorY + 0.3, driverSideZ);
  const steerWheel = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.019, 8, 16), trimMat);
  steerWheel.rotation.y = Math.PI / 2;
  steerWheel.rotation.x = -0.35;
  steerWheel.position.set(driverSeatX + 0.3, cabFloorY + 0.37, driverSideZ);

  const driverTorso = new THREE.Mesh(new THREE.CapsuleGeometry(0.115, 0.24, 6, 10), driverJacketMat);
  driverTorso.position.set(driverSeatX - 0.04, cabFloorY + 0.34, driverSideZ);
  driverTorso.rotation.z = -0.14;
  const driverHead = new THREE.Mesh(new THREE.SphereGeometry(0.098, 10, 8), driverSkinMat);
  driverHead.position.set(driverSeatX - 0.02, cabFloorY + 0.58, driverSideZ);
  const driverHair = new THREE.Mesh(
    new THREE.SphereGeometry(0.102, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.56),
    driverHairMat,
  );
  driverHair.position.set(driverSeatX - 0.03, cabFloorY + 0.59, driverSideZ);
  [-0.12, 0.12].forEach((az) => {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.24, 4, 8), driverJacketMat);
    arm.position.set(driverSeatX + 0.14, cabFloorY + 0.36, driverSideZ + az);
    arm.rotation.z = 1.25;
    group.add(arm);
  });
  group.add(steerCol, steerWheel, driverTorso, driverHead, driverHair);

  // Flush thin framed cabin glass (no clipping cubes or oversized planes)
  const sideGlassL = new THREE.Mesh(new THREE.BoxGeometry(cabLen - 0.16, cabH - 0.08, 0.016), glassMat);
  sideGlassL.position.set(cabX, cabCenterY, -cabHalfW + 0.015);
  sideGlassL.renderOrder = 2;
  const sideGlassR = sideGlassL.clone();
  sideGlassR.position.z = cabHalfW - 0.015;
  sideGlassR.renderOrder = 2;

  const windF = new THREE.Mesh(new THREE.BoxGeometry(0.018, cabH * 0.94, width - 0.3), glassMat);
  windF.position.set(cabX + cabLen * 0.5 - 0.015, cabCenterY - 0.02, 0);
  windF.rotation.z = isVan ? 0.38 : 0.46;
  windF.renderOrder = 2;

  const windR = new THREE.Mesh(new THREE.BoxGeometry(0.018, cabH * 0.94, width - 0.3), glassMat);
  windR.position.set(cabX - cabLen * 0.5 + 0.015, cabCenterY - 0.02, 0);
  windR.rotation.z = isVan ? -0.14 : isSuv ? -0.22 : isHatch ? -0.38 : -0.48;
  windR.renderOrder = 2;

  // Sculpted painted roof panel + roof rails/spoiler + A/B/C pillars framing the glass
  const roofLen = cabLen - 0.18;
  const roof = new THREE.Mesh(new THREE.BoxGeometry(roofLen, 0.085, width - 0.18), paintMat);
  roof.position.set(cabX - 0.02, hoodY + cabH + 0.015, 0);

  [-width * 0.425, width * 0.425].forEach((pz) => {
    const aPillar = new THREE.Mesh(new THREE.BoxGeometry(0.075, cabH * 1.0, 0.068), paintMat);
    aPillar.position.set(cabX + cabLen * 0.5 - 0.01, cabCenterY - 0.01, pz);
    aPillar.rotation.z = isVan ? 0.38 : 0.46;

    const bPillar = new THREE.Mesh(new THREE.BoxGeometry(0.095, cabH, 0.055), trimMat);
    bPillar.position.set(cabX + 0.08, cabCenterY, pz * 1.01);

    const cPillar = new THREE.Mesh(new THREE.BoxGeometry(0.11, cabH * 0.98, 0.072), paintMat);
    cPillar.position.set(cabX - cabLen * 0.5 + 0.01, cabCenterY - 0.01, pz);
    cPillar.rotation.z = isVan ? -0.14 : isSuv ? -0.22 : isHatch ? -0.38 : -0.48;

    group.add(aPillar, bPillar, cPillar);
  });

  if (isSuv || isVan) {
    [-width * 0.34, width * 0.34].forEach((rz) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(roofLen * 0.82, 0.045, 0.05), chromeMat);
      rail.position.set(cabX - 0.04, hoodY + cabH + 0.08, rz);
      group.add(rail);
    });
  } else if (isHatch) {
    const hatchSpoiler = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.045, width * 0.78), paintMat);
    hatchSpoiler.position.set(cabX - cabLen * 0.5 - 0.04, hoodY + cabH + 0.03, 0);
    group.add(hatchSpoiler);
  }

  // Side mirrors + door handles + chrome beltline trim
  [-width * 0.52, width * 0.52].forEach((mz) => {
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.12), trimMat);
    mirror.position.set(cabX + cabLen * 0.38, hoodY + 0.1, mz * 1.04);
    const doorHandle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.035, 0.03), chromeMat);
    doorHandle.position.set(0.16, hoodY - 0.14, mz * 0.94);
    const rearHandle = doorHandle.clone();
    rearHandle.position.x = -0.58;
    group.add(mirror, doorHandle, rearHandle);
  });

  // Bumpers, grille, chrome bar, exhaust, headlights & taillights
  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, width - 0.02), trimMat);
  frontBumper.position.set(halfL - 0.02, rideY + 0.12, 0);
  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, width - 0.02), trimMat);
  rearBumper.position.set(-halfL + 0.02, rideY + 0.12, 0);
  const grille = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.2, width * 0.52), trimMat);
  grille.position.set(halfL - 0.01, rideY + 0.32, 0);
  const grilleBar = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.04, width * 0.46), chromeMat);
  grilleBar.position.set(halfL, rideY + 0.34, 0);
  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.14, 8), chromeMat);
  exhaust.rotation.z = Math.PI / 2;
  exhaust.position.set(-halfL - 0.02, rideY - 0.02, width * 0.28);

  const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.13, 0.26), headlightMat);
  hlL.name = 'headlight_l';
  hlL.position.set(halfL - 0.02, rideY + 0.36, -width * 0.34);
  const hlR = hlL.clone();
  hlR.name = 'headlight_r';
  hlR.position.z = width * 0.34;

  const tlL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.13, 0.28), brakeMat);
  tlL.name = 'brakelight_l';
  tlL.position.set(-halfL + 0.02, rideY + 0.38, -width * 0.34);
  const tlR = tlL.clone();
  tlR.name = 'brakelight_r';
  tlR.position.z = width * 0.34;

  group.add(
    chassis,
    frontBay,
    rearBay,
    floorPan,
    hood,
    sideGlassL,
    sideGlassR,
    windF,
    windR,
    roof,
    frontBumper,
    rearBumper,
    grille,
    grilleBar,
    exhaust,
    hlL,
    hlR,
    tlL,
    tlR,
  );

  // 4 alloy wheels with arch flares — tire bottoms sit cleanly at y = 0
  const wheelbaseX = halfL * 0.62;
  [
    [wheelbaseX, -width * 0.48],
    [wheelbaseX, width * 0.48],
    [-wheelbaseX, -width * 0.48],
    [-wheelbaseX, width * 0.48],
  ].forEach(([wx, wz], idx) => {
    const archFlare = new THREE.Mesh(
      new THREE.TorusGeometry(wheelR + 0.055, 0.032, 6, 14, Math.PI),
      trimMat,
    );
    archFlare.position.set(wx, wheelR + 0.015, wz > 0 ? width * 0.455 : -width * 0.455);
    group.add(archFlare);

    const outerSide: 1 | -1 = wz > 0 ? -1 : 1;
    const wheel = makeWheelAssembly(wheelR, 0.22, tireMat, chromeMat, spokeMat, trimMat, caliperMat, outerSide, idx);
    wheel.mount.rotation.y = -Math.PI / 2;
    wheel.mount.position.set(wx, wheelR, wz);
    wheels.push(wheel.spinPivot);
    group.add(wheel.mount);
  });

  return {
    group,
    wheels,
    wheelRadius: wheelR,
    paintMats: [paintMat],
    headlightMats: [headlightMat],
    brakeMats: [brakeMat],
    hazardMats: [hazardMat],
    targetLength: length,
  };
}
