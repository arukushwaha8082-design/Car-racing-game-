import * as THREE from 'three';
import type { CarId, PaintSwatch } from './types';

export interface PlayerCarRig {
  root: THREE.Group;
  bodyTilt: THREE.Group;
  paintMaterials: THREE.MeshPhysicalMaterial[];
  accentMaterials: THREE.MeshStandardMaterial[];
  brakeLightMat: THREE.MeshStandardMaterial;
  headLightMat: THREE.MeshStandardMaterial;
  headlightBeamLeft: THREE.SpotLight | THREE.Object3D | null;
  headlightBeamRight: THREE.SpotLight | THREE.Object3D | null;
  headlightCones: THREE.Mesh[];
  flameMeshes: THREE.Mesh[];
  wheels: Array<{ pivot: THREE.Group; spin: THREE.Group; radius: number; front: boolean }>;
  shadowPlane: THREE.Mesh;
}

function makeWheel(
  radius: number,
  width: number,
  rimMat: THREE.Material,
  tireMat: THREE.Material,
  caliperMat: THREE.Material,
  front: boolean
): { pivot: THREE.Group; spin: THREE.Group; radius: number; front: boolean } {
  const pivot = new THREE.Group();
  const spin = new THREE.Group();
  pivot.add(spin);

  const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 20), tireMat);
  tire.rotation.z = Math.PI / 2;
  tire.castShadow = true;
  spin.add(tire);

  const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.64, radius * 0.64, width + 0.02, 16), rimMat);
  rim.rotation.z = Math.PI / 2;
  spin.add(rim);

  // 5 spoke star
  for (let i = 0; i < 5; i++) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(width + 0.04, radius * 0.56, 0.045), rimMat);
    spoke.rotation.x = (i * Math.PI * 2) / 5;
    spin.add(spoke);
  }

  // Brake caliper tucked inside hub
  const caliper = new THREE.Mesh(new THREE.BoxGeometry(width * 0.35, radius * 0.34, radius * 0.24), caliperMat);
  caliper.position.set(0, 0.02, -radius * 0.26);
  pivot.add(caliper);

  return { pivot, spin, radius, front };
}

function makeExtrudedChassis(pts: Array<[number, number]>, width: number, bevel = 0.08): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    shape.lineTo(pts[i][0], pts[i][1]);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 8,
  });
  // Rotate so shape X maps to car Z (forward = -Z), shape Y maps to height Y, depth maps to width X
  geo.center();
  geo.rotateY(Math.PI / 2);
  return geo;
}

