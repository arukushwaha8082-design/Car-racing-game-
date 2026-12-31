import * as THREE from 'three';
import type { LandmarkDef, LocationId } from './types';
import type { TextureBundle } from './textures';

export interface RoadSample {
  x: number;
  y: number;
  z: number;
  tx: number;
  tz: number;
  dist: number;
  t: number;
  onRoad: boolean;
}

export interface WorldCollider {
  x: number;
  z: number;
  radius: number;
}

export interface CoinItem {
  id: number;
  x: number;
  y: number;
  z: number;
  collected: boolean;
  mesh: THREE.Mesh;
}

export interface BoostPadItem {
  x: number;
  z: number;
  radius: number;
  mesh: THREE.Mesh;
}

export interface BobbingBoat {
  group: THREE.Group;
  baseY: number;
  phase: number;
  driftRadius: number;
  baseX: number;
  baseZ: number;
}

export interface BuiltWorld {
  id: LocationId;
  group: THREE.Group;
  curve: THREE.CatmullRomCurve3;
  roadLength: number;
  roadHalfWidth: number;
  roadOutline: Array<{ x: number; z: number }>;
  spawnPoint: { x: number; y: number; z: number; heading: number };
  landmarks: LandmarkDef[];
  colliders: WorldCollider[];
  coins: CoinItem[];
  boostPads: BoostPadItem[];
  waterMesh: THREE.Mesh | null;
  lampGlowMaterials: THREE.MeshStandardMaterial[];
  skylineWindowMaterials: THREE.MeshStandardMaterial[];
  boats: BobbingBoat[];
  sampleRoad: (x: number, z: number) => RoadSample;
  groundHeightAt: (x: number, z: number) => number;
  worldRadiusLimit: number;
  dispose: () => void;
}

function createRoadRibbon(
  curve: THREE.CatmullRomCurve3,
  segments: number,
  halfWidth: number,
  roadTexture: THREE.CanvasTexture
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const totalLen = curve.getLength();
  const up = new THREE.Vector3(0, 1, 0);
  const pt = new THREE.Vector3();
  const tan = new THREE.Vector3();
  const right = new THREE.Vector3();

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    curve.getPointAt(t % 1, pt);
    curve.getTangentAt(t % 1, tan);
    tan.y = 0;
    tan.normalize();
    right.crossVectors(tan, up).normalize();

    const lx = pt.x - right.x * halfWidth;
    const lz = pt.z - right.z * halfWidth;
    const rx = pt.x + right.x * halfWidth;
    const rz = pt.z + right.z * halfWidth;
    const y = pt.y + 0.06;

    positions.push(lx, y, lz, rx, y, rz);
    const v = (t * totalLen) / 22;
    uvs.push(0, v, 1, v);

    if (i < segments) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  roadTexture.needsUpdate = true;
  return geo;
}

function createRoadApron(
  curve: THREE.CatmullRomCurve3,
  segments: number,
  halfWidth: number,
  dropY: number
): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  const pt = new THREE.Vector3();
  const tan = new THREE.Vector3();
  const right = new THREE.Vector3();

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    curve.getPointAt(t % 1, pt);
    curve.getTangentAt(t % 1, tan);
    tan.y = 0;
    tan.normalize();
    right.crossVectors(tan, up).normalize();

    const topL = pt.clone().addScaledVector(right, -halfWidth);
    const botL = topL.clone();
    botL.y = dropY;
    const topR = pt.clone().addScaledVector(right, halfWidth);
    const botR = topR.clone();
    botR.y = dropY;

    positions.push(
      topL.x, topL.y + 0.02, topL.z,
      botL.x, botL.y, botL.z,
      topR.x, topR.y + 0.02, topR.z,
      botR.x, botR.y, botR.z
    );

    if (i < segments) {
      const base = i * 4;
      const next = (i + 1) * 4;
      // Left wall
      indices.push(base, base + 1, next, base + 1, next + 1, next);
      // Right wall
      indices.push(base + 2, next + 2, base + 3, base + 3, next + 2, next + 3);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildArchway(
  width: number,
  height: number,
  color: number,
  trimColor: number,
  hasDomes: boolean
): THREE.Group {
  const g = new THREE.Group();
  const mainMat = new THREE.MeshStandardMaterial({ color, roughness: 0.72, metalness: 0.08 });
  const trimMat = new THREE.MeshStandardMaterial({ color: trimColor, roughness: 0.55, metalness: 0.15 });

  [-width / 2, width / 2].forEach((px) => {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(3.8, height, 4.4), mainMat);
    pillar.position.set(px, height / 2, 0);
    pillar.castShadow = true;
    pillar.receiveShadow = true;
    g.add(pillar);

    const base = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.4, 5.2), trimMat);
    base.position.set(px, 0.7, 0);
    g.add(base);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(4.8, 1.2, 5.4), trimMat);
    cap.position.set(px, height - 0.6, 0);
    g.add(cap);

    if (hasDomes) {
      const chhatriCols = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.7, 2.2, 8), trimMat);
      chhatriCols.position.set(px, height + 1.1, 0);
      g.add(chhatriCols);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(1.75, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.6), mainMat);
      dome.position.set(px, height + 2.2, 0);
      dome.castShadow = true;
      g.add(dome);
      const finial = new THREE.Mesh(new THREE.ConeGeometry(0.24, 1.1, 8), new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.85, roughness: 0.2 }));
      finial.position.set(px, height + 4.1, 0);
      g.add(finial);
    }
  });

  const span = new THREE.Mesh(new THREE.BoxGeometry(width + 4.2, 4.2, 4.2), mainMat);
  span.position.set(0, height - 2.1, 0);
  span.castShadow = true;
  g.add(span);

  const frieze = new THREE.Mesh(new THREE.BoxGeometry(width + 5.2, 0.8, 4.8), trimMat);
  frieze.position.set(0, height + 0.2, 0);
  g.add(frieze);

  if (hasDomes) {
    const centerDome = new THREE.Mesh(new THREE.SphereGeometry(3.1, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.58), trimMat);
    centerDome.position.set(0, height + 0.6, 0);
    centerDome.castShadow = true;
    g.add(centerDome);
    const finial = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.8, 8), new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.85, roughness: 0.2 }));
    finial.position.set(0, height + 4.1, 0);
    g.add(finial);
  }

  return g;
}

