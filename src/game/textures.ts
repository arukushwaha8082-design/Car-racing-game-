import * as THREE from 'three';

function createCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  maxAniso: number,
  repeatX = 1,
  repeatY = 1,
  isColor = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAniso;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

export interface TextureBundle {
  road: THREE.CanvasTexture;
  kashmirGround: THREE.CanvasTexture;
  mumbaiGround: THREE.CanvasTexture;
  desertGround: THREE.CanvasTexture;
  mumbaiWindow: THREE.CanvasTexture;
  mumbaiWindowWarm: THREE.CanvasTexture;
  sandstoneFacade: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  softParticle: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(maxAniso: number): TextureBundle {
  const aniso = Math.max(1, Math.min(8, maxAniso));

  // 1. High-resolution Indian highway asphalt texture (U = width across road, V = along road)
  const [rc, rctx] = createCanvas(512, 512);
  rctx.fillStyle = '#25262b';
  rctx.fillRect(0, 0, 512, 512);

  // Subtle asphalt aggregate grain
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 28 + Math.floor(Math.random() * 24);
    rctx.fillStyle = `rgb(${v},${v},${v + 2})`;
    rctx.fillRect(x, y, 2, 2);
  }
  // Tire track darkening
  const gradL = rctx.createLinearGradient(90, 0, 210, 0);
  gradL.addColorStop(0, 'rgba(0,0,0,0)');
  gradL.addColorStop(0.5, 'rgba(0,0,0,0.22)');
  gradL.addColorStop(1, 'rgba(0,0,0,0)');
  rctx.fillStyle = gradL;
  rctx.fillRect(90, 0, 120, 512);
  const gradR = rctx.createLinearGradient(302, 0, 422, 0);
  gradR.addColorStop(0, 'rgba(0,0,0,0)');
  gradR.addColorStop(0.5, 'rgba(0,0,0,0.22)');
  gradR.addColorStop(1, 'rgba(0,0,0,0)');
  rctx.fillStyle = gradR;
  rctx.fillRect(302, 0, 120, 512);

  // Crisp shoulder lines
  rctx.fillStyle = '#e8e4da';
  rctx.fillRect(28, 0, 10, 512);
  rctx.fillRect(474, 0, 10, 512);

  // Red & white painted rumble edge markers
  for (let y = 0; y < 512; y += 64) {
    rctx.fillStyle = (y / 64) % 2 === 0 ? '#d9d4c7' : '#c92a2a';
    rctx.fillRect(0, y, 16, 64);
    rctx.fillRect(496, y, 16, 64);
  }

  // Indian highway dashed center yellow-amber divider
  rctx.fillStyle = '#f2b705';
  for (let y = 20; y < 512; y += 128) {
    rctx.fillRect(249, y, 14, 72);
  }

  const road = finalizeTexture(rc, aniso, 1, 1, true);