export function buildPlayerCar(
  carId: CarId,
  paint: PaintSwatch,
  contactShadowTex: THREE.Texture,
  isSoftwareGl: boolean
): PlayerCarRig {
  const root = new THREE.Group();
  const bodyTilt = new THREE.Group();
  root.add(bodyTilt);

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(paint.hex),
    metalness: paint.metalness,
    roughness: paint.roughness,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(paint.accentHex),
    metalness: 0.45,
    roughness: 0.42,
  });
  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: 0x16171b,
    metalness: 0.25,
    roughness: 0.72,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x1a1a1d,
    metalness: 0.05,
    roughness: 0.9,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xd4d4d8,
    metalness: 0.92,
    roughness: 0.22,
  });
  const caliperMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    metalness: 0.6,
    roughness: 0.35,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x101826,
    metalness: 0.1,
    roughness: 0.06,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.78,
  });
  const headLightMat = new THREE.MeshStandardMaterial({
    color: 0xfff8e1,
    emissive: 0xffe4a0,
    emissiveIntensity: 1.2,
    roughness: 0.15,
  });
  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0xff1e1e,
    emissiveIntensity: 0.9,
    roughness: 0.2,
  });
  const interiorMat = new THREE.MeshStandardMaterial({
    color: carId === 'bombay' ? 0x8b5a2b : 0x26262a,
    roughness: 0.85,
    metalness: 0.05,
  });

  // Ground contact shadow plane
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(3.1, 5.8),
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.04;
  root.add(shadowPlane);

  const wheels: PlayerCarRig['wheels'] = [];
  const exhaustCoords: Array<[number, number, number]> = [];
  let headlightY = 0.62;
  let headlightZ = -2.18;
  let headlightX = 0.68;

  if (carId === 'garuda') {
    // Low mid-engine wedge supercar (forward = -Z)
    const hullGeo = makeExtrudedChassis(
      [
        [-2.25, 0.22],
        [-2.18, 0.5],
        [-1.35, 0.72],
        [-0.45, 0.78],
        [1.15, 0.8],
        [2.2, 0.72],
        [2.25, 0.34],
        [1.95, 0.2],
        [-2.05, 0.2],
      ],
      1.86,
      0.07
    );
    const hull = new THREE.Mesh(hullGeo, paintMat);
    hull.position.set(0, 0.56, 0);
    hull.castShadow = true;
    hull.receiveShadow = true;
    bodyTilt.add(hull);

    // Sculpted canopy cabin
    const canopyGeo = makeExtrudedChassis(
      [
        [-1.12, 0.0],
        [-0.38, 0.48],
        [0.65, 0.46],
        [1.38, 0.05],
      ],
      1.36,
      0.08
    );
    const canopy = new THREE.Mesh(canopyGeo, glassMat);
    canopy.position.set(0, 1.04, 0.05);
    canopy.castShadow = true;
    bodyTilt.add(canopy);

    // Carbon splitter & side skirts
    const splitter = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.08, 0.48), darkTrimMat);
    splitter.position.set(0, 0.28, -2.12);
    bodyTilt.add(splitter);

    const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.24, 0.36), darkTrimMat);
    diffuser.position.set(0, 0.36, 2.15);
    bodyTilt.add(diffuser);

    // Active rear GT wing
    const wingBlade = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.06, 0.38), accentMat);
    wingBlade.position.set(0, 1.18, 2.02);
    wingBlade.rotation.x = 0.14;
    wingBlade.castShadow = true;
    bodyTilt.add(wingBlade);
    [-0.58, 0.58].forEach((sx) => {
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.38, 0.22), darkTrimMat);
      pylon.position.set(sx, 0.99, 1.98);
      bodyTilt.add(pylon);
    });

    // Side air intakes
    [-0.96, 0.96].forEach((sx) => {
      const intake = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.32, 0.85), darkTrimMat);
      intake.position.set(sx, 0.58, 0.5);
      bodyTilt.add(intake);
    });

    // Wheel placement
    [
      { x: -0.96, y: 0.36, z: -1.36, front: true },
      { x: 0.96, y: 0.36, z: -1.36, front: true },
      { x: -0.99, y: 0.38, z: 1.38, front: false },
      { x: 0.99, y: 0.38, z: 1.38, front: false },
    ].forEach((w) => {
      const wheel = makeWheel(w.y, w.front ? 0.3 : 0.36, rimMat, tireMat, caliperMat, w.front);
      wheel.pivot.position.set(w.x, w.y, w.z);
      bodyTilt.add(wheel.pivot);
      wheels.push(wheel);
    });

    // Taillight bar
    const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.09, 0.08), brakeLightMat);
    tailBar.position.set(0, 0.72, 2.26);
    bodyTilt.add(tailBar);

    // Headlight blades
    [-0.68, 0.68].forEach((hx) => {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.08, 0.14), headLightMat);
      hl.position.set(hx, 0.64, -2.18);
      bodyTilt.add(hl);
    });
    headlightX = 0.68;
    headlightY = 0.64;
    headlightZ = -2.22;
    exhaustCoords.push([-0.32, 0.38, 2.34], [0.32, 0.38, 2.34]);
  } else if (carId === 'himalaya') {
    // Rugged boxy expedition SUV inspired by iconic Indian mountain 4x4s
    const lowerGeo = makeExtrudedChassis(
      [
        [-2.08, 0.38],
        [-2.05, 0.96],
        [-0.75, 1.0],
        [-0.45, 1.66],
        [1.92, 1.66],
        [2.05, 0.96],
        [2.05, 0.38],
      ],
      1.86,
      0.06
    );
    const body = new THREE.Mesh(lowerGeo, paintMat);
    body.position.set(0, 1.08, 0);
    body.castShadow = true;
    body.receiveShadow = true;
    bodyTilt.add(body);

    // Contrasting black hardtop roof + wheel arch flares
    const roofCap = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.12, 2.45), accentMat);
    roofCap.position.set(0, 1.82, 0.7);
    bodyTilt.add(roofCap);

    // Windows strip around cabin
    const winFront = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.56, 0.08), glassMat);
    winFront.position.set(0, 1.44, -0.58);
    winFront.rotation.x = 0.36;
    bodyTilt.add(winFront);
    [-0.95, 0.95].forEach((sx) => {
      const sideWin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.5, 2.15), glassMat);
      sideWin.position.set(sx, 1.44, 0.72);
      bodyTilt.add(sideWin);
    });

    // Exposed front bullbar & vertical grille slats
    const bullbar = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.24, 0.26), darkTrimMat);
    bullbar.position.set(0, 0.62, -2.18);
    bodyTilt.add(bullbar);
    for (let i = -3; i <= 3; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.38, 0.1), darkTrimMat);
      slat.position.set(i * 0.14, 0.94, -2.09);
      bodyTilt.add(slat);
    }

    // Roof expedition rack & LED light bar
    const rack = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.08, 1.95), darkTrimMat);
    rack.position.set(0, 1.96, 0.76);
    bodyTilt.add(rack);
    const ledBar = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.09, 0.1), headLightMat);
    ledBar.position.set(0, 1.98, -0.2);
    bodyTilt.add(ledBar);

    // Rear-mounted spare tire
    const spareTire = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.26, 18), tireMat);
    spareTire.rotation.x = Math.PI / 2;
    spareTire.position.set(0, 1.15, 2.2);
    spareTire.castShadow = true;
    bodyTilt.add(spareTire);

    // Chunky high-clearance wheels
    [
      { x: -1.02, y: 0.48, z: -1.38, front: true },
      { x: 1.02, y: 0.48, z: -1.38, front: true },
      { x: -1.02, y: 0.48, z: 1.32, front: false },
      { x: 1.02, y: 0.48, z: 1.32, front: false },
    ].forEach((w) => {
      const wheel = makeWheel(w.y, 0.36, darkTrimMat, tireMat, caliperMat, w.front);
      wheel.pivot.position.set(w.x, w.y, w.z);
      bodyTilt.add(wheel.pivot);
      wheels.push(wheel);
    });

    // Round classic headlights
    [-0.68, 0.68].forEach((hx) => {
      const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.08, 14), headLightMat);
      hl.rotation.x = Math.PI / 2;
      hl.position.set(hx, 0.94, -2.1);
      bodyTilt.add(hl);
    });
    [-0.78, 0.78].forEach((tx) => {
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.28, 0.08), brakeLightMat);
      tl.position.set(tx, 0.94, 2.08);
      bodyTilt.add(tl);
    });
    headlightX = 0.68;
    headlightY = 0.94;
    headlightZ = -2.14;
    exhaustCoords.push([-0.6, 0.44, 2.16]);
  } else if (carId === 'bombay') {
    // Open-top sculpted coastal grand tourer roadster
    const bodyGeo = makeExtrudedChassis(
      [
        [-2.2, 0.26],
        [-2.12, 0.68],
        [-1.1, 0.86],
        [-0.3, 0.86],
        [0.85, 0.84],
        [2.05, 0.82],
        [2.16, 0.38],
        [1.92, 0.24],
        [-1.98, 0.24],
      ],
      1.84,
      0.08
    );
    const body = new THREE.Mesh(bodyGeo, paintMat);
    body.position.set(0, 0.58, 0);
    body.castShadow = true;
    body.receiveShadow = true;
    bodyTilt.add(body);

    // Open tan leather interior cabin
    const cockpit = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.26, 1.15), interiorMat);
    cockpit.position.set(0, 0.86, 0.28);
    bodyTilt.add(cockpit);
    [-0.36, 0.36].forEach((sx) => {
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.44, 0.16), interiorMat);
      seat.position.set(sx, 1.05, 0.62);
      seat.rotation.x = -0.2;
      bodyTilt.add(seat);
      // Chrome twin roll hoops behind seats
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.032, 8, 16, Math.PI), rimMat);
      hoop.position.set(sx, 1.08, 0.82);
      bodyTilt.add(hoop);
    });

    // Raked wrap-around windshield
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.42, 0.07), glassMat);
    windshield.position.set(0, 1.08, -0.34);
    windshield.rotation.x = 0.72;
    bodyTilt.add(windshield);

    // Chrome side vents & front grille
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.24, 0.12), rimMat);
    grille.position.set(0, 0.48, -2.18);
    bodyTilt.add(grille);

    [
      { x: -0.94, y: 0.37, z: -1.38, front: true },
      { x: 0.94, y: 0.37, z: -1.38, front: true },
      { x: -0.95, y: 0.37, z: 1.32, front: false },
      { x: 0.95, y: 0.37, z: 1.32, front: false },
    ].forEach((w) => {
      const wheel = makeWheel(w.y, 0.3, rimMat, tireMat, caliperMat, w.front);
      wheel.pivot.position.set(w.x, w.y, w.z);
      bodyTilt.add(wheel.pivot);
      wheels.push(wheel);
    });

    [-0.66, 0.66].forEach((hx) => {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.14), headLightMat);
      hl.position.set(hx, 0.68, -2.16);
      bodyTilt.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.08), brakeLightMat);
      tl.position.set(hx, 0.72, 2.15);
      bodyTilt.add(tl);
    });
    headlightX = 0.66;
    headlightY = 0.68;
    headlightZ = -2.2;
    exhaustCoords.push([-0.5, 0.36, 2.22], [0.5, 0.36, 2.22]);
  } else {
    // Deccan Muscle: bold fastback coupe with racing stripes & hood scoop
    const bodyGeo = makeExtrudedChassis(
      [
        [-2.25, 0.28],
        [-2.2, 0.76],
        [-0.7, 0.88],
        [0.95, 0.92],
        [2.2, 0.84],
        [2.25, 0.36],
        [1.98, 0.26],
        [-2.02, 0.26],
      ],
      1.92,
      0.06
    );
    const body = new THREE.Mesh(bodyGeo, paintMat);
    body.position.set(0, 0.62, 0);
    body.castShadow = true;
    body.receiveShadow = true;
    bodyTilt.add(body);

    // Fastback greenhouse
    const roofGeo = makeExtrudedChassis(
      [
        [-0.86, 0.0],
        [-0.36, 0.52],
        [0.58, 0.5],
        [1.82, 0.04],
      ],
      1.48,
      0.05
    );
    const roof = new THREE.Mesh(roofGeo, paintMat);
    roof.position.set(0, 1.15, 0.25);
    roof.castShadow = true;
    bodyTilt.add(roof);

    const glassBand = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.38, 1.65), glassMat);
    glassBand.position.set(0, 1.12, 0.14);
    bodyTilt.add(glassBand);

    // Twin racing stripes along hood & roof
    [-0.18, 0.18].forEach((sx) => {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.02, 4.35), accentMat);
      stripe.position.set(sx, 0.96, 0);
      bodyTilt.add(stripe);
    });

    // Raised supercharger hood scoop
    const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.16, 0.95), accentMat);
    scoop.position.set(0, 1.0, -1.08);
    bodyTilt.add(scoop);

    // Rear ducktail lip
    const duck = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.16, 0.22), accentMat);
    duck.position.set(0, 1.04, 2.15);
    duck.rotation.x = 0.25;
    bodyTilt.add(duck);

    [
      { x: -0.98, y: 0.38, z: -1.36, front: true },
      { x: 0.98, y: 0.38, z: -1.36, front: true },
      { x: -1.01, y: 0.4, z: 1.35, front: false },
      { x: 1.01, y: 0.4, z: 1.35, front: false },
    ].forEach((w) => {
      const wheel = makeWheel(w.y, w.front ? 0.32 : 0.38, rimMat, tireMat, caliperMat, w.front);
      wheel.pivot.position.set(w.x, w.y, w.z);
      bodyTilt.add(wheel.pivot);
      wheels.push(wheel);
    });

    [-0.72, 0.72].forEach((hx) => {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.12), headLightMat);
      hl.position.set(hx, 0.7, -2.22);
      bodyTilt.add(hl);
    });
    const tail = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.16, 0.08), brakeLightMat);
    tail.position.set(0, 0.74, 2.26);
    bodyTilt.add(tail);
    headlightX = 0.72;
    headlightY = 0.7;
    headlightZ = -2.26;
    exhaustCoords.push([-0.55, 0.38, 2.34], [-0.38, 0.38, 2.34], [0.38, 0.38, 2.34], [0.55, 0.38, 2.34]);
  }

  // Headlight volumetric ground cones (visible when headlightsOn)
  const coneGeo = new THREE.ConeGeometry(2.6, 11.5, 16, 1, true);
  coneGeo.rotateX(Math.PI / 2);
  coneGeo.translate(0, 0, -5.75);
  const coneMat = new THREE.MeshBasicMaterial({
    color: 0xfff3c4,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const headlightCones: THREE.Mesh[] = [];
  [-headlightX, headlightX].forEach((hx) => {
    const cone = new THREE.Mesh(coneGeo, coneMat);
    cone.position.set(hx, headlightY - 0.1, headlightZ);
    cone.rotation.x = -0.07;
    bodyTilt.add(cone);
    headlightCones.push(cone);
  });

  // Real dynamic headlights only on hardware GPUs (avoid extra shader cost on software WebGL)
  let headlightBeamLeft: THREE.SpotLight | null = null;
  let headlightBeamRight: THREE.SpotLight | null = null;
  if (!isSoftwareGl) {
    headlightBeamLeft = new THREE.SpotLight(0xffe9b5, 18, 42, Math.PI / 6, 0.5, 1.4);
    headlightBeamLeft.position.set(-headlightX, headlightY, headlightZ);
    headlightBeamLeft.target.position.set(-headlightX, 0, headlightZ - 14);
    bodyTilt.add(headlightBeamLeft, headlightBeamLeft.target);

    headlightBeamRight = new THREE.SpotLight(0xffe9b5, 18, 42, Math.PI / 6, 0.5, 1.4);
    headlightBeamRight.position.set(headlightX, headlightY, headlightZ);
    headlightBeamRight.target.position.set(headlightX, 0, headlightZ - 14);
    bodyTilt.add(headlightBeamRight, headlightBeamRight.target);
  }

  // Nitro exhaust flame cones
  const flameGeo = new THREE.ConeGeometry(0.11, 0.9, 10);
  flameGeo.rotateX(Math.PI / 2);
  flameGeo.translate(0, 0, 0.45);
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const flameMeshes: THREE.Mesh[] = [];
  exhaustCoords.forEach(([ex, ey, ez]) => {
    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.set(ex, ey, ez);
    flame.visible = false;
    bodyTilt.add(flame);
    flameMeshes.push(flame);
  });

  return {
    root,
    bodyTilt,
    paintMaterials: [paintMat],
    accentMaterials: [accentMat],
    brakeLightMat,
    headLightMat,
    headlightBeamLeft,
    headlightBeamRight,
    headlightCones,
    flameMeshes,
    wheels,
    shadowPlane,
  };
}

export type TrafficKind = 'kaali-peeli' | 'auto' | 'sedan';

export function buildTrafficVehicle(kind: TrafficKind, colorHex: number): THREE.Group {
  const g = new THREE.Group();
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1a1b1f, roughness: 0.85, metalness: 0.1 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.15, metalness: 0.35 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xfff3c4, emissive: 0xffe4a0, emissiveIntensity: 0.8 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 0.7 });

  if (kind === 'kaali-peeli') {
    // Classic Mumbai yellow-roof, black-body taxi
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.62, 3.85), darkMat);
    body.position.y = 0.62;
    body.castShadow = true;
    g.add(body);
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(1.52, 0.54, 1.95),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35, metalness: 0.2 })
    );
    roof.position.set(0, 1.18, 0.1);
    roof.castShadow = true;
    g.add(roof);
    const win = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.36, 1.72), glassMat);
    win.position.set(0, 1.14, 0.1);
    g.add(win);
    [
      [-0.86, 0.32, -1.2],
      [0.86, 0.32, -1.2],
      [-0.86, 0.32, 1.2],
      [0.86, 0.32, 1.2],
    ].forEach(([x, y, z]) => {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.24, 12), darkMat);
      w.rotation.z = Math.PI / 2;
      w.position.set(x, y, z);
      g.add(w);
    });
    [-0.58, 0.58].forEach((x) => {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.08), headMat);
      hl.position.set(x, 0.66, -1.94);
      g.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.08), tailMat);
      tl.position.set(x, 0.66, 1.94);
      g.add(tl);
    });
  } else if (kind === 'auto') {
    // Iconic Indian green & yellow 3-wheel auto-rickshaw
    const greenMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.45, metalness: 0.15 });
    const yellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.42, metalness: 0.15 });
    const lower = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.65, 2.35), greenMat);
    lower.position.y = 0.54;
    lower.castShadow = true;
    g.add(lower);
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.62, 1.75), yellowMat);
    canopy.position.set(0, 1.15, 0.15);
    canopy.castShadow = true;
    g.add(canopy);
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.42, 0.08), glassMat);
    windshield.position.set(0, 1.1, -0.78);
    windshield.rotation.x = 0.25;
    g.add(windshield);
    // 3 wheels
    [
      [0, 0.24, -0.95],
      [-0.64, 0.24, 0.72],
      [0.64, 0.24, 0.72],
    ].forEach(([x, y, z]) => {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.18, 12), darkMat);
      w.rotation.z = Math.PI / 2;
      w.position.set(x, y, z);
      g.add(w);
    });
    const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 10), headMat);
    hl.rotation.x = Math.PI / 2;
    hl.position.set(0, 0.62, -1.19);
    g.add(hl);
    [-0.42, 0.42].forEach((x) => {
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.06), tailMat);
      tl.position.set(x, 0.62, 1.19);
      g.add(tl);
    });
  } else {
    const paint = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.35, metalness: 0.45 });
    const lower = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.64, 4.15), paint);
    lower.position.y = 0.64;
    lower.castShadow = true;
    g.add(lower);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.52, 2.05), paint);
    cabin.position.set(0, 1.18, 0.12);
    cabin.castShadow = true;
    g.add(cabin);
    const win = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.34, 1.8), glassMat);
    win.position.set(0, 1.16, 0.12);
    g.add(win);
    [
      [-0.92, 0.34, -1.32],
      [0.92, 0.34, -1.32],
      [-0.92, 0.34, 1.32],
      [0.92, 0.34, 1.32],
    ].forEach(([x, y, z]) => {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.25, 12), darkMat);
      w.rotation.z = Math.PI / 2;
      w.position.set(x, y, z);
      g.add(w);
    });
    [-0.64, 0.64].forEach((x) => {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.14, 0.08), headMat);
      hl.position.set(x, 0.68, -2.09);
      g.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.08), tailMat);
      tl.position.set(x, 0.68, 2.09);
      g.add(tl);
    });
  }

  return g;
}