function buildShikaraBoat(canopyColor: number): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c341e, roughness: 0.78 });
  const canopyMat = new THREE.MeshStandardMaterial({ color: canopyColor, roughness: 0.62 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.7, roughness: 0.3 });

  // Pointed hull
  const hull = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.42, 6.2), woodMat);
  hull.position.y = 0.22;
  g.add(hull);
  [-3.6, 3.6].forEach((z) => {
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.8, 4), woodMat);
    tip.rotation.x = z < 0 ? -Math.PI / 2 : Math.PI / 2;
    tip.rotation.y = Math.PI / 4;
    tip.scale.set(1.2, 1, 0.45);
    tip.position.set(0, 0.35, z);
    g.add(tip);
  });
  // Canopy & poles
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.14, 2.8), canopyMat);
  roof.position.set(0, 1.48, 0.2);
  g.add(roof);
  [
    [-0.62, 0.92, -1.0],
    [0.62, 0.92, -1.0],
    [-0.62, 0.92, 1.4],
    [0.62, 0.92, 1.4],
  ].forEach(([x, y, z]) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.15, 6), brassMat);
    pole.position.set(x, y, z);
    g.add(pole);
  });
  return g;
}

function buildKashmiriHouseboat(): THREE.Group {
  const g = new THREE.Group();
  const cedar = new THREE.MeshStandardMaterial({ color: 0x6b3e26, roughness: 0.76 });
  const trim = new THREE.MeshStandardMaterial({ color: 0xe7d6bd, roughness: 0.68 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x3e2723, roughness: 0.8 });
  const glow = new THREE.MeshStandardMaterial({ color: 0xfde68a, emissive: 0xf59e0b, emissiveIntensity: 0.9 });

  const hull = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.2, 18.5), cedar);
  hull.position.y = 0.5;
  hull.castShadow = true;
  g.add(hull);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(4.8, 3.1, 13.8), trim);
  cabin.position.set(0, 2.6, 0.5);
  cabin.castShadow = true;
  g.add(cabin);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.45, 15.2), roofMat);
  roof.position.set(0, 4.3, 0.5);
  g.add(roof);

  // Glowing carved windows
  [-2.42, 2.42].forEach((wx) => {
    for (let z = -4.5; z <= 5.5; z += 3.2) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.2, 1.6), glow);
      win.position.set(wx, 2.75, z);
      g.add(win);
    }
  });

  // Veranda deck posts
  [-2.1, 2.1].forEach((px) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 3.0, 8), cedar);
    post.position.set(px, 2.6, -7.2);
    g.add(post);
  });
  return g;
}

function buildStreetLamp(
  x: number,
  y: number,
  z: number,
  rotY: number,
  poleMat: THREE.Material,
  glowMat: THREE.Material,
  curved = false
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  const h = curved ? 8.2 : 7.0;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, h, 8), poleMat);
  pole.position.y = h / 2;
  g.add(pole);

  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 2.0), poleMat);
  arm.position.set(0, h - 0.15, 0.9);
  g.add(arm);

  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), glowMat);
  bulb.position.set(0, h - 0.36, 1.85);
  g.add(bulb);
  return g;
}

