import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GameAudio } from './audio';
import { buildPlayerCar, buildTrafficVehicle, type PlayerCarRig, type TrafficKind } from './cars';
import { getCarSpec, getLocationSpec, getPaintSwatch } from './config';
import { createProceduralTextures, type TextureBundle } from './textures';
import type {
  CameraMode,
  CarId,
  DiscoveryToast,
  HudSnapshot,
  LocationId,
  ScreenMode,
  TimeOfDay,
  TouchInputState,
} from './types';
import { buildWorld, type BuiltWorld } from './worlds';

interface TrafficActor {
  mesh: THREE.Group;
  t: number;
  speed: number; // fraction of curve per second
  laneOffset: number;
  direction: 1 | -1;
  x: number;
  z: number;
  heading: number;
}

interface ParticleItem {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
}

interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onToast: (toast: DiscoveryToast) => void;
  onContextLost: (lost: boolean) => void;
  onProgressDelta: (scoreDelta: number, distanceKmDelta: number, discoveredLandmarkId?: string) => void;
}

const _camTarget = new THREE.Vector3();
const _camGoal = new THREE.Vector3();
const _ptA = new THREE.Vector3();
const _tanA = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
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

function makeSkyDome(): { mesh: THREE.Mesh; uniforms: { topColor: { value: THREE.Color }; bottomColor: { value: THREE.Color }; sunDir: { value: THREE.Vector3 }; sunColor: { value: THREE.Color } } } {
  const uniforms = {
    topColor: { value: new THREE.Color(0x1b2b48) },
    bottomColor: { value: new THREE.Color(0xd98a5f) },
    sunDir: { value: new THREE.Vector3(0.4, 0.25, -0.85).normalize() },
    sunColor: { value: new THREE.Color(0xffdca8) },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 bottomColor;
      uniform vec3 sunDir;
      uniform vec3 sunColor;
      varying vec3 vWorldPos;
      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = clamp(dir.y * 0.9 + 0.08, 0.0, 1.0);
        vec3 col = mix(bottomColor, topColor, pow(h, 0.62));
        float sunAmt = max(dot(dir, normalize(sunDir)), 0.0);
        col += sunColor * pow(sunAmt, 24.0) * 0.55;
        col += sunColor * pow(sunAmt, 240.0) * 1.4;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(760, 24, 16), mat);
  return { mesh, uniforms };
}