  // 2. Kashmir meadow & alpine soil texture
  const [kc, kctx] = createCanvas(512, 512);
  kctx.fillStyle = '#476139';
  kctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const rad = 2 + Math.random() * 7;
    const hue = 72 + Math.random() * 34;
    const sat = 24 + Math.random() * 20;
    const lit = 24 + Math.random() * 18;
    kctx.fillStyle = `hsl(${hue}, ${sat}%, ${lit}%)`;
    kctx.beginPath();
    kctx.arc(x, y, rad, 0, Math.PI * 2);
    kctx.fill();
  }
  // Occasional fallen amber chinar leaf flecks
  for (let i = 0; i < 240; i++) {
    kctx.fillStyle = Math.random() > 0.5 ? 'rgba(196, 86, 36, 0.35)' : 'rgba(218, 152, 48, 0.3)';
    kctx.fillRect(Math.random() * 512, Math.random() * 512, 4, 3);
  }
  const kashmirGround = finalizeTexture(kc, aniso, 26, 26, true);

  // 3. Mumbai coastal promenade/sand/grass texture
  const [mc, mctx] = createCanvas(512, 512);
  mctx.fillStyle = '#3b4a3e';
  mctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 3200; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 54 + Math.floor(Math.random() * 28);
    mctx.fillStyle = `rgb(${v - 4},${v + 8},${v - 2})`;
    mctx.fillRect(x, y, 4 + Math.random() * 6, 4 + Math.random() * 6);
  }
  const mumbaiGround = finalizeTexture(mc, aniso, 24, 24, true);

  // 4. Rajasthan Thar desert sand ripple texture
  const [dc, dctx] = createCanvas(512, 512);
  dctx.fillStyle = '#c99b63';
  dctx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 8) {
    const wave = Math.sin(y * 0.085) * 14;
    dctx.fillStyle = y % 16 === 0 ? 'rgba(235, 198, 138, 0.22)' : 'rgba(146, 98, 52, 0.16)';
    dctx.beginPath();
    dctx.moveTo(0, y);
    for (let x = 0; x <= 512; x += 32) {
      dctx.lineTo(x, y + Math.sin(x * 0.025 + y * 0.05) * 4 + wave * 0.08);
    }
    dctx.lineTo(512, y + 6);
    dctx.lineTo(0, y + 6);
    dctx.closePath();
    dctx.fill();
  }
  for (let i = 0; i < 2400; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    dctx.fillStyle = Math.random() > 0.5 ? 'rgba(250,224,180,0.22)' : 'rgba(120,76,36,0.18)';
    dctx.fillRect(x, y, 2, 2);
  }
  const desertGround = finalizeTexture(dc, aniso, 32, 32, true);

  // 5. Mumbai Art Deco & glass tower lit window facade
  const makeWindowTex = (cool: boolean) => {
    const [wc, wctx] = createCanvas(256, 512);
    wctx.fillStyle = cool ? '#242b38' : '#3a322b';
    wctx.fillRect(0, 0, 256, 512);
    // Horizontal slab bands
    for (let y = 0; y < 512; y += 32) {
      wctx.fillStyle = cool ? '#323c4e' : '#534538';
      wctx.fillRect(0, y, 256, 6);
      for (let x = 10; x < 246; x += 28) {
        const lit = Math.random();
        if (lit > 0.62) {
          wctx.fillStyle = cool ? '#fde68a' : '#ffcf7a';
        } else if (lit > 0.35) {
          wctx.fillStyle = cool ? '#93c5fd' : '#f5a962';
        } else {
          wctx.fillStyle = cool ? '#171c26' : '#231f1b';
        }
        wctx.fillRect(x, y + 10, 18, 16);
      }
    }
    return finalizeTexture(wc, aniso, 1, 1, true);
  };
  const mumbaiWindow = makeWindowTex(true);
  const mumbaiWindowWarm = makeWindowTex(false);

  // 6. Rajasthan Pink/Terracotta Sandstone carved facade texture
  const [sc, sctx] = createCanvas(256, 256);
  sctx.fillStyle = '#c8725a';
  sctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    sctx.fillStyle = y % 64 === 0 ? 'rgba(245, 224, 200, 0.25)' : 'rgba(120, 52, 36, 0.2)';
    sctx.fillRect(0, y, 256, 4);
    for (let x = 16; x < 240; x += 48) {
      sctx.fillStyle = '#7c3626';
      sctx.beginPath();
      sctx.arc(x + 12, y + 18, 8, Math.PI, 0);
      sctx.lineTo(x + 20, y + 28);
      sctx.lineTo(x + 4, y + 28);
      sctx.closePath();
      sctx.fill();
      sctx.strokeStyle = '#f3d9be';
      sctx.lineWidth = 1.5;
      sctx.stroke();
    }
  }
  const sandstoneFacade = finalizeTexture(sc, aniso, 2, 1, true);

  // 7. Soft radial contact shadow beneath cars
  const [shc, shctx] = createCanvas(128, 128);
  const shg = shctx.createRadialGradient(64, 64, 12, 64, 64, 62);
  shg.addColorStop(0, 'rgba(0,0,0,0.72)');
  shg.addColorStop(0.55, 'rgba(0,0,0,0.34)');
  shg.addColorStop(1, 'rgba(0,0,0,0)');
  shctx.fillStyle = shg;
  shctx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shc);
  contactShadow.colorSpace = THREE.SRGBColorSpace;

  // 8. Soft particle puff (smoke / dust / snow)
  const [pc, pctx] = createCanvas(64, 64);
  const pg = pctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  pg.addColorStop(0, 'rgba(255,255,255,0.95)');
  pg.addColorStop(0.45, 'rgba(255,255,255,0.45)');
  pg.addColorStop(1, 'rgba(255,255,255,0)');
  pctx.fillStyle = pg;
  pctx.fillRect(0, 0, 64, 64);
  const softParticle = new THREE.CanvasTexture(pc);
  softParticle.colorSpace = THREE.SRGBColorSpace;

  return {
    road,
    kashmirGround,
    mumbaiGround,
    desertGround,
    mumbaiWindow,
    mumbaiWindowWarm,
    sandstoneFacade,
    contactShadow,
    softParticle,
    dispose: () => {
      road.dispose();
      kashmirGround.dispose();
      mumbaiGround.dispose();
      desertGround.dispose();
      mumbaiWindow.dispose();
      mumbaiWindowWarm.dispose();
      sandstoneFacade.dispose();
      contactShadow.dispose();
      softParticle.dispose();
    },
  };
}