export function buildWorld(id: LocationId, textures: TextureBundle): BuiltWorld {
  const group = new THREE.Group();
  const colliders: WorldCollider[] = [];
  const lampGlowMaterials: THREE.MeshStandardMaterial[] = [];
  const skylineWindowMaterials: THREE.MeshStandardMaterial[] = [];
  const boats: BobbingBoat[] = [];
  const roadHalfWidth = 10.6;

  // Create road curve & elevation profile tailored to each Indian destination
  let controlPoints: THREE.Vector3[];
  let landmarks: LandmarkDef[];
  let waterLevel = -0.6;

  if (id === 'kashmir') {
    waterLevel = -0.5;
    controlPoints = [
      new THREE.Vector3(0, 0.8, 178),
      new THREE.Vector3(115, 0.8, 152),
      new THREE.Vector3(192, 1.2, 55),
      new THREE.Vector3(186, 4.8, -68),
      new THREE.Vector3(118, 9.2, -162),
      new THREE.Vector3(0, 6.2, -196),
      new THREE.Vector3(-128, 3.2, -158),
      new THREE.Vector3(-196, 1.4, -52),
      new THREE.Vector3(-184, 0.8, 72),
      new THREE.Vector3(-108, 0.8, 156),
    ];
    landmarks = [
      { id: 'dal-ghat', name: 'Dal Lake Ghat', subtitle: 'Shikara & Houseboat Promenade', x: 0, z: 178, radius: 28 },
      { id: 'chinar-blvd', name: 'Chinar Boulevard', subtitle: 'Autumn Crimson Canopy Avenue', x: 185, z: 52, radius: 28 },
      { id: 'mughal-arch', name: 'Mughal Archway', subtitle: 'Historic Royal Gateway', x: 120, z: -156, radius: 28 },
      { id: 'lal-chowk', name: 'Lal Chowk Tower', subtitle: 'Srinagar Heritage Square', x: -124, z: -154, radius: 28 },
      { id: 'pine-ridge', name: 'Pine Ridge Overlook', subtitle: 'Himalayan Valley Panorama', x: -186, z: 68, radius: 28 },
    ];
  } else if (id === 'mumbai') {
    waterLevel = -1.2;
    controlPoints = [
      new THREE.Vector3(0, 0.8, 188),     // Marine Drive south crescent
      new THREE.Vector3(118, 0.8, 174),   // Queen's Necklace east
      new THREE.Vector3(204, 1.0, 96),    // Gateway plaza approach
      new THREE.Vector3(212, 1.0, -28),   // East harbor road
      new THREE.Vector3(165, 2.2, -142),  // Bridge climb east
      new THREE.Vector3(45, 11.4, -192),  // Bandra-Worli Sea Link peak!
      new THREE.Vector3(-85, 11.2, -188), // Sea Link span west
      new THREE.Vector3(-186, 2.0, -120), // West approach
      new THREE.Vector3(-208, 0.9, 10),   // Art Deco promenade
      new THREE.Vector3(-135, 0.8, 152),  // Back Bay sweep
    ];
    landmarks = [
      { id: 'marine-drive', name: 'Marine Drive', subtitle: "Queen's Necklace Crescent", x: 0, z: 188, radius: 30 },
      { id: 'gateway-india', name: 'Gateway of India', subtitle: 'Iconic Basalt Harbor Arch', x: 204, z: 96, radius: 32 },
      { id: 'sea-link', name: 'Bandra-Worli Sea Link', subtitle: 'Cable-Stayed Arabian Sea Bridge', x: -20, z: -190, radius: 38 },
      { id: 'art-deco', name: 'Art Deco Promenade', subtitle: 'Heritage Seafront Skyline', x: -208, z: 10, radius: 30 },
      { id: 'harbor-overlook', name: 'Harbor Overlook', subtitle: 'South Mumbai Coastal Curve', x: -135, z: 152, radius: 28 },
    ];
  } else {
    waterLevel = -10;
    controlPoints = [
      new THREE.Vector3(0, 1.0, 185),
      new THREE.Vector3(128, 1.4, 158),
      new THREE.Vector3(205, 3.8, 62),
      new THREE.Vector3(198, 6.2, -62),
      new THREE.Vector3(122, 4.5, -168),
      new THREE.Vector3(0, 1.8, -198),
      new THREE.Vector3(-124, 2.2, -166),
      new THREE.Vector3(-202, 5.4, -64),
      new THREE.Vector3(-192, 3.2, 66),
      new THREE.Vector3(-118, 1.2, 162),
    ];
    landmarks = [
      { id: 'pink-gate', name: 'Pink City Gate', subtitle: 'Royal Sandstone Archway', x: 0, z: 185, radius: 30 },
      { id: 'amber-fort', name: 'Amber Ridge Fort', subtitle: 'Hilltop Citadel & Bastions', x: 198, z: -58, radius: 32 },
      { id: 'sunset-crest', name: 'Sunset Crest', subtitle: 'Thar Desert High Curve', x: 0, z: -198, radius: 30 },
      { id: 'stepwell-terrace', name: 'Stepwell Terrace', subtitle: 'Sandstone Oasis Plaza', x: -198, z: -60, radius: 30 },
      { id: 'dune-oasis', name: 'Dune Oasis Plaza', subtitle: 'Golden Palm Crossing', x: -120, z: 158, radius: 28 },
    ];
  }

  const curve = new THREE.CatmullRomCurve3(controlPoints, true, 'centripetal', 0.5);
  const roadLength = curve.getLength();

  // Pre-sample dense lookup table for silky-fast O(N) nearest road query
  const SAMPLE_COUNT = 260;
  const samples: Array<{ x: number; y: number; z: number; tx: number; tz: number; t: number }> = [];
  const tmpPt = new THREE.Vector3();
  const tmpTan = new THREE.Vector3();
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const t = i / SAMPLE_COUNT;
    curve.getPointAt(t, tmpPt);
    curve.getTangentAt(t, tmpTan);
    tmpTan.y = 0;
    tmpTan.normalize();
    samples.push({ x: tmpPt.x, y: tmpPt.y, z: tmpPt.z, tx: tmpTan.x, tz: tmpTan.z, t });
  }

  const roadOutline = samples.filter((_, i) => i % 2 === 0).map((s) => ({ x: s.x, z: s.z }));

  const sampleRoad = (x: number, z: number): RoadSample => {
    let bestIdx = 0;
    let bestD2 = Infinity;
    for (let i = 0; i < SAMPLE_COUNT; i++) {
      const dx = x - samples[i].x;
      const dz = z - samples[i].z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        bestIdx = i;
      }
    }
    const s = samples[bestIdx];
    const dist = Math.sqrt(bestD2);
    return {
      x: s.x,
      y: s.y,
      z: s.z,
      tx: s.tx,
      tz: s.tz,
      dist,
      t: s.t,
      onRoad: dist <= roadHalfWidth + 1.4,
    };
  };

  // Terrain elevation function (smooth, continuous past horizon)
  const groundHeightAt = (x: number, z: number): number => {
    const r = Math.hypot(x, z);
    if (id === 'kashmir') {
      // Dal Lake bowl in center (r < 126) dipping underwater
      if (r < 122) {
        return -2.4 + Math.sin(x * 0.04) * 0.3;
      }
      // Himalayan mountain ring outside r > 260
      if (r > 260) {
        const ring = Math.min(1, (r - 260) / 180);
        const ridge =
          Math.abs(Math.sin(x * 0.015 + z * 0.008)) * 56 +
          Math.abs(Math.cos(z * 0.018 - x * 0.01)) * 42 +
          Math.sin(x * 0.04) * 8;
        return 0.6 + ring * ring * (28 + ridge);
      }
      return 0.65;
    }
    if (id === 'mumbai') {
      // Open Arabian Sea inside bay (z < 120 & x < 140) and far north/west
      if (r < 148 && z < 80) return -3.2;
      if (z < -120) return -3.2;
      return 0.6;
    }
    // Rajasthan rolling golden dunes
    if (r < 130) {
      return 0.7 + Math.sin(x * 0.028) * Math.cos(z * 0.024) * 1.4;
    }
    const outer = Math.max(0, Math.min(1, (r - 250) / 190));
    const dunes =
      Math.sin(x * 0.022 + z * 0.012) * 5.2 +
      Math.cos(z * 0.026 - x * 0.015) * 4.2 +
      outer * (22 + Math.abs(Math.sin(x * 0.016)) * 28);
    return 0.8 + dunes;
  };

  // 1. Continuous terrain plane extending far beyond the playable zone (1200m x 1200m)
  const terrainGeo = new THREE.PlaneGeometry(1180, 1180, 96, 96);
  terrainGeo.rotateX(-Math.PI / 2);
  const tPos = terrainGeo.attributes.position as THREE.BufferAttribute;
  const tColors = new Float32Array(tPos.count * 3);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < tPos.count; i++) {
    const x = tPos.getX(i);
    const z = tPos.getZ(i);
    let h = groundHeightAt(x, z);
    // Flatten neatly right beneath road corridors (except Mumbai bridge over water)
    const rs = sampleRoad(x, z);
    if (rs.dist < roadHalfWidth + 14 && !(id === 'mumbai' && rs.y > 3.2)) {
      const blend = Math.max(0, Math.min(1, (rs.dist - (roadHalfWidth + 2)) / 12));
      h = THREE.MathUtils.lerp(rs.y - 0.12, h, blend);
    }
    tPos.setY(i, h);

    if (id === 'kashmir') {
      if (h < -0.1) tmpColor.setHex(0x284e4c);
      else if (h > 42) tmpColor.setHex(0xf1f5f9); // Snow-capped Himalayan peaks!
      else if (h > 22) tmpColor.setHex(0x64748b); // Alpine slate rock
      else tmpColor.setHex(0x8aa876);
    } else if (id === 'mumbai') {
      if (h < 0) tmpColor.setHex(0x0f3b4c);
      else tmpColor.setHex(0xb8c0b6);
    } else {
      if (h > 18) tmpColor.setHex(0xb56b45); // Terracotta mesa
      else tmpColor.setHex(0xe5c799);
    }
    tColors[i * 3] = tmpColor.r;
    tColors[i * 3 + 1] = tmpColor.g;
    tColors[i * 3 + 2] = tmpColor.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(tColors, 3));
  terrainGeo.computeVertexNormals();

  const groundTex =
    id === 'kashmir'
      ? textures.kashmirGround
      : id === 'mumbai'
      ? textures.mumbaiGround
      : textures.desertGround;

  const terrainMesh = new THREE.Mesh(
    terrainGeo,
    new THREE.MeshStandardMaterial({
      map: groundTex,
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.02,
    })
  );
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // 2. Elevated road ribbon & concrete embankment apron
  const roadGeo = createRoadRibbon(curve, 260, roadHalfWidth, textures.road);
  const roadMat = new THREE.MeshStandardMaterial({
    map: textures.road,
    roughness: 0.78,
    metalness: 0.06,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = true;
  group.add(roadMesh);

  const apronMat = new THREE.MeshStandardMaterial({
    color: id === 'mumbai' ? 0x64748b : id === 'rajasthan' ? 0xb57b52 : 0x5c5b57,
    roughness: 0.85,
  });
  const apronMesh = new THREE.Mesh(createRoadApron(curve, 180, roadHalfWidth + 0.35, -3.6), apronMat);
  group.add(apronMesh);

  // 3. Water plane (Dal Lake or Arabian Sea)
  let waterMesh: THREE.Mesh | null = null;
  if (id === 'kashmir' || id === 'mumbai') {
    const waterGeo = new THREE.PlaneGeometry(1300, 1300, 32, 32);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshPhysicalMaterial({
      color: id === 'kashmir' ? 0x1e6b7b : 0x0c4a6e,
      roughness: 0.14,
      metalness: 0.28,
      clearcoat: 0.9,
      clearcoatRoughness: 0.1,
      transparent: true,
      opacity: 0.9,
    });
    waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.position.y = waterLevel;
    waterMesh.receiveShadow = true;
    group.add(waterMesh);
  }

  // 4. Streetlamps lined along the outer road edge
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x2a2e35, metalness: 0.75, roughness: 0.35 });
  const lampGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfff3c4,
    emissive: 0xffc861,
    emissiveIntensity: 1.4,
    roughness: 0.15,
  });
  lampGlowMaterials.push(lampGlowMat);

  for (let i = 0; i < 48; i++) {
    const t = i / 48;
    const s = samples[Math.floor(t * SAMPLE_COUNT) % SAMPLE_COUNT];
    const side = id === 'mumbai' ? -1 : 1; // Queen's necklace facing sea!
    const nx = -s.tz * side;
    const nz = s.tx * side;
    const lx = s.x + nx * (roadHalfWidth + 1.8);
    const lz = s.z + nz * (roadHalfWidth + 1.8);
    const rotY = Math.atan2(-nx, -nz);
    const lamp = buildStreetLamp(lx, s.y, lz, rotY, poleMat, lampGlowMat, id === 'mumbai');
    group.add(lamp);
  }

  // 5. Location-specific iconic 3D landmarks & foliage
  if (id === 'kashmir') {
    // Dal Lake houseboats moored along the inner shore
    const hbCoords: Array<[number, number, number]> = [
      [-45, 108, 0.2],
      [-10, 104, 0.0],
      [28, 106, -0.15],
      [62, 92, -0.55],
      [-78, 86, 0.65],
    ];
    hbCoords.forEach(([hx, hz, rot]) => {
      const hb = buildKashmiriHouseboat();
      hb.position.set(hx, waterLevel + 0.05, hz);
      hb.rotation.y = rot;
      group.add(hb);
      boats.push({ group: hb, baseY: waterLevel + 0.05, baseX: hx, baseZ: hz, phase: Math.random() * 6, driftRadius: 0 });
    });

    // Colorful Shikara boats bobbing across Dal Lake
    const shikaraColors = [0xdc2626, 0xf59e0b, 0x0d9488, 0x7c3aed, 0xe11d48, 0x2563eb];
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2;
      const rad = 32 + (i % 3) * 24;
      const bx = Math.cos(ang) * rad;
      const bz = Math.sin(ang) * rad;
      const sh = buildShikaraBoat(shikaraColors[i % shikaraColors.length]);
      sh.position.set(bx, waterLevel + 0.02, bz);
      sh.rotation.y = ang + Math.PI / 2;
      group.add(sh);
      boats.push({ group: sh, baseY: waterLevel + 0.02, baseX: bx, baseZ: bz, phase: i * 0.9, driftRadius: 2.2 });
    }

    // Srinagar Mughal Archway right over the road at landmark 3
    const archS = sampleRoad(120, -156);
    const mughalArch = buildArchway(roadHalfWidth * 2 + 2.4, 13.5, 0x8f4e3c, 0xf0e4d2, true);
    mughalArch.position.set(archS.x, archS.y, archS.z);
    mughalArch.rotation.y = Math.atan2(archS.tx, archS.tz);
    group.add(mughalArch);

    // Lal Chowk Clock Tower near northwest corner
    const clockBase = new THREE.Group();
    const brickMat = new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.78 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf5f3ef, roughness: 0.55 });
    const towerBody = new THREE.Mesh(new THREE.BoxGeometry(8, 22, 8), brickMat);
    towerBody.position.y = 11;
    towerBody.castShadow = true;
    clockBase.add(towerBody);
    const clockTier = new THREE.Mesh(new THREE.BoxGeometry(9.2, 6.5, 9.2), whiteMat);
    clockTier.position.y = 24;
    clockBase.add(clockTier);
    const clockSpire = new THREE.Mesh(new THREE.ConeGeometry(5.8, 9.5, 4), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45 }));
    clockSpire.position.y = 32;
    clockSpire.rotation.y = Math.PI / 4;
    clockBase.add(clockSpire);
    const faceMat = new THREE.MeshStandardMaterial({ color: 0xfffbeb, emissive: 0xfde68a, emissiveIntensity: 0.85 });
    [
      [0, 24, 4.7],
      [0, 24, -4.7],
      [4.7, 24, 0],
      [-4.7, 24, 0],
    ].forEach(([fx, fy, fz], idx) => {
      const face = new THREE.Mesh(new THREE.CircleGeometry(2.1, 16), faceMat);
      face.position.set(fx, fy, fz);
      if (idx === 1) face.rotation.y = Math.PI;
      if (idx === 2) face.rotation.y = Math.PI / 2;
      if (idx === 3) face.rotation.y = -Math.PI / 2;
      clockBase.add(face);
    });
    clockBase.position.set(-158, 0.7, -182);
    group.add(clockBase);
    colliders.push({ x: -158, z: -182, radius: 7.5 });

    // Instanced Chinar autumn trees + Deodar evergreens around the valley
    const chinarCount = 140;
    const pineCount = 180;
    const trunkGeo = new THREE.CylinderGeometry(0.45, 0.65, 5.2, 7);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.92 });
    const chinarCanopyGeo = new THREE.DodecahedronGeometry(3.8, 1);
    const chinarCanopyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82 });
    const pineCanopyGeo = new THREE.ConeGeometry(3.6, 11.5, 7);
    const pineCanopyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88 });

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, chinarCount + pineCount);
    const chinars = new THREE.InstancedMesh(chinarCanopyGeo, chinarCanopyMat, chinarCount);
    const pines = new THREE.InstancedMesh(pineCanopyGeo, pineCanopyMat, pineCount);
    chinars.castShadow = true;
    pines.castShadow = true;

    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();
    const chinarPalette = [0xb91c1c, 0xc2410c, 0xd97706, 0xa16207, 0xea580c];
    const pinePalette = [0x14532d, 0x166534, 0x1f4d36, 0x22543d];

    let placedC = 0;
    let placedP = 0;
    let seed = 42;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    for (let tries = 0; tries < 950 && (placedC < chinarCount || placedP < pineCount); tries++) {
      const ang = rand() * Math.PI * 2;
      const rad = 128 + rand() * 190;
      const tx = Math.cos(ang) * rad;
      const tz = Math.sin(ang) * rad;
      const rs = sampleRoad(tx, tz);
      if (rs.dist < roadHalfWidth + 6.5) continue;
      const ty = groundHeightAt(tx, tz);
      if (ty < 0.2 || ty > 28) continue;

      const scale = 0.85 + rand() * 0.38;
      if (placedC < chinarCount && rad < 238) {
        dummy.position.set(tx, ty + 2.4 * scale, tz);
        dummy.scale.setScalar(scale);
        dummy.rotation.set(0, rand() * Math.PI * 2, 0);
        dummy.updateMatrix();
        trunks.setMatrixAt(placedC, dummy.matrix);

        dummy.position.set(tx, ty + 6.6 * scale, tz);
        dummy.scale.set(scale * 1.15, scale * 0.9, scale * 1.15);
        dummy.updateMatrix();
        chinars.setMatrixAt(placedC, dummy.matrix);
        tint.setHex(chinarPalette[Math.floor(rand() * chinarPalette.length)]);
        chinars.setColorAt(placedC, tint);
        placedC++;
      } else if (placedP < pineCount) {
        dummy.position.set(tx, ty + 2.2 * scale, tz);
        dummy.scale.setScalar(scale);
        dummy.rotation.set(0, rand() * Math.PI * 2, 0);
        dummy.updateMatrix();
        trunks.setMatrixAt(chinarCount + placedP, dummy.matrix);

        dummy.position.set(tx, ty + 8.0 * scale, tz);
        dummy.scale.set(scale, scale * (1 + rand() * 0.35), scale);
        dummy.updateMatrix();
        pines.setMatrixAt(placedP, dummy.matrix);
        tint.setHex(pinePalette[Math.floor(rand() * pinePalette.length)]);
        pines.setColorAt(placedP, tint);
        placedP++;
      }
    }
    trunks.count = placedC + placedP;
    chinars.count = placedC;
    pines.count = placedP;
    trunks.instanceMatrix.needsUpdate = true;
    chinars.instanceMatrix.needsUpdate = true;
    pines.instanceMatrix.needsUpdate = true;
    if (chinars.instanceColor) chinars.instanceColor.needsUpdate = true;
    if (pines.instanceColor) pines.instanceColor.needsUpdate = true;
    trunks.computeBoundingSphere();
    chinars.computeBoundingSphere();
    pines.computeBoundingSphere();
    group.add(trunks, chinars, pines);

    // Pitched-roof Kashmiri hillside cottages
    const cottageWall = new THREE.MeshStandardMaterial({ color: 0xe6dac6, roughness: 0.8 });
    const cottageRoof = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.72 });
    const cottageSpots = [
      [152, 168],
      [218, 92],
      [226, 20],
      [212, -110],
      [-225, 18],
      [-218, -96],
      [-140, 198],
    ];
    cottageSpots.forEach(([cx, cz]) => {
      const cy = groundHeightAt(cx, cz);
      const cot = new THREE.Group();
      const base = new THREE.Mesh(new THREE.BoxGeometry(11, 6.2, 8.5), cottageWall);
      base.position.y = 3.1;
      base.castShadow = true;
      cot.add(base);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(8.5, 4.8, 4), cottageRoof);
      roof.position.y = 8.4;
      roof.rotation.y = Math.PI / 4;
      cot.add(roof);
      cot.position.set(cx, cy, cz);
      cot.rotation.y = Math.atan2(-cx, -cz);
      group.add(cot);
      colliders.push({ x: cx, z: cz, radius: 7.2 });
    });
  } else if (id === 'mumbai') {
    // Bandra-Worli Sea Link Iconic Cable-Stayed Pylons & Cables!
    const pylonMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.35, metalness: 0.25 });
    const cableMat = new THREE.LineBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.85 });

    [-68, 28].forEach((px) => {
      const bridgeS = sampleRoad(px, -190);
      const tower = new THREE.Group();
      tower.position.set(bridgeS.x, waterLevel, bridgeS.z);
      tower.rotation.y = Math.atan2(bridgeS.tx, bridgeS.tz);

      // Twin leaning A-frame concrete towers flanking the deck
      [-roadHalfWidth - 1.8, roadHalfWidth + 1.8].forEach((sideX) => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 2.25, 62, 10), pylonMat);
        leg.position.set(sideX * 0.82, 31, 0);
        leg.rotation.z = sideX > 0 ? 0.095 : -0.095;
        leg.castShadow = true;
        tower.add(leg);
      });
      // Upper crossbeam & pinnacle
      const crossTop = new THREE.Mesh(new THREE.BoxGeometry(16.5, 2.6, 2.8), pylonMat);
      crossTop.position.set(0, 48, 0);
      tower.add(crossTop);
      const crossMid = new THREE.Mesh(new THREE.BoxGeometry(20.5, 2.2, 2.6), pylonMat);
      crossMid.position.set(0, 32, 0);
      tower.add(crossMid);

      // Diagonal fan of steel stay cables down to the road deck
      const cablePts: number[] = [];
      for (let c = 1; c <= 10; c++) {
        const anchorY = 34 + c * 2.4;
        const deckZ = c * 7.4;
        [-roadHalfWidth + 0.4, roadHalfWidth - 0.4].forEach((dx) => {
          // Forward fan
          cablePts.push(dx * 0.86, anchorY, 0, dx, 12.6, deckZ);
          // Rear fan
          cablePts.push(dx * 0.86, anchorY, 0, dx, 12.6, -deckZ);
        });
      }
      const cGeo = new THREE.BufferGeometry();
      cGeo.setAttribute('position', new THREE.Float32BufferAttribute(cablePts, 3));
      tower.add(new THREE.LineSegments(cGeo, cableMat));
      group.add(tower);
    });

    // Bridge concrete support piers descending into the Arabian Sea
    for (let i = 0; i < SAMPLE_COUNT; i += 8) {
      const s = samples[i];
      if (s.y > 2.2) {
        const pierH = s.y - waterLevel + 2;
        const pier = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.8, pierH, 10), pylonMat);
        pier.position.set(s.x, waterLevel + pierH / 2 - 1, s.z);
        group.add(pier);
      }
    }

    // Gateway of India Monumental Basalt Arch Plaza overlooking the harbor
    const gw = buildArchway(16, 22, 0xb68d5e, 0xd4b082, true);
    gw.position.set(174, 0.4, 96);
    gw.rotation.y = Math.PI / 2;
    group.add(gw);
    colliders.push({ x: 174, z: 96, radius: 12 });

    // Art Deco Seafront Blocks & Modern Mumbai Skyline behind Marine Drive!
    const coolWinMat = new THREE.MeshStandardMaterial({
      map: textures.mumbaiWindow,
      emissiveMap: textures.mumbaiWindow,
      emissive: new THREE.Color(0x93c5fd),
      emissiveIntensity: 0.42,
      roughness: 0.35,
      metalness: 0.55,
    });
    const warmWinMat = new THREE.MeshStandardMaterial({
      map: textures.mumbaiWindowWarm,
      emissiveMap: textures.mumbaiWindowWarm,
      emissive: new THREE.Color(0xfbbf24),
      emissiveIntensity: 0.5,
      roughness: 0.5,
      metalness: 0.25,
    });
    skylineWindowMaterials.push(coolWinMat, warmWinMat);

    let bSeed = 99;
    const brand = () => {
      bSeed = (bSeed * 1664525 + 1013904223) % 4294967296;
      return bSeed / 4294967296;
    };

    for (let i = 0; i < 42; i++) {
      const ang = -0.35 + (i / 41) * (Math.PI + 0.72); // Crescent arc south + east + west
      const row = i % 2 === 0 ? 0 : 1;
      const rad = 238 + row * 48 + brand() * 24;
      const bx = Math.cos(ang) * rad;
      const bz = Math.sin(ang) * rad;
      if (bz < -65) continue;
      const rs = sampleRoad(bx, bz);
      if (rs.dist < roadHalfWidth + 16) continue;

      const bw = 20 + brand() * 18;
      const bd = 18 + brand() * 16;
      const bh = row === 0 ? 22 + brand() * 34 : 52 + brand() * 88;
      const bMat = row === 0 ? warmWinMat : coolWinMat;
      const bMesh = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), bMat);
      bMesh.position.set(bx, bh / 2 + 0.3, bz);
      bMesh.rotation.y = Math.atan2(-bx, -bz);
      bMesh.castShadow = true;
      bMesh.receiveShadow = true;
      group.add(bMesh);
      colliders.push({ x: bx, z: bz, radius: Math.max(bw, bd) * 0.52 });

      // Decorative stepped Art Deco crown on tall towers
      if (bh > 55) {
        const crown = new THREE.Mesh(new THREE.BoxGeometry(bw * 0.62, 7.5, bd * 0.62), pylonMat);
        crown.position.set(bx, bh + 4.0, bz);
        crown.rotation.y = bMesh.rotation.y;
        group.add(crown);
      }
    }

    // Coastal swaying palm trees along Marine Drive
    const palmCount = 85;
    const pTrunkGeo = new THREE.CylinderGeometry(0.24, 0.42, 10.5, 7);
    const pTrunkMat = new THREE.MeshStandardMaterial({ color: 0x6f5741, roughness: 0.9 });
    const pLeafGeo = new THREE.ConeGeometry(4.2, 2.2, 6);
    const pLeafMat = new THREE.MeshStandardMaterial({ color: 0x2f6b3a, roughness: 0.78 });
    const pTrunks = new THREE.InstancedMesh(pTrunkGeo, pTrunkMat, palmCount);
    const pLeaves = new THREE.InstancedMesh(pLeafGeo, pLeafMat, palmCount);
    const dummy = new THREE.Object3D();
    let placed = 0;
    for (let i = 0; i < 120 && placed < palmCount; i++) {
      const s = samples[Math.floor((i / 120) * SAMPLE_COUNT) % SAMPLE_COUNT];
      if (s.y > 2.2) continue;
      const side = 1; // Outer promenade side
      const px = s.x - s.tz * side * (roadHalfWidth + 4.5);
      const pz = s.z + s.tx * side * (roadHalfWidth + 4.5);
      const scale = 0.85 + (i % 5) * 0.08;
      dummy.position.set(px, s.y + 5.1 * scale, pz);
      dummy.rotation.set(0.08, i * 1.1, 0.05);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      pTrunks.setMatrixAt(placed, dummy.matrix);
      dummy.position.set(px, s.y + 10.2 * scale, pz);
      dummy.scale.set(scale * 1.15, scale, scale * 1.15);
      dummy.updateMatrix();
      pLeaves.setMatrixAt(placed, dummy.matrix);
      placed++;
    }
    pTrunks.count = placed;
    pLeaves.count = placed;
    pTrunks.instanceMatrix.needsUpdate = true;
    pLeaves.instanceMatrix.needsUpdate = true;
    pTrunks.computeBoundingSphere();
    pLeaves.computeBoundingSphere();
    group.add(pTrunks, pLeaves);

    // Harbor boats / ferries gently bobbing in the Arabian Sea
    for (let i = 0; i < 6; i++) {
      const fx = -50 + i * 28;
      const fz = -25 + (i % 2) * 58;
      const ferry = buildKashmiriHouseboat();
      ferry.scale.set(0.85, 0.85, 0.9);
      ferry.position.set(fx, waterLevel + 0.1, fz);
      ferry.rotation.y = i * 0.8;
      group.add(ferry);
      boats.push({ group: ferry, baseY: waterLevel + 0.1, baseX: fx, baseZ: fz, phase: i * 1.2, driftRadius: 3.0 });
    }
  } else {
    // Rajasthan Pink City Palace Gate spanning highway!
    const gateS = sampleRoad(0, 185);
    const pinkGate = buildArchway(roadHalfWidth * 2 + 2.8, 16.5, 0xc8725a, 0xf3d9be, true);
    pinkGate.position.set(gateS.x, gateS.y, gateS.z);
    pinkGate.rotation.y = Math.atan2(gateS.tx, gateS.tz);
    group.add(pinkGate);

    // Amber Ridge Hilltop Citadel Fort overlooking east ridge
    const fort = new THREE.Group();
    const fortMat = new THREE.MeshStandardMaterial({
      map: textures.sandstoneFacade,
      roughness: 0.82,
      metalness: 0.05,
    });
    const fortTrim = new THREE.MeshStandardMaterial({ color: 0xe6c79c, roughness: 0.72 });
    const mainWall = new THREE.Mesh(new THREE.BoxGeometry(58, 22, 34), fortMat);
    mainWall.position.y = 11;
    mainWall.castShadow = true;
    fort.add(mainWall);
    [
      [-28, -16],
      [28, -16],
      [-28, 16],
      [28, 16],
    ].forEach(([tx, tz]) => {
      const bastion = new THREE.Mesh(new THREE.CylinderGeometry(6.5, 7.6, 28, 12), fortMat);
      bastion.position.set(tx, 14, tz);
      bastion.castShadow = true;
      fort.add(bastion);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(5.5, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), fortTrim);
      dome.position.set(tx, 28, tz);
      fort.add(dome);
    });
    const keep = new THREE.Mesh(new THREE.BoxGeometry(26, 14, 18), fortTrim);
    keep.position.set(0, 29, 0);
    fort.add(keep);
    fort.position.set(252, groundHeightAt(252, -58) - 1, -58);
    fort.rotation.y = -0.3;
    group.add(fort);
    colliders.push({ x: 252, z: -58, radius: 34 });

    // Central Desert Stepwell Oasis Terrace
    const oasis = new THREE.Group();
    const pool = new THREE.Mesh(
      new THREE.CylinderGeometry(28, 28, 0.6, 24),
      new THREE.MeshStandardMaterial({ color: 0x0e7490, roughness: 0.18, metalness: 0.35 })
    );
    pool.position.y = 0.9;
    oasis.add(pool);
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(30, 2.2, 8, 28),
      new THREE.MeshStandardMaterial({ color: 0xd6b08a, roughness: 0.85 })
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 1.1;
    oasis.add(rim);
    group.add(oasis);

    // Desert Acacia & Oasis Palm Trees (`InstancedMesh`)
    const treeCount = 130;
    const tTrunkGeo = new THREE.CylinderGeometry(0.32, 0.52, 6.2, 7);
    const tTrunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4f35, roughness: 0.92 });
    const tCrownGeo = new THREE.SphereGeometry(3.8, 9, 6);
    const tCrownMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86 });
    const trunks = new THREE.InstancedMesh(tTrunkGeo, tTrunkMat, treeCount);
    const crowns = new THREE.InstancedMesh(tCrownGeo, tCrownMat, treeCount);
    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();
    const desertGreens = [0x4d7c0f, 0x3f6212, 0x65a30d, 0x5c7a38];
    let placed = 0;
    let dSeed = 77;
    const drand = () => {
      dSeed = (dSeed * 1664525 + 1013904223) % 4294967296;
      return dSeed / 4294967296;
    };
    for (let i = 0; i < 600 && placed < treeCount; i++) {
      const ang = drand() * Math.PI * 2;
      const rad = i < 32 ? 36 + drand() * 42 : 122 + drand() * 190;
      const tx = Math.cos(ang) * rad;
      const tz = Math.sin(ang) * rad;
      const rs = sampleRoad(tx, tz);
      if (rs.dist < roadHalfWidth + 6.5) continue;
      const ty = groundHeightAt(tx, tz);
      const scale = 0.82 + drand() * 0.42;
      dummy.position.set(tx, ty + 2.8 * scale, tz);
      dummy.scale.setScalar(scale);
      dummy.rotation.set(0, drand() * Math.PI * 2, 0);
      dummy.updateMatrix();
      trunks.setMatrixAt(placed, dummy.matrix);

      dummy.position.set(tx, ty + 6.0 * scale, tz);
      dummy.scale.set(scale * 1.35, scale * 0.55, scale * 1.35);
      dummy.updateMatrix();
      crowns.setMatrixAt(placed, dummy.matrix);
      tint.setHex(desertGreens[Math.floor(drand() * desertGreens.length)]);
      crowns.setColorAt(placed, tint);
      placed++;
    }
    trunks.count = placed;
    crowns.count = placed;
    trunks.instanceMatrix.needsUpdate = true;
    crowns.instanceMatrix.needsUpdate = true;
    if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
    trunks.computeBoundingSphere();
    crowns.computeBoundingSphere();
    group.add(trunks, crowns);

    // Secondary sandstone archway on west expressway
    const archW = sampleRoad(-198, -60);
    const westGate = buildArchway(roadHalfWidth * 2 + 2.6, 14.5, 0xd49a6a, 0xf5e6d3, false);
    westGate.position.set(archW.x, archW.y, archW.z);
    westGate.rotation.y = Math.atan2(archW.tx, archW.tz);
    group.add(westGate);
  }

  // 6. Collectible golden Discovery Tokens placed along scenic points of the road
  const coins: CoinItem[] = [];
  const coinGeo = new THREE.OctahedronGeometry(1.15, 0);
  const coinMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xd97706,
    emissiveIntensity: 0.65,
    metalness: 0.9,
    roughness: 0.18,
  });
  const totalCoins = 24;
  for (let i = 0; i < totalCoins; i++) {
    const t = (i + 0.35) / totalCoins;
    const s = samples[Math.floor(t * SAMPLE_COUNT) % SAMPLE_COUNT];
    const laneOffset = i % 3 === 0 ? -4.2 : i % 3 === 1 ? 4.2 : 0;
    const cx = s.x - s.tz * laneOffset;
    const cz = s.z + s.tx * laneOffset;
    const cy = s.y + 1.65;
    const mesh = new THREE.Mesh(coinGeo, coinMat);
    mesh.position.set(cx, cy, cz);
    mesh.castShadow = true;
    group.add(mesh);
    coins.push({ id: i, x: cx, y: cy, z: cz, collected: false, mesh });
  }

  // 7. Glowing highway Nitro Speed Boost Pads
  const boostPads: BoostPadItem[] = [];
  const padGeo = new THREE.PlaneGeometry(5.6, 9.5);
  padGeo.rotateX(-Math.PI / 2);
  const padMat = new THREE.MeshBasicMaterial({
    color: 0xef4444,
    transparent: true,
    opacity: 0.68,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  [0.12, 0.38, 0.64, 0.88].forEach((t) => {
    const s = samples[Math.floor(t * SAMPLE_COUNT) % SAMPLE_COUNT];
    const pad = new THREE.Mesh(padGeo, padMat);
    pad.position.set(s.x, s.y + 0.16, s.z);
    pad.rotation.y = Math.atan2(s.tx, s.tz);
    group.add(pad);
    boostPads.push({ x: s.x, z: s.z, radius: 5.5, mesh: pad });
  });

  // 8. Spawn point on the starting straight facing forward
  const spawnS = samples[0];
  const spawnHeading = Math.atan2(-spawnS.tx, -spawnS.tz);

  const dispose = () => {
    group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose();
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose());
        } else {
          mesh.material?.dispose();
        }
      }
    });
  };

  return {
    id,
    group,
    curve,
    roadLength,
    roadHalfWidth,
    roadOutline,
    spawnPoint: { x: spawnS.x, y: spawnS.y, z: spawnS.z, heading: spawnHeading },
    landmarks,
    colliders,
    coins,
    boostPads,
    waterMesh,
    lampGlowMaterials,
    skylineWindowMaterials,
    boats,
    sampleRoad,
    groundHeightAt,
    worldRadiusLimit: 256,
    dispose,
  };
}