export class OpenWorldEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: TextureBundle;
  private skyDome: ReturnType<typeof makeSkyDome>;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private fillLight: THREE.DirectionalLight;
  private pmremEnvTex: THREE.Texture;

  private audio = new GameAudio();
  private world: BuiltWorld | null = null;
  private playerRig: PlayerCarRig | null = null;
  private traffic: TrafficActor[] = [];
  private trafficGroup = new THREE.Group();
  private particles: ParticleItem[] = [];
  private particleGroup = new THREE.Group();
  private particleGeo = new THREE.PlaneGeometry(1.1, 1.1);
  private particleMat: THREE.MeshBasicMaterial;
  private particleTimer = 0;

  // Game state
  private screenMode: ScreenMode = 'title';
  private locationId: LocationId = 'kashmir';
  private carId: CarId = 'garuda';
  private paintId = 'crimson';
  private timeOfDay: TimeOfDay = 'sunset';
  private cameraMode: CameraMode = 'chase';
  private garagePreview = false;

  // Physics state
  private px = 0;
  private py = 0.8;
  private pz = 178;
  private heading = 0; // 0 faces -Z
  private vx = 0;
  private vz = 0;
  private speed = 0; // m/s signed forward speed
  private steerAngle = 0;
  private wheelSpin = 0;
  private chassisRoll = 0;
  private chassisPitch = 0;
  private nitro = 100;
  private isBoosting = false;
  private isDrifting = false;
  private headlightsOn = true;
  private manualHeadlights: boolean | null = null;
  private score = 0;
  private distanceKm = 0;
  private coinsCollected = 0;
  private discoveredSet = new Set<string>();
  private toastCounter = 1;
  private lastBoostPadTime = 0;

  // Camera smoothing
  private orbitAngle = 0.6;
  private currentFov = 58;
  private cameraInitialized = false;

  // Input
  private keys = new Set<string>();
  private touch: TouchInputState = {
    throttle: false,
    brake: false,
    left: false,
    right: false,
    drift: false,
    boost: false,
  };

  // Loop
  private frameId = 0;
  private lastTime = 0;
  private hudAccum = 0;
  private elapsed = 0;
  private disposed = false;

  constructor(
    container: HTMLElement,
    initial: {
      locationId: LocationId;
      carId: CarId;
      paintId: string;
      score: number;
      distanceKm: number;
      discovered: string[];
      muted: boolean;
    },
    callbacks: EngineCallbacks
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.locationId = initial.locationId;
    this.carId = initial.carId;
    this.paintId = initial.paintId;
    this.score = initial.score;
    this.distanceKm = initial.distanceKm;
    this.discoveredSet = new Set(initial.discovered);
    this.audio.setMuted(initial.muted);

    this.isSoftwareGl = detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost, false);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored, false);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0xd99b72, 0.0022);

    this.camera = new THREE.PerspectiveCamera(
      58,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.25,
      1100
    );

    // Studio environment IBL reflection for metallic car paint & glass
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.pmremEnvTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.pmremEnvTex;
    pmrem.dispose();

    // Sky dome
    this.skyDome = makeSkyDome();
    this.scene.add(this.skyDome.mesh);

    // Balanced warm/cool outdoor 3-point lighting rig
    this.sunLight = new THREE.DirectionalLight(0xffdca8, 2.2);
    this.sunLight.position.set(110, 80, -90);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 260;
    this.sunLight.shadow.camera.left = -45;
    this.sunLight.shadow.camera.right = 45;
    this.sunLight.shadow.camera.top = 45;
    this.sunLight.shadow.camera.bottom = -45;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight, this.sunLight.target);

    this.hemiLight = new THREE.HemisphereLight(0x8bb8e8, 0x4f4335, 0.85);
    this.scene.add(this.hemiLight);

    this.fillLight = new THREE.DirectionalLight(0x8ec5fc, 0.55);
    this.fillLight.position.set(-90, 45, 90);
    this.scene.add(this.fillLight);

    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());
    this.particleMat = new THREE.MeshBasicMaterial({
      map: this.textures.softParticle,
      color: 0xe5e5e5,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.scene.add(this.trafficGroup, this.particleGroup);

    // Initial world & car
    this.loadWorld(this.locationId, initial.discovered);
    this.rebuildCar(this.carId, this.paintId);
    this.applyTimeOfDay(getLocationSpec(this.locationId).defaultTime);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);

    this.lastTime = performance.now();
    this.scheduleNextTick();
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.callbacks.onContextLost(true);
  };

  private handleContextRestored = () => {
    this.callbacks.onContextLost(false);
  };

  private handleResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    this.audio.unlock();
    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      e.preventDefault();
    }
    this.keys.add(code);

    if (this.screenMode === 'playing' && !e.repeat) {
      if (code === 'KeyE') this.honk();
      if (code === 'KeyR') this.resetCarToRoad();
      if (code === 'KeyC') this.cycleCameraMode();
      if (code === 'KeyL') this.toggleHeadlights();
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  public loadWorld(locationId: LocationId, discoveredList: string[] = []): void {
    this.locationId = locationId;
    this.discoveredSet = new Set(discoveredList);
    this.coinsCollected = 0;

    if (this.world) {
      this.scene.remove(this.world.group);
      this.world.dispose();
    }
    this.clearTraffic();

    const spec = getLocationSpec(locationId);
    this.world = buildWorld(locationId, this.textures);
    this.scene.add(this.world.group);

    this.px = this.world.spawnPoint.x;
    this.py = this.world.spawnPoint.y;
    this.pz = this.world.spawnPoint.z;
    this.heading = this.world.spawnPoint.heading;
    this.vx = 0;
    this.vz = 0;
    this.speed = 0;
    this.steerAngle = 0;
    this.chassisRoll = 0;
    this.chassisPitch = 0;
    this.nitro = 100;
    this.cameraInitialized = false;

    this.spawnTraffic(locationId);
    this.applyTimeOfDay(spec.defaultTime);
    this.emitHudSnapshot();
  }

  private clearTraffic(): void {
    for (const actor of this.traffic) {
      this.trafficGroup.remove(actor.mesh);
      actor.mesh.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mm) => mm.dispose());
          else m.material?.dispose();
        }
      });
    }
    this.traffic = [];
  }

  private spawnTraffic(locationId: LocationId): void {
    if (!this.world) return;
    const count = 8;
    const sedanColors = [0xe2e8f0, 0x3b82f6, 0x991b1b, 0x334155, 0x0f766e];
    for (let i = 0; i < count; i++) {
      let kind: TrafficKind = 'sedan';
      if (locationId === 'mumbai') {
        kind = i % 3 === 0 ? 'kaali-peeli' : i % 3 === 1 ? 'auto' : 'sedan';
      } else if (locationId === 'rajasthan') {
        kind = i % 3 === 0 ? 'auto' : 'sedan';
      } else {
        kind = i % 4 === 0 ? 'auto' : 'sedan';
      }
      const mesh = buildTrafficVehicle(kind, sedanColors[i % sedanColors.length]);
      const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
      const laneOffset = dir * 4.9;
      const t = (i / count + 0.08) % 1;
      const speed = (dir === 1 ? 0.011 : 0.0095) + (i % 3) * 0.0018;
      this.trafficGroup.add(mesh);
      this.traffic.push({ mesh, t, speed, laneOffset, direction: dir, x: 0, z: 0, heading: 0 });
    }
  }

  public rebuildCar(carId: CarId, paintId: string): void {
    this.carId = carId;
    this.paintId = paintId;
    if (this.playerRig) {
      this.scene.remove(this.playerRig.root);
      this.playerRig.root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mm) => mm.dispose());
          else m.material?.dispose();
        }
      });
    }
    const paint = getPaintSwatch(paintId);
    this.playerRig = buildPlayerCar(carId, paint, this.textures.contactShadow, this.isSoftwareGl);
    this.playerRig.root.position.set(this.px, this.py, this.pz);
    this.playerRig.root.rotation.y = this.heading;
    this.scene.add(this.playerRig.root);
    this.syncHeadlightState();
  }

  public setPaint(paintId: string): void {
    this.paintId = paintId;
    if (!this.playerRig) return;
    const paint = getPaintSwatch(paintId);
    this.playerRig.paintMaterials.forEach((m) => {
      m.color.set(paint.hex);
      m.metalness = paint.metalness;
      m.roughness = paint.roughness;
    });
    this.playerRig.accentMaterials.forEach((m) => {
      m.color.set(paint.accentHex);
    });
  }

  public setScreenMode(mode: ScreenMode): void {
    this.screenMode = mode;
    this.audio.setEngineActive(mode === 'playing');
    if (mode === 'playing') {
      this.audio.unlock();
      this.cameraInitialized = false;
    }
  }

  public setGaragePreview(active: boolean): void {
    this.garagePreview = active;
  }

  public setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
  }

  public cycleCameraMode(): CameraMode {
    const order: CameraMode[] = ['chase', 'far', 'hood', 'orbit'];
    const next = order[(order.indexOf(this.cameraMode) + 1) % order.length];
    this.cameraMode = next;
    return next;
  }

  public getCameraMode(): CameraMode {
    return this.cameraMode;
  }

  public applyTimeOfDay(time: TimeOfDay): void {
    this.timeOfDay = time;
    const isNight = time === 'night';
    const isSunset = time === 'sunset';

    if (isNight) {
      this.skyDome.uniforms.topColor.value.setHex(0x050914);
      this.skyDome.uniforms.bottomColor.value.setHex(0x162440);
      this.skyDome.uniforms.sunDir.value.set(-0.4, 0.25, -0.85).normalize();
      this.skyDome.uniforms.sunColor.value.setHex(0x93c5fd);
      this.sunLight.color.setHex(0x7aa2f7);
      this.sunLight.intensity = 0.65;
      this.sunLight.position.set(-80, 95, -70);
      this.hemiLight.color.setHex(0x273b69);
      this.hemiLight.groundColor.setHex(0x0f172a);
      this.hemiLight.intensity = 0.55;
      this.fillLight.intensity = 0.3;
      this.scene.fog = new THREE.FogExp2(0x0f172a, 0.0028);
      this.renderer.toneMappingExposure = 1.0;
    } else if (isSunset) {
      this.skyDome.uniforms.topColor.value.setHex(this.locationId === 'mumbai' ? 0x1e3557 : 0x263859);
      this.skyDome.uniforms.bottomColor.value.setHex(this.locationId === 'rajasthan' ? 0xe58a4e : 0xdd8359);
      this.skyDome.uniforms.sunDir.value.set(0.55, 0.16, -0.82).normalize();
      this.skyDome.uniforms.sunColor.value.setHex(0xffc97d);
      this.sunLight.color.setHex(0xffc278);
      this.sunLight.intensity = 2.0;
      this.sunLight.position.set(130, 48, -110);
      this.hemiLight.color.setHex(0x8fa8d4);
      this.hemiLight.groundColor.setHex(0x523a2c);
      this.hemiLight.intensity = 0.85;
      this.fillLight.color.setHex(0x7dd3fc);
      this.fillLight.intensity = 0.55;
      this.scene.fog = new THREE.FogExp2(this.locationId === 'mumbai' ? 0x6e5b68 : 0xa67458, 0.0021);
      this.renderer.toneMappingExposure = 1.08;
    } else {
      // Crisp bright Indian morning
      this.skyDome.uniforms.topColor.value.setHex(0x2a69ac);
      this.skyDome.uniforms.bottomColor.value.setHex(0xcbe3f7);
      this.skyDome.uniforms.sunDir.value.set(0.42, 0.58, 0.65).normalize();
      this.skyDome.uniforms.sunColor.value.setHex(0xfff5d6);
      this.sunLight.color.setHex(0xfff0cc);
      this.sunLight.intensity = 2.35;
      this.sunLight.position.set(95, 130, 100);
      this.hemiLight.color.setHex(0x93c5fd);
      this.hemiLight.groundColor.setHex(0x6b604e);
      this.hemiLight.intensity = 0.95;
      this.fillLight.color.setHex(0xbae6fd);
      this.fillLight.intensity = 0.5;
      this.scene.fog = new THREE.FogExp2(this.locationId === 'rajasthan' ? 0xdccbb0 : 0xb8d0e6, 0.0016);
      this.renderer.toneMappingExposure = 1.02;
    }

    if (this.world) {
      const lampIntensity = isNight ? 2.6 : isSunset ? 1.5 : 0.1;
      this.world.lampGlowMaterials.forEach((m) => (m.emissiveIntensity = lampIntensity));
      const winIntensity = isNight ? 1.15 : isSunset ? 0.58 : 0.08;
      this.world.skylineWindowMaterials.forEach((m) => (m.emissiveIntensity = winIntensity));
    }

    this.headlightsOn = this.manualHeadlights !== null ? this.manualHeadlights : isNight || isSunset;
    this.syncHeadlightState();
  }

  public toggleHeadlights(): boolean {
    this.headlightsOn = !this.headlightsOn;
    this.manualHeadlights = this.headlightsOn;
    this.syncHeadlightState();
    return this.headlightsOn;
  }

  private syncHeadlightState(): void {
    if (!this.playerRig) return;
    this.playerRig.headLightMat.emissiveIntensity = this.headlightsOn ? 2.2 : 0.2;
    this.playerRig.headlightCones.forEach((c) => (c.visible = this.headlightsOn));
    if (this.playerRig.headlightBeamLeft) this.playerRig.headlightBeamLeft.visible = this.headlightsOn;
    if (this.playerRig.headlightBeamRight) this.playerRig.headlightBeamRight.visible = this.headlightsOn;
  }

  public honk(): void {
    this.audio.playHorn();
  }

  public setMuted(muted: boolean): void {
    this.audio.setMuted(muted);
  }

  public setTouchInput(next: Partial<TouchInputState>): void {
    this.touch = { ...this.touch, ...next };
    this.audio.unlock();
  }

  public resetCarToRoad(): void {
    if (!this.world) return;
    const rs = this.world.sampleRoad(this.px, this.pz);
    this.px = rs.x;
    this.py = rs.y;
    this.pz = rs.z;
    this.heading = Math.atan2(-rs.tx, -rs.tz);
    this.vx = 0;
    this.vz = 0;
    this.speed = 0;
    this.nitro = Math.max(this.nitro, 35);
  }

  private spawnParticle(x: number, y: number, z: number, colorHex: number, size: number, life: number): void {
    if (this.particles.length > 72) return;
    const mat = this.particleMat.clone();
    mat.color.setHex(colorHex);
    const mesh = new THREE.Mesh(this.particleGeo, mat);
    mesh.position.set(x, y, z);
    mesh.scale.setScalar(size);
    this.particleGroup.add(mesh);
    this.particles.push({
      mesh,
      vx: (Math.random() - 0.5) * 2.4,
      vy: 1.2 + Math.random() * 1.8,
      vz: (Math.random() - 0.5) * 2.4,
      life,
      maxLife: life,
      startScale: size,
      endScale: size * 2.8,
    });
  }

  private scheduleNextTick(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 6);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(this.tick, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 6);
    } else {
      this.frameId = window.requestAnimationFrame(this.tick);
    }
  }

  private tick = () => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.elapsed += dt;

    this.updateTraffic(dt);
    this.updateWorldAnimations(dt);
    if (this.screenMode === 'playing' && !this.garagePreview) {
      this.updatePhysics(dt);
    } else {
      this.audio.updateTelemetry(0, 0, false, false);
    }
    this.updateParticles(dt);
    this.updateCamera(dt);

    // Move shadow frustum along with the player car for razor-sharp nearby shadows
    if (!this.isSoftwareGl && this.sunLight.castShadow) {
      this.sunLight.target.position.set(this.px, this.py, this.pz);
      this.sunLight.position.set(
        this.px + (this.timeOfDay === 'night' ? -60 : 85),
        this.py + (this.timeOfDay === 'sunset' ? 42 : 95),
        this.pz + (this.timeOfDay === 'morning' ? 75 : -80)
      );
    }

    this.renderer.render(this.scene, this.camera);

    this.hudAccum += dt;
    if (this.hudAccum >= 0.08) {
      this.hudAccum = 0;
      this.emitHudSnapshot();
    }

    this.scheduleNextTick();
  };

  private updateTraffic(dt: number): void {
    if (!this.world) return;
    for (const actor of this.traffic) {
      actor.t = (actor.t + actor.direction * actor.speed * dt + 1) % 1;
      this.world.curve.getPointAt(actor.t, _ptA);
      this.world.curve.getTangentAt(actor.t, _tanA);
      _tanA.y = 0;
      _tanA.normalize();

      const rx = -_tanA.z;
      const rz = _tanA.x;
      actor.x = _ptA.x + rx * actor.laneOffset;
      actor.z = _ptA.z + rz * actor.laneOffset;
      const fx = _tanA.x * actor.direction;
      const fz = _tanA.z * actor.direction;
      actor.heading = Math.atan2(-fx, -fz);

      actor.mesh.position.set(actor.x, _ptA.y + 0.05, actor.z);
      actor.mesh.rotation.y = actor.heading;
    }
  }

  private updateWorldAnimations(dt: number): void {
    if (!this.world) return;
    // Spin collectible discovery tokens
    for (const coin of this.world.coins) {
      if (!coin.collected) {
        coin.mesh.rotation.y += dt * 2.1;
        coin.mesh.position.y = coin.y + Math.sin(this.elapsed * 3.0 + coin.id) * 0.28;
      }
    }
    // Gentle bobbing for Dal Lake shikaras, houseboats, & Mumbai harbor ferries
    for (const boat of this.world.boats) {
      boat.group.position.y = boat.baseY + Math.sin(this.elapsed * 1.3 + boat.phase) * 0.14;
      boat.group.rotation.z = Math.sin(this.elapsed * 1.0 + boat.phase) * 0.028;
      if (boat.driftRadius > 0) {
        boat.group.position.x = boat.baseX + Math.sin(this.elapsed * 0.25 + boat.phase) * boat.driftRadius;
        boat.group.position.z = boat.baseZ + Math.cos(this.elapsed * 0.22 + boat.phase) * boat.driftRadius * 0.6;
      }
    }
  }

  private updatePhysics(dt: number): void {
    if (!this.world || !this.playerRig) return;
    const spec = getCarSpec(this.carId);

    const throttle = this.keys.has('KeyW') || this.keys.has('ArrowUp') || this.touch.throttle ? 1 : 0;
    const brake = this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.touch.brake ? 1 : 0;
    const left = this.keys.has('KeyA') || this.keys.has('ArrowLeft') || this.touch.left ? 1 : 0;
    const right = this.keys.has('KeyD') || this.keys.has('ArrowRight') || this.touch.right ? 1 : 0;
    const handbrake = this.keys.has('Space') || this.touch.drift;
    const boostKey = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touch.boost;

    const rsNow = this.world.sampleRoad(this.px, this.pz);
    const offRoadFactor = rsNow.onRoad ? 1.0 : 0.72;
    const maxSpeedMs = (spec.topSpeedKmh / 3.6) * offRoadFactor;

    // Nitro boost logic
    const canBoost = boostKey && this.nitro > 4 && throttle > 0;
    this.isBoosting = canBoost;
    if (canBoost) {
      this.nitro = Math.max(0, this.nitro - dt * 28);
    } else {
      this.nitro = Math.min(100, this.nitro + dt * 9.5);
    }

    const forwardX = -Math.sin(this.heading);
    const forwardZ = -Math.cos(this.heading);
    const rightX = Math.cos(this.heading);
    const rightZ = -Math.sin(this.heading);

    // Steering response scales nicely with speed
    const steerInput = left - right;
    this.steerAngle = THREE.MathUtils.damp(this.steerAngle, steerInput * 0.48, 10, dt);

    const accelPower = spec.acceleration * (canBoost ? spec.nitroPower : 1.0) * offRoadFactor;
    if (throttle > 0) {
      this.vx += forwardX * accelPower * dt;
      this.vz += forwardZ * accelPower * dt;
    }
    if (brake > 0) {
      if (this.speed > 1.5) {
        this.vx -= forwardX * spec.braking * dt;
        this.vz -= forwardZ * spec.braking * dt;
      } else {
        this.vx -= forwardX * spec.acceleration * 0.52 * dt;
        this.vz -= forwardZ * spec.acceleration * 0.52 * dt;
      }
    }

    // Decompose velocity into forward & lateral components for tactile drift physics
    let vFwd = this.vx * forwardX + this.vz * forwardZ;
    let vLat = this.vx * rightX + this.vz * rightZ;

    // Turn heading based on speed & handbrake
    const speedMag = Math.abs(vFwd);
    const turnDir = vFwd >= -0.4 ? 1 : -1;
    const turnRate =
      steerInput *
      spec.handling *
      Math.min(1, speedMag / 9.5) *
      (handbrake ? 1.48 : 1.0) *
      turnDir;
    this.heading += turnRate * dt;

    // Recompute basis after yaw
    const nFx = -Math.sin(this.heading);
    const nFz = -Math.cos(this.heading);
    const nRx = Math.cos(this.heading);
    const nRz = -Math.sin(this.heading);

    // Lateral tire grip (lower during handbrake drift so rear kicks out!)
    const grip = handbrake ? spec.driftGrip * 0.28 : rsNow.onRoad ? 6.4 : 3.2;
    vLat *= Math.exp(-grip * dt);

    // Longitudinal rolling drag
    const drag = throttle > 0 ? 0.52 : handbrake ? 2.4 : 1.15;
    vFwd *= Math.exp(-drag * dt);

    // Top speed cap
    const cap = canBoost ? maxSpeedMs * 1.32 : maxSpeedMs;
    vFwd = THREE.MathUtils.clamp(vFwd, -18, cap);

    this.vx = nFx * vFwd + nRx * vLat;
    this.vz = nFz * vFwd + nRz * vLat;
    this.speed = vFwd;

    const prevX = this.px;
    const prevZ = this.pz;
    this.px += this.vx * dt;
    this.pz += this.vz * dt;

    // Soft outer world boundary & inner Dal Lake / Arabian Sea water barrier
    const r = Math.hypot(this.px, this.pz);
    if (r > this.world.worldRadiusLimit) {
      const nx = this.px / r;
      const nz = this.pz / r;
      this.px = nx * this.world.worldRadiusLimit;
      this.pz = nz * this.world.worldRadiusLimit;
      this.vx *= -0.35;
      this.vz *= -0.35;
      this.audio.playBump(0.5);
    }

    // Keep player safely out of deep water (Dal Lake & Arabian Sea)
    const rsAfter = this.world.sampleRoad(this.px, this.pz);
    const terrainH = this.world.groundHeightAt(this.px, this.pz);
    const targetY = rsAfter.dist <= this.world.roadHalfWidth + 2.4
      ? rsAfter.y
      : terrainH;

    const waterLevel = getLocationSpec(this.locationId).waterLevel;
    if (rsAfter.dist > this.world.roadHalfWidth + 2.4 && terrainH < waterLevel - 0.15) {
      // Gently bounce back onto shoreline/promenade
      this.px = prevX;
      this.pz = prevZ;
      this.vx *= -0.3;
      this.vz *= -0.3;
      this.audio.playBump(0.45);
    } else {
      this.py = THREE.MathUtils.damp(this.py, targetY, 14, dt);
    }

    // World static colliders
    for (const col of this.world.colliders) {
      const dx = this.px - col.x;
      const dz = this.pz - col.z;
      const d = Math.hypot(dx, dz);
      const minD = col.radius + 2.0;
      if (d < minD && d > 0.001) {
        const nx = dx / d;
        const nz = dz / d;
        this.px = col.x + nx * minD;
        this.pz = col.z + nz * minD;
        this.vx = this.vx * -0.35 + nx * 3.0;
        this.vz = this.vz * -0.35 + nz * 3.0;
        this.audio.playBump(0.75);
      }
    }

    // Traffic vehicle soft collision
    for (const actor of this.traffic) {
      const dx = this.px - actor.x;
      const dz = this.pz - actor.z;
      const d = Math.hypot(dx, dz);
      if (d < 3.4 && d > 0.001) {
        const nx = dx / d;
        const nz = dz / d;
        this.px = actor.x + nx * 3.4;
        this.pz = actor.z + nz * 3.4;
        this.vx = nx * Math.max(6, Math.abs(this.speed) * 0.45);
        this.vz = nz * Math.max(6, Math.abs(this.speed) * 0.45);
        this.audio.playBump(0.8);
      }
    }

    // Collect Discovery Coins
    for (const coin of this.world.coins) {
      if (coin.collected) continue;
      if (Math.hypot(this.px - coin.x, this.pz - coin.z) < 4.2) {
        coin.collected = true;
        coin.mesh.visible = false;
        this.coinsCollected += 1;
        this.score += 100;
        this.nitro = Math.min(100, this.nitro + 18);
        this.audio.playCoin();
        this.callbacks.onProgressDelta(100, 0);
      }
    }

    // Boost pads
    for (const pad of this.world.boostPads) {
      if (Math.hypot(this.px - pad.x, this.pz - pad.z) < pad.radius && this.elapsed - this.lastBoostPadTime > 1.2) {
        this.lastBoostPadTime = this.elapsed;
        this.vx += nFx * 22;
        this.vz += nFz * 22;
        this.nitro = Math.min(100, this.nitro + 25);
        this.audio.playBoost();
      }
    }

    // Landmark discovery trigger zones
    for (const lm of this.world.landmarks) {
      if (this.discoveredSet.has(lm.id)) continue;
      if (Math.hypot(this.px - lm.x, this.pz - lm.z) < lm.radius) {
        this.discoveredSet.add(lm.id);
        this.score += 250;
        this.audio.playLandmark();
        this.callbacks.onProgressDelta(250, 0, lm.id);
        this.callbacks.onToast({
          id: this.toastCounter++,
          title: `Discovered: ${lm.name}`,
          subtitle: lm.subtitle,
          points: 250,
        });
      }
    }

    // Accumulate distance driven
    const stepKm = Math.hypot(this.px - prevX, this.pz - prevZ) / 1000;
    this.distanceKm += stepKm;

    // Detect drift state for audio + tire smoke
    this.isDrifting = Math.abs(vLat) > 4.2 && speedMag > 8;

    // Particles: tire smoke when drifting, dust when off-road, spark puffs on nitro
    this.particleTimer += dt;
    if (this.particleTimer > 0.045) {
      this.particleTimer = 0;
      if (this.isDrifting || (!rsNow.onRoad && speedMag > 10)) {
        const puffColor = rsNow.onRoad
          ? 0xd4d4d8
          : this.locationId === 'rajasthan'
          ? 0xd6b485
          : 0x9b8f7a;
        const bx = this.px - nFx * 1.45;
        const bz = this.pz - nFz * 1.45;
        this.spawnParticle(bx + nRx * 0.85, this.py + 0.25, bz + nRz * 0.85, puffColor, 0.75, 0.55);
        this.spawnParticle(bx - nRx * 0.85, this.py + 0.25, bz - nRz * 0.85, puffColor, 0.75, 0.55);
      }
    }

    // Update car visual transform & suspension weight transfer
    this.wheelSpin += (this.speed / 0.38) * dt;
    const targetRoll = THREE.MathUtils.clamp(-steerInput * Math.min(1, speedMag / 16) * 0.085, -0.1, 0.1);
    const targetPitch = throttle > 0 ? -0.025 : brake > 0 && this.speed > 2 ? 0.038 : 0;
    this.chassisRoll = THREE.MathUtils.damp(this.chassisRoll, targetRoll, 9, dt);
    this.chassisPitch = THREE.MathUtils.damp(this.chassisPitch, targetPitch, 9, dt);

    this.playerRig.root.position.set(this.px, this.py, this.pz);
    this.playerRig.root.rotation.y = this.heading;
    this.playerRig.bodyTilt.rotation.z = this.chassisRoll;
    this.playerRig.bodyTilt.rotation.x = this.chassisPitch;

    for (const w of this.playerRig.wheels) {
      if (w.front) w.pivot.rotation.y = this.steerAngle;
      w.spin.rotation.x = -this.wheelSpin;
    }

    this.playerRig.brakeLightMat.emissiveIntensity = brake > 0 ? 3.2 : 0.9;
    this.playerRig.flameMeshes.forEach((f) => {
      f.visible = canBoost;
      if (canBoost) {
        f.scale.set(1, 1, 0.85 + Math.random() * 0.65);
      }
    });

    // Audio telemetry
    const kmh = Math.abs(this.speed) * 3.6;
    const gearBand = Math.max(1, Math.min(6, Math.floor(kmh / 42) + 1));
    const rpmRatio = Math.min(1, ((kmh % 42) / 42) * 0.75 + 0.2 + (canBoost ? 0.15 : 0));
    this.audio.updateTelemetry(rpmRatio, throttle, this.isDrifting, canBoost);
    void gearBand;
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particleGroup.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
        continue;
      }
      const progress = 1 - p.life / p.maxLife;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.lookAt(this.camera.position);
      const s = THREE.MathUtils.lerp(p.startScale, p.endScale, progress);
      p.mesh.scale.setScalar(s);
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - progress) * 0.5;
    }
  }

  private updateCamera(dt: number): void {
    const isMenu = this.screenMode !== 'playing' || this.garagePreview || this.cameraMode === 'orbit';
    const fx = -Math.sin(this.heading);
    const fz = -Math.cos(this.heading);

    if (isMenu) {
      this.orbitAngle += dt * 0.34;
      const dist = this.garagePreview ? 7.6 : 9.6;
      const height = this.garagePreview ? 2.6 : 3.3;
      _camGoal.set(
        this.px + Math.sin(this.orbitAngle) * dist,
        this.py + height,
        this.pz + Math.cos(this.orbitAngle) * dist
      );
      _camTarget.set(this.px, this.py + 0.95, this.pz);
      if (!this.cameraInitialized) {
        this.camera.position.copy(_camGoal);
        this.cameraInitialized = true;
      } else {
        this.camera.position.lerp(_camGoal, 1 - Math.exp(-5 * dt));
      }
      this.camera.lookAt(_camTarget);
      this.currentFov = THREE.MathUtils.damp(this.currentFov, 50, 5, dt);
    } else if (this.cameraMode === 'hood') {
      _camGoal.set(this.px + fx * 0.45, this.py + 1.55, this.pz + fz * 0.45);
      _camTarget.set(this.px + fx * 28, this.py + 1.15, this.pz + fz * 28);
      this.camera.position.copy(_camGoal);
      this.camera.lookAt(_camTarget);
      this.currentFov = THREE.MathUtils.damp(this.currentFov, this.isBoosting ? 74 : 64, 7, dt);
    } else {
      const dist = this.cameraMode === 'far' ? 12.2 : 8.8;
      const height = this.cameraMode === 'far' ? 5.2 : 3.6;
      _camGoal.set(this.px - fx * dist, this.py + height, this.pz - fz * dist);
      _camTarget.set(this.px + fx * 8.5, this.py + 1.15, this.pz + fz * 8.5);
      if (!this.cameraInitialized) {
        this.camera.position.copy(_camGoal);
        this.cameraInitialized = true;
      } else {
        const k = 1 - Math.exp(-7.5 * dt);
        this.camera.position.lerp(_camGoal, k);
      }
      this.camera.lookAt(_camTarget);
      const targetFov = 58 + Math.min(10, Math.abs(this.speed) * 0.14) + (this.isBoosting ? 9 : 0);
      this.currentFov = THREE.MathUtils.damp(this.currentFov, targetFov, 6, dt);
    }

    if (Math.abs(this.camera.fov - this.currentFov) > 0.05) {
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }
  }

  private emitHudSnapshot(): void {
    if (!this.world) return;
    const kmh = Math.round(Math.abs(this.speed) * 3.6);
    const gear = kmh < 2 ? 1 : Math.min(6, Math.floor(kmh / 42) + 1);
    const rpmRatio = Math.min(1, ((kmh % 42) / 42) * 0.78 + 0.14 + (this.isBoosting ? 0.12 : 0));
    const rs = this.world.sampleRoad(this.px, this.pz);

    let nearest = '';
    let bestD = Infinity;
    for (const lm of this.world.landmarks) {
      const d = Math.hypot(this.px - lm.x, this.pz - lm.z);
      if (d < bestD) {
        bestD = d;
        nearest = lm.name;
      }
    }

    this.callbacks.onHudUpdate({
      speedKmh: kmh,
      gear,
      rpmRatio,
      nitro: Math.round(this.nitro),
      isBoosting: this.isBoosting,
      isDrifting: this.isDrifting,
      headlightsOn: this.headlightsOn,
      distanceKm: this.distanceKm,
      score: this.score,
      coinsCollected: this.coinsCollected,
      coinsTotal: this.world.coins.length,
      discoveredIds: Array.from(this.discoveredSet),
      landmarksTotal: this.world.landmarks.length,
      nearestLandmark: nearest,
      nearestLandmarkDistM: Math.round(bestD),
      onRoad: rs.onRoad,
      playerX: this.px,
      playerZ: this.pz,
      playerHeading: this.heading,
      trafficPositions: this.traffic.map((t) => ({ x: t.x, z: t.z, heading: t.heading })),
      coinPositions: this.world.coins.map((c) => ({ x: c.x, z: c.z, collected: c.collected })),
      landmarkPositions: this.world.landmarks.map((l) => ({
        id: l.id,
        name: l.name,
        x: l.x,
        z: l.z,
        discovered: this.discoveredSet.has(l.id),
      })),
      roadOutline: this.world.roadOutline,
    });
  }

  public dispose(): void {
    this.disposed = true;
    window.cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.clearTraffic();
    this.world?.dispose();
    this.textures.dispose();
    this.pmremEnvTex.dispose();
    this.particleGeo.dispose();
    this.particleMat.dispose();
    this.audio.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
