import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  dampAngle,
  updateCatPose,
  updateHumanoidPose,
  type ActorAnimState,
  type HumanoidPoseMode,
} from './animation';
import { gameAudio } from './audio';
import {
  buildAizahRig,
  buildAyahRig,
  buildCatRig,
  buildIbuRig,
  buildToyVehicle,
  buildYardCritters,
  type CatRig,
  type CritterBundle,
  type HumanoidRig,
  type VehicleRig,
} from './builders/charactersAndVehicles';
import { buildHouseAndYard, type HouseAndYardBundle } from './builders/houseAndYard';
import {
  DEFAULT_SAVE_DATA,
  HOUSE_BOUNDS,
  HOUSE_FLOOR_Y,
  WORLD_SPOTS,
  YARD_BOUNDS,
  ZONE_LABELS,
} from './config';
import {
  computeSwingSeatWorldPos,
  findPath,
  getGroundHeightAt,
  getZoneAt,
  isInsideHouse,
  isWalkablePoint,
  type Point2D,
} from './pathfinding';
import {
  advanceGameClock,
  checkMotherInvitation,
  computeLightingState,
  computeWallCutaway,
  createManualInvitation,
  isBedtimeHour,
  loadLocalSave,
  resolveAyahRoutine,
  resolveIbuRoutine,
  saveLocalData,
} from './simulation';
import { createProceduralTextures, drawTvScreen, type ProceduralTextureSet } from './textures';
import type {
  ActionOption,
  AizahOutfitId,
  AyahOutfitId,
  CatId,
  CatRoutineState,
  DialogueMessage,
  DoorId,
  GameScreenState,
  GameSettings,
  HudSnapshot,
  IbuOutfitId,
  InteractableType,
  InvitationKind,
  MotherInvitation,
  ParentId,
  PlayerActivity,
  SaveData,
  SelectedTargetInfo,
  VehicleId,
  WeatherType,
} from './types';

// Scratch vectors outside animation loop (zero GC)
const _v3A = new THREE.Vector3();
const _v3B = new THREE.Vector3();
const _ndc = new THREE.Vector2();
const _color = new THREE.Color();

interface PendingInteraction {
  type: InteractableType;
  id: string;
  actionId: string;
  extra?: Record<string, unknown>;
}

export class WorldEngine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: HudSnapshot) => void;

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTextureSet;
  private world: HouseAndYardBundle;

  private sunLight: THREE.DirectionalLight;
  private fillLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private skyDomeMat: THREE.ShaderMaterial;
  private skyDome: THREE.Mesh;
  private rainPoints: THREE.Points;
  private rainPositions: Float32Array;
  private tapRing: THREE.Mesh;
  private tapRingTimer = 0;

  // Actors
  private aizah: HumanoidRig;
  private ayah: HumanoidRig;
  private ibu: HumanoidRig;
  private cats: Record<CatId, CatRig>;
  private vehicles: Record<VehicleId, VehicleRig>;
  private critters: CritterBundle;

  // Game & Simulation state
  private screenState: GameScreenState = 'title';
  private saveData: SaveData;
  private settings: GameSettings;
  private manualAyahOutfit: AyahOutfitId | null = null;
  private manualIbuOutfit: IbuOutfitId | null = null;
  private roofForceHidden = false;
  private roofCurrentlyHidden = false;
  private sceneMode: 'exterior' | 'interior' = 'exterior';
  private sceneTransition: { label: string; sublabel: string } | null = null;
  private transitionTimers: number[] = [];
  private wallScales = { front: 1, back: 1, left: 1, right: 1, interior: 1 };

  // Player state
  private playerPos = new THREE.Vector3(WORLD_SPOTS.spawnAizah.x, 0, WORLD_SPOTS.spawnAizah.z);
  private playerYaw = 0;
  private playerPath: Point2D[] = [];
  private playerActivity: PlayerActivity = 'free';
  private pendingInteraction: PendingInteraction | null = null;
  private carriedCat: CatId | null = null;
  private leadingParent: ParentId | null = null;
  private drivingVehicle: VehicleId | null = null;
  private activityTimer = 0;
  private footstepAccum = 0;
  private privacyMode: 'none' | 'shower' | 'toilet' = 'none';
  private wardrobeOpen: 'none' | 'aizah' | 'ortu' = 'none';
  private cookingMealReady = false;
  private familyDiningActive = false;
  private selectedTarget: SelectedTargetInfo | null = null;
  private activeInvitation: MotherInvitation | null = null;
  private dismissedInvitations = new Set<string>();
  private snoozedInvitations = new Map<string, number>();
  private dialogue: DialogueMessage | null = null;
  private weatherTimer = 180; // natural weather shift interval in real seconds
  private autoBedtimeDayTriggered = -1;

  // Per-actor smooth multi-joint animation state (synced to sculpted non-blobby rigs)
  private aizahAnim: ActorAnimState = { phase: 0, speed: 0, basePelvisY: 0.36 };
  private ayahAnim: ActorAnimState = { phase: 0, speed: 0, basePelvisY: 0.88 };
  private ibuAnim: ActorAnimState = { phase: 0, speed: 0, basePelvisY: 0.8 };
  private catAnim: Record<CatId, { phase: number; speed: number }> = {
    kucing_oren: { phase: 0, speed: 0 },
    kucing_putih: { phase: 1.5, speed: 0 },
  };

  // NPC kinematic states
  private ayahPos = new THREE.Vector3(-1.6, 0, 1.35);
  private ayahYaw = 0;
  private ayahPath: Point2D[] = [];
  private ayahStatus = 'Di rumah';
  private ayahLastTarget = '';

  private ibuPos = new THREE.Vector3(0.45, 0, -1.25);
  private ibuYaw = 0;
  private ibuPath: Point2D[] = [];
  private ibuStatus = 'Di rumah';
  private ibuLastTarget = '';

  private catStates: Record<CatId, CatRoutineState & { pos: THREE.Vector3; yaw: number; path: Point2D[] }>;

  // Camera spherical orbit state (right-half drag controls, cinematic GTA third-person framing)
  private camYaw = 0.25;
  private camPitch = 0.44; // clamped 0.24 .. 1.18 rad
  private camDist = 6.8;
  private camTarget = new THREE.Vector3(0, 0.85, 2.2);
  private titleAngle = 0;
  private lastPlayerSpeed = 0;

  // Pointer & keyboard input
  private raycaster = new THREE.Raycaster();
  private activePointerId: number | null = null;
  private pointerDownX = 0;
  private pointerDownY = 0;
  private pointerLastX = 0;
  private pointerLastY = 0;
  private isDraggingCamera = false;
  private pointerStartedOnRightHalf = false;
  private keysPressed = new Set<string>();

  // Loop & throttling
  private frameId = 0;
  private disposed = false;
  private lastFrameMs = 0;
  private elapsedSec = 0;
  private tvRedrawAccum = 0;
  private hudEmitAccum = 0;
  private saveAccum = 0;
  private resizeObserver: ResizeObserver | null = null;

  constructor(container: HTMLElement, onHudUpdate: (snapshot: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;

    this.saveData = loadLocalSave();
    this.settings = this.saveData.settings;
    gameAudio.updateSettings(this.settings.audio);
    gameAudio.setWeather(this.saveData.weather);

    // Detect software WebGL cleanly without touching user agent
    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x8bc5ef);
    this.scene.fog = new THREE.Fog(0xb9dcf4, 28, 84);

    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(44, w / h, 0.15, 165);
    this.renderer.setSize(w, h, false);

    // Mandatory studio environment map on every device (gives clearcoat cars & glass crisp reflections)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.62;
    pmrem.dispose();

    // Procedural GTA 5/6-style atmospheric sky dome (Rayleigh gradient + Mie sun halo + animated clouds + night stars)
    this.skyDomeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTopColor: { value: new THREE.Color(0x2d74c4) },
        uHorizonColor: { value: new THREE.Color(0xc2e2f7) },
        uSunColor: { value: new THREE.Color(0xfff1cf) },
        uSunDir: { value: new THREE.Vector3(0.5, 0.65, 0.5).normalize() },
        uCloudColor: { value: new THREE.Color(0xffffff) },
        uCloudDensity: { value: 0.42 },
        uStarIntensity: { value: 0.0 },
        uTime: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uTopColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uSunColor;
        uniform vec3 uSunDir;
        uniform vec3 uCloudColor;
        uniform float uCloudDensity;
        uniform float uStarIntensity;
        uniform float uTime;
        varying vec3 vWorldDir;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        float noise2(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = hash21(i);
          float b = hash21(i + vec2(1.0, 0.0));
          float c = hash21(i + vec2(0.0, 1.0));
          float d = hash21(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }

        float fbm(vec2 p) {
          float v = 0.0;
          float amp = 0.5;
          for (int i = 0; i < 4; i++) {
            v += amp * noise2(p);
            p = p * 2.03 + vec2(17.1, 31.7);
            amp *= 0.5;
          }
          return v;
        }

        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = clamp(dir.y, 0.0, 1.0);
          // Rayleigh sky gradient
          vec3 col = mix(uHorizonColor, uTopColor, pow(h, 0.52));

          // Mie solar disc + golden atmospheric scattering halo
          float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
          float sunHalo = pow(sunDot, 10.0) * 0.42 + pow(sunDot, 96.0) * 0.85;
          float sunDisc = smoothstep(0.9982, 0.9994, sunDot) * 1.4;
          col += uSunColor * (sunHalo + sunDisc) * smoothstep(-0.08, 0.14, uSunDir.y);

          // Procedural drifting volumetric-style clouds above horizon
          if (dir.y > 0.02) {
            vec2 uv = dir.xz / (dir.y + 0.16) * 0.95 + vec2(uTime * 0.014, uTime * 0.006);
            float n = fbm(uv);
            float thresh = mix(0.66, 0.34, clamp(uCloudDensity, 0.0, 1.0));
            float cloud = smoothstep(thresh, thresh + 0.28, n) * smoothstep(0.02, 0.24, dir.y);
            // Warm sunlit rim on clouds near sun
            vec3 litCloud = mix(uCloudColor, uSunColor, pow(sunDot, 3.0) * 0.35);
            col = mix(col, litCloud, cloud * 0.78);
          }

          // Crisp starfield at night
          if (uStarIntensity > 0.01 && dir.y > 0.08) {
            vec2 starUv = floor(dir.xz / (dir.y + 0.35) * 140.0);
            float star = step(0.994, hash21(starUv)) * smoothstep(0.08, 0.35, dir.y);
            col += vec3(0.9, 0.95, 1.0) * star * uStarIntensity;
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(96, 32, 20), this.skyDomeMat);
    this.scene.add(this.skyDome);

    // Realistic 3-point outdoor lighting rig (warm sun key + cool hemisphere + atmospheric sky bounce fill)
    this.hemiLight = new THREE.HemisphereLight(0xc2e2ff, 0x4b5c34, 0.56);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff0d0, 1.25);
    this.sunLight.position.set(11, 16, 10);
    this.sunLight.castShadow = !this.isSoftwareGl;
    if (!this.isSoftwareGl) {
      this.sunLight.shadow.mapSize.set(2048, 2048);
      this.sunLight.shadow.camera.near = 2;
      this.sunLight.shadow.camera.far = 52;
      const d = 18;
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
      this.sunLight.shadow.bias = -0.0004;
      this.sunLight.shadow.normalBias = 0.022;
    }
    this.scene.add(this.sunLight);

    // Subtle opposite-side cool atmospheric bounce fill (unshadowed, keeps shaded stucco & faces rich)
    this.fillLight = new THREE.DirectionalLight(0x9ec5ff, 0.32);
    this.fillLight.position.set(-12, 9, -11);
    this.scene.add(this.fillLight);

    // Procedural PBR textures
    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());

    // Build 6x10m House & Front Yard
    this.world = buildHouseAndYard(this.textures, this.isSoftwareGl);
    this.scene.add(this.world.root);

    // Sync saved door open states
    for (const [id, open] of Object.entries(this.saveData.doorsOpen) as Array<[DoorId, boolean]>) {
      const rig = this.world.doors[id];
      if (rig) {
        rig.targetOpen = open;
        rig.currentFactor = open ? 1 : 0;
        rig.pivots.forEach((p) => {
          p.pivot.rotation.y = open ? p.openAngle : 0;
        });
      }
    }

    // Build Characters & Vehicles (all spawned flush on exact surface height!)
    this.aizah = buildAizahRig(this.textures, this.isSoftwareGl);
    this.aizah.applyOutfit(this.saveData.aizahOutfit);
    this.aizah.root.position.set(
      this.playerPos.x,
      getGroundHeightAt(this.playerPos.x, this.playerPos.z),
      this.playerPos.z,
    );
    this.scene.add(this.aizah.root);

    this.ayah = buildAyahRig(this.textures, this.isSoftwareGl);
    this.ayah.applyOutfit(this.saveData.ayahOutfit);
    this.ayah.root.position.set(
      this.ayahPos.x,
      getGroundHeightAt(this.ayahPos.x, this.ayahPos.z),
      this.ayahPos.z,
    );
    this.scene.add(this.ayah.root);
    this.world.interactableMeshes.push(this.ayah.hitbox);

    this.ibu = buildIbuRig(this.textures, this.isSoftwareGl);
    this.ibu.applyOutfit(this.saveData.ibuOutfit);
    this.ibu.root.position.set(
      this.ibuPos.x,
      getGroundHeightAt(this.ibuPos.x, this.ibuPos.z),
      this.ibuPos.z,
    );
    this.scene.add(this.ibu.root);
    this.world.interactableMeshes.push(this.ibu.hitbox);

    const catOren = buildCatRig('kucing_oren', this.textures, this.isSoftwareGl);
    catOren.root.position.set(2.35, getGroundHeightAt(2.35, 2.35), 2.35);
    const catPutih = buildCatRig('kucing_putih', this.textures, this.isSoftwareGl);
    catPutih.root.position.set(4.55, getGroundHeightAt(4.55, -1.3), -1.3);
    this.cats = { kucing_oren: catOren, kucing_putih: catPutih };
    this.scene.add(catOren.root, catPutih.root);
    this.world.interactableMeshes.push(catOren.hitbox, catPutih.hitbox);

    this.catStates = {
      kucing_oren: {
        id: 'kucing_oren',
        name: 'Kucing Oren',
        activity: 'playing_critter',
        targetX: 2.3,
        targetZ: 4.4,
        timer: 6,
        pos: catOren.root.position.clone(),
        yaw: 0.4,
        path: [],
      },
      kucing_putih: {
        id: 'kucing_putih',
        name: 'Kucing Putih',
        activity: 'sleeping_tree',
        targetX: 4.55,
        targetZ: -1.3,
        timer: 9,
        pos: catPutih.root.position.clone(),
        yaw: -0.6,
        path: [],
      },
    };

    const policeCar = buildToyVehicle('mobil_polisi', this.textures, this.isSoftwareGl);
    policeCar.root.position.set(WORLD_SPOTS.policeCarStart.x, 0, WORLD_SPOTS.policeCarStart.z);
    policeCar.root.rotation.y = 0.45;
    const ambulance = buildToyVehicle('mobil_ambulans', this.textures, this.isSoftwareGl);
    ambulance.root.position.set(WORLD_SPOTS.ambulanceStart.x, 0, WORLD_SPOTS.ambulanceStart.z);
    ambulance.root.rotation.y = 0.72;
    this.vehicles = { mobil_polisi: policeCar, mobil_ambulans: ambulance };
    this.scene.add(policeCar.root, ambulance.root);
    this.world.interactableMeshes.push(policeCar.hitbox, ambulance.hitbox);

    // Yard Critters (butterfly + green frog)
    this.critters = buildYardCritters();
    this.scene.add(this.critters.butterfly, this.critters.frog);

    // Tap destination floor indicator ring
    const ringGeo = new THREE.RingGeometry(0.18, 0.28, 24);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffd166,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    this.tapRing = new THREE.Mesh(ringGeo, ringMat);
    this.tapRing.rotation.x = -Math.PI / 2;
    this.tapRing.position.set(0, 0.095, 2.5);
    this.scene.add(this.tapRing);

    // Rain particle system (320 crisp drops)
    const rainCount = 320;
    this.rainPositions = new Float32Array(rainCount * 3);
    for (let i = 0; i < rainCount; i++) {
      this.rainPositions[i * 3] = (Math.random() - 0.5) * 18;
      this.rainPositions[i * 3 + 1] = Math.random() * 11;
      this.rainPositions[i * 3 + 2] = (Math.random() - 0.5) * 22;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    const rainMat = new THREE.PointsMaterial({
      color: 0xd6ecff,
      size: 0.12,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    this.rainPoints = new THREE.Points(rainGeo, rainMat);
    this.rainPoints.visible = this.saveData.weather === 'hujan';
    this.scene.add(this.rainPoints);

    // Pre-warm shaders on real GPUs
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.applyLighting();
    this.bindInputEvents();
    this.updateCamera(0.016);
    this.renderer.render(this.scene, this.camera);
    this.emitHud();

    this.lastFrameMs = performance.now();
    this.scheduleNextFrame();
  }

  // =========================================================================
  // PUBLIC API FOR REACT SHELL
  // =========================================================================

  public setScreenState(next: GameScreenState): void {
    const prev = this.screenState;
    this.screenState = next;
    gameAudio.setPaused(next === 'paused');
    if (next === 'title') {
      this.clearTransitionTimers();
      this.sceneTransition = null;
      this.privacyMode = 'none';
      this.wardrobeOpen = 'none';
      this.selectedTarget = null;
      this.exitVehicleIfDriving();
      this.stopCurrentActivity();
      this.playerPath = [];
      this.pendingInteraction = null;
      this.playerPos.set(0, 0, 2.8);
      this.playerYaw = 0;
      this.aizah.root.position.set(0, getGroundHeightAt(0, 2.8), 2.8);
      this.aizah.root.rotation.y = 0;
      this.aizah.bodyGroup.rotation.set(0, 0, 0);
      this.aizah.pelvis.position.set(0, this.aizahAnim.basePelvisY, 0);
      this.applySceneModeImmediate('exterior');
    } else if (next === 'playing') {
      this.keysPressed.clear();
      this.isDraggingCamera = false;
      if (this.playerActivity === 'sleeping_aizah' || this.playerActivity === 'sleeping_ortu') {
        this.camTarget.set(0.0, 0.72, -8.45);
      } else {
        this.camTarget.set(this.playerPos.x, 0.85, this.playerPos.z);
      }
      if (prev === 'title') {
        const horiz = Math.cos(this.camPitch) * this.camDist;
        this.camera.position.set(
          this.camTarget.x + Math.sin(this.camYaw) * horiz,
          Math.max(1.25, this.camTarget.y + Math.sin(this.camPitch) * this.camDist),
          this.camTarget.z + Math.cos(this.camYaw) * horiz,
        );
        this.camera.lookAt(this.camTarget);
        this.renderer.render(this.scene, this.camera);
      }
    }
    this.emitHud();
  }

  public enterHousePage(): void {
    if (this.sceneMode === 'interior' || this.sceneTransition) return;
    this.startSceneTransition('interior', true);
  }

  public exitHousePage(): void {
    if (this.sceneMode === 'exterior' || this.sceneTransition) return;
    this.startSceneTransition('exterior', true);
  }

  public toggleScenePage(): void {
    if (this.sceneTransition) return;
    if (this.sceneMode === 'interior') {
      this.exitHousePage();
    } else {
      this.enterHousePage();
    }
  }

  public getSettings(): GameSettings {
    return this.settings;
  }

  public updateSettings(next: GameSettings): void {
    this.settings = next;
    this.saveData.settings = next;
    gameAudio.updateSettings(next.audio);
    saveLocalData(this.saveData);
    this.emitHud();
  }

  public setWeather(weather: WeatherType): void {
    this.saveData.weather = weather;
    this.rainPoints.visible = weather === 'hujan' && this.sceneMode === 'exterior';
    gameAudio.setWeather(weather);
    this.applyLighting();
    if (weather === 'hujan') {
      this.showDialogue('Ibu', 'Wah, mulai turun hujan! Ayo berteduh di dalam rumah ya, Aizah.');
    }
    saveLocalData(this.saveData);
    this.emitHud();
  }

  public setGameTimeMinutes(minutes: number): void {
    this.saveData.gameMinutes = ((minutes % 1440) + 1440) % 1440;
    if (isBedtimeHour(this.saveData.gameMinutes)) {
      this.autoBedtimeDayTriggered = -1;
      if (this.screenState === 'playing' || this.screenState === 'paused') {
        this.triggerAutomaticBedtime(true);
      }
    } else {
      if (this.playerActivity === 'sleeping_aizah' || this.playerActivity === 'sleeping_ortu') {
        this.stopCurrentActivity();
      }
    }
    this.applyLighting();
    saveLocalData(this.saveData);
    this.emitHud();
  }

  public toggleRoofCutaway(): void {
    this.roofForceHidden = !this.roofForceHidden;
    this.updateRoofVisibility();
    gameAudio.playSfx('tap');
    this.emitHud();
  }

  public resetCamera(): void {
    if (this.sceneMode === 'interior') {
      this.camYaw = 0.46;
      this.camPitch = 0.62;
      this.camDist = 6.4;
    } else {
      this.camYaw = 0.22;
      this.camPitch = 0.44;
      this.camDist = 6.8;
    }
    gameAudio.playSfx('tap');
  }

  public triggerTestInvitation(kind: InvitationKind): void {
    this.activeInvitation = createManualInvitation(kind, this.saveData.dayNumber);
    this.showDialogue('Ibu', this.activeInvitation.message);
    this.emitHud();
  }

  public respondInvitation(choice: 'accept' | 'snooze' | 'decline'): void {
    const inv = this.activeInvitation;
    if (!inv) return;
    this.activeInvitation = null;
    if (choice === 'accept') {
      this.showDialogue('Aizah', 'Iya Bu, Aizah datang!');
      this.exitVehicleIfDriving();
      this.stopCurrentActivity();
      this.ensureDoorOpenForDestination(inv.targetX, inv.targetZ);
      this.navigatePlayerTo(inv.targetX, inv.targetZ, {
        type: inv.kind === 'makan' ? 'dining_tv' : inv.kind === 'mandi' ? 'shower' : 'bed_aizah',
        id: inv.targetAction,
        actionId: inv.targetAction,
      });
      this.dismissedInvitations.add(inv.id);
    } else if (choice === 'snooze') {
      const absNow = this.saveData.dayNumber * 1440 + this.saveData.gameMinutes;
      this.snoozedInvitations.set(inv.id, absNow + 25);
      this.showDialogue('Aizah', 'Sebentar lagi ya Bu, Aizah masih mau main!');
    } else {
      this.dismissedInvitations.add(inv.id);
      this.showDialogue('Ibu', 'Baik sayang, nanti bilang Ibu kalau sudah siap ya.');
    }
    this.emitHud();
  }

  public closeSelection(): void {
    this.selectedTarget = null;
    this.emitHud();
  }

  public closeWardrobe(): void {
    this.wardrobeOpen = 'none';
    this.emitHud();
  }

  public setAizahOutfit(outfit: AizahOutfitId): void {
    this.saveData.aizahOutfit = outfit;
    this.aizah.applyOutfit(outfit);
    gameAudio.playSfx('outfit');
    const name = outfit === 'princess' ? 'gaun princess pink' : outfit === 'pyjama' ? 'piyama pink' : 'baju main';
    this.showDialogue('Aizah', `Yeay! Aizah pakai ${name}!`);
    saveLocalData(this.saveData);
    this.emitHud();
  }

  public setAyahOutfit(outfit: AyahOutfitId): void {
    this.manualAyahOutfit = outfit;
    this.saveData.ayahOutfit = outfit;
    this.ayah.applyOutfit(outfit);
    gameAudio.playSfx('outfit');
    this.showDialogue('Ayah', 'Wah, rapi sekali! Terima kasih sudah pilihkan baju Ayah, Aizah.');
    saveLocalData(this.saveData);
    this.emitHud();
  }

  public setIbuOutfit(outfit: IbuOutfitId): void {
    this.manualIbuOutfit = outfit;
    this.saveData.ibuOutfit = outfit;
    this.ibu.applyOutfit(outfit);
    gameAudio.playSfx('outfit');
    this.showDialogue('Ibu', 'Cantik sekali pilihan Aizah, terima kasih ya sayang!');
    saveLocalData(this.saveData);
    this.emitHud();
  }

  public releaseCarriedCat(): void {
    if (!this.carriedCat) return;
    const catId = this.carriedCat;
    const catState = this.catStates[catId];
    const catRig = this.cats[catId];
    this.carriedCat = null;
    const rx = this.playerPos.x + Math.sin(this.playerYaw) * 0.6;
    const rz = this.playerPos.z + Math.cos(this.playerYaw) * 0.6;
    catRig.root.position.set(rx, getGroundHeightAt(rx, rz), rz);
    catState.pos.set(rx, 0, rz);
    catState.activity = 'running';
    catState.timer = 2;
    gameAudio.playSfx('cat_meow');
    this.showDialogue('Aizah', `Main lagi ya, ${catRig.name}!`);
    this.emitHud();
  }

  public releaseLeadingParent(): void {
    if (!this.leadingParent) return;
    const who = this.leadingParent === 'ayah' ? 'Ayah' : 'Ibu';
    this.leadingParent = null;
    this.showDialogue(who, 'Seru sekali main bareng Aizah! Panggil lagi kalau mau main ya.');
    this.emitHud();
  }

  public exitVehicleIfDriving(): void {
    if (!this.drivingVehicle) return;
    const vId = this.drivingVehicle;
    const vRig = this.vehicles[vId];
    this.drivingVehicle = null;
    this.playerActivity = 'free';
    this.playerPath = [];
    const candidates: Array<[number, number]> = [
      [vRig.root.position.x + 0.85, vRig.root.position.z],
      [vRig.root.position.x - 0.85, vRig.root.position.z],
      [vRig.root.position.x, vRig.root.position.z + 0.85],
      [vRig.root.position.x, vRig.root.position.z - 0.85],
    ];
    let ex = THREE.MathUtils.clamp(vRig.root.position.x, YARD_BOUNDS.minX + 0.5, YARD_BOUNDS.maxX - 0.5);
    let ez = THREE.MathUtils.clamp(vRig.root.position.z, YARD_BOUNDS.minZ + 0.5, YARD_BOUNDS.maxZ - 0.5);
    for (const [cx, cz] of candidates) {
      if (isWalkablePoint(cx, cz, this.saveData.doorsOpen, { outdoorOnly: true })) {
        ex = cx;
        ez = cz;
        break;
      }
    }
    this.playerPos.set(ex, 0, ez);
    this.aizah.root.position.set(ex, getGroundHeightAt(ex, ez), ez);
    this.aizah.bodyGroup.rotation.set(0, 0, 0);
    this.aizah.pelvis.position.set(0, this.aizahAnim.basePelvisY, 0);
    vRig.sirenLeft.emissiveIntensity = 0.25;
    vRig.sirenRight.emissiveIntensity = 0.25;
    gameAudio.playSfx('tap');
    this.showDialogue('Aizah', 'Aizah turun dari mobil dulu ya!');
    this.emitHud();
  }

  public stopCurrentActivity(): void {
    if (
      this.playerActivity === 'watching_tv' ||
      this.playerActivity === 'eating_tv' ||
      this.playerActivity === 'swinging' ||
      this.playerActivity === 'sleeping_aizah' ||
      this.playerActivity === 'sleeping_ortu'
    ) {
      const wasSleepingAizah = this.playerActivity === 'sleeping_aizah';
      const wasSleepingOrtu = this.playerActivity === 'sleeping_ortu';
      const wasSwinging = this.playerActivity === 'swinging';
      this.playerActivity = 'free';
      this.activityTimer = 0;
      this.familyDiningActive = false;
      if (wasSleepingAizah) {
        this.playerPos.set(WORLD_SPOTS.aizahBed.x, 0, WORLD_SPOTS.aizahBed.z);
      } else if (wasSleepingOrtu) {
        this.playerPos.set(WORLD_SPOTS.ortuBed.x, 0, WORLD_SPOTS.ortuBed.z);
      } else if (wasSwinging) {
        this.playerPos.set(4.95, 0, 4.18);
        this.playerYaw = 0;
      }
      const gy = getGroundHeightAt(this.playerPos.x, this.playerPos.z);
      this.aizah.root.position.set(this.playerPos.x, gy, this.playerPos.z);
      this.aizah.bodyGroup.rotation.set(0, 0, 0);
      this.aizah.bodyGroup.position.set(0, 0, 0);
      this.aizah.pelvis.position.set(0, this.aizahAnim.basePelvisY, 0);
      this.world.swingPivot.rotation.x = 0;
      this.emitHud();
    }
  }

  /**
   * Execute an action chosen from the contextual bottom dock.
   */
  public executeAction(actionId: string): void {
    if (this.sceneTransition || this.privacyMode !== 'none') return;
    const sel = this.selectedTarget;
    this.selectedTarget = null;
    gameAudio.playSfx('tap');

    if (actionId === 'stand_up' || actionId === 'stop_swing') {
      this.stopCurrentActivity();
      return;
    }
    if (actionId === 'exit_vehicle') {
      this.exitVehicleIfDriving();
      return;
    }
    if (actionId === 'release_cat') {
      this.releaseCarriedCat();
      return;
    }
    if (actionId === 'release_parent') {
      this.releaseLeadingParent();
      return;
    }

    if (!sel) return;

    // Immediate non-walk actions
    if (actionId === 'toggle_tv_power') {
      this.saveData.tvOn = !this.saveData.tvOn;
      drawTvScreen(this.textures.tvCanvas, this.saveData.tvOn, this.saveData.tvChannel, this.elapsedSec);
      this.textures.tvTexture.needsUpdate = true;
      this.world.tvScreenMaterial.emissiveIntensity = this.saveData.tvOn ? 0.65 : 0.0;
      gameAudio.playSfx('tv');
      this.showDialogue('Aizah', this.saveData.tvOn ? 'TV-nya sudah nyala!' : 'TV-nya Aizah matikan dulu.');
      saveLocalData(this.saveData);
      this.emitHud();
      return;
    }

    if (actionId === 'next_tv_channel') {
      this.saveData.tvOn = true;
      this.saveData.tvChannel = (this.saveData.tvChannel + 1) % 3;
      drawTvScreen(this.textures.tvCanvas, true, this.saveData.tvChannel, this.elapsedSec);
      this.textures.tvTexture.needsUpdate = true;
      this.world.tvScreenMaterial.emissiveIntensity = 0.65;
      gameAudio.playSfx('tv');
      this.showDialogue('Aizah', 'Ganti acara TV yang seru!');
      this.emitHud();
      return;
    }

    if (actionId === 'enter_house') {
      this.enterHousePage();
      return;
    }

    if (actionId === 'exit_house') {
      this.exitHousePage();
      return;
    }

    if (actionId === 'toggle_door' && sel.type === 'door') {
      this.toggleDoor(sel.id as DoorId);
      return;
    }

    // Actions requiring Aizah to walk/drive near the target first
    this.exitVehicleIfDriving();
    this.stopCurrentActivity();

    switch (actionId) {
      case 'eat_and_watch_tv':
        this.ensureDoorOpenForDestination(WORLD_SPOTS.livingRoomDining.x, WORLD_SPOTS.livingRoomDining.z);
        this.navigatePlayerTo(WORLD_SPOTS.livingRoomDining.x, WORLD_SPOTS.livingRoomDining.z, {
          type: 'dining_tv',
          id: sel.id,
          actionId,
        });
        break;
      case 'watch_tv':
        this.ensureDoorOpenForDestination(WORLD_SPOTS.livingRoomWatchTv.x, WORLD_SPOTS.livingRoomWatchTv.z);
        this.navigatePlayerTo(WORLD_SPOTS.livingRoomWatchTv.x, WORLD_SPOTS.livingRoomWatchTv.z, {
          type: 'tv',
          id: sel.id,
          actionId,
        });
        break;
      case 'sleep_aizah':
      case 'sleep_aizah_morning':
        this.ensureDoorOpenForDestination(WORLD_SPOTS.aizahBed.x, WORLD_SPOTS.aizahBed.z);
        this.navigatePlayerTo(WORLD_SPOTS.aizahBed.x, WORLD_SPOTS.aizahBed.z, {
          type: 'bed_aizah',
          id: sel.id,
          actionId,
        });
        break;
      case 'sleep_ortu':
      case 'sleep_ortu_morning':
        this.ensureDoorOpenForDestination(WORLD_SPOTS.ortuBed.x, WORLD_SPOTS.ortuBed.z);
        this.navigatePlayerTo(WORLD_SPOTS.ortuBed.x, WORLD_SPOTS.ortuBed.z, {
          type: 'bed_ortu',
          id: sel.id,
          actionId,
        });
        break;
      case 'call_cats_to_house':
      case 'cats_sleep_house': {
        const isIndoorHouse = sel.id === 'rumah_kucing_dalam';
        const anchor = isIndoorHouse ? WORLD_SPOTS.catHouseIndoor : WORLD_SPOTS.catHouseOutdoor;
        const catIds: CatId[] = ['kucing_oren', 'kucing_putih'];
        catIds.forEach((cid, idx) => {
          if (this.carriedCat === cid) this.releaseCarriedCat();
          const st = this.catStates[cid];
          st.activity = 'sleeping_cat_house';
          st.timer = 24;
          const ox = isIndoorHouse ? -0.05 : idx === 0 ? -0.1 : 0.1;
          const oz = isIndoorHouse ? (idx === 0 ? -0.1 : 0.1) : -0.04;
          st.targetX = anchor.x + ox;
          st.targetZ = anchor.z + oz;
          st.path = findPath({ x: st.pos.x, z: st.pos.z }, { x: st.targetX, z: st.targetZ }, this.saveData.doorsOpen, {
            ignoreDoors: true,
          }).points;
        });
        gameAudio.playSfx('cat_meow');
        this.showDialogue(
          'Aizah',
          actionId === 'cats_sleep_house'
            ? 'Pus... pus... ayo bobo di rumah kucing yang hangat ya!'
            : 'Pus... pus... sini main ke rumah kucing!',
        );
        break;
      }
      case 'cook':
      case 'eat_meal':
        this.ensureDoorOpenForDestination(WORLD_SPOTS.kitchenStove.x, WORLD_SPOTS.kitchenStove.z);
        this.navigatePlayerTo(WORLD_SPOTS.kitchenStove.x, WORLD_SPOTS.kitchenStove.z, {
          type: 'stove',
          id: sel.id,
          actionId,
        });
        break;
      case 'shower':
        this.ensureDoorOpenForDestination(WORLD_SPOTS.bathroomShower.x, WORLD_SPOTS.bathroomShower.z);
        this.navigatePlayerTo(WORLD_SPOTS.bathroomShower.x, WORLD_SPOTS.bathroomShower.z, {
          type: 'shower',
          id: sel.id,
          actionId,
        });
        break;
      case 'toilet':
        this.ensureDoorOpenForDestination(WORLD_SPOTS.bathroomToilet.x, WORLD_SPOTS.bathroomToilet.z);
        this.navigatePlayerTo(WORLD_SPOTS.bathroomToilet.x, WORLD_SPOTS.bathroomToilet.z, {
          type: 'toilet',
          id: sel.id,
          actionId,
        });
        break;
      case 'open_wardrobe_aizah':
        this.ensureDoorOpenForDestination(WORLD_SPOTS.aizahWardrobe.x, WORLD_SPOTS.aizahWardrobe.z);
        this.navigatePlayerTo(-0.9, -8.65, { type: 'wardrobe_aizah', id: sel.id, actionId });
        break;
      case 'open_wardrobe_ortu':
        this.ensureDoorOpenForDestination(WORLD_SPOTS.ortuWardrobe.x, WORLD_SPOTS.ortuWardrobe.z);
        this.navigatePlayerTo(0.9, -8.65, { type: 'wardrobe_ortu', id: sel.id, actionId });
        break;
      case 'play_slide':
        this.ensureDoorOpenForDestination(WORLD_SPOTS.playgroundSlide.x, WORLD_SPOTS.playgroundSlide.z);
        this.navigatePlayerTo(2.45, 3.25, { type: 'slide', id: sel.id, actionId });
        break;
      case 'play_swing':
        this.ensureDoorOpenForDestination(WORLD_SPOTS.playgroundSwing.x, WORLD_SPOTS.playgroundSwing.z);
        this.navigatePlayerTo(4.95, 3.65, { type: 'swing', id: sel.id, actionId });
        break;
      case 'drive_vehicle': {
        const vId = sel.id as VehicleId;
        const vRig = this.vehicles[vId];
        this.ensureDoorOpenForDestination(vRig.root.position.x, vRig.root.position.z);
        this.navigatePlayerTo(vRig.root.position.x + 0.65, vRig.root.position.z, {
          type: 'vehicle',
          id: vId,
          actionId,
        });
        break;
      }
      case 'play_cat':
      case 'carry_cat': {
        const cId = sel.id as CatId;
        const cPos = this.catStates[cId].pos;
        this.ensureDoorOpenForDestination(cPos.x, cPos.z);
        this.navigatePlayerTo(cPos.x, cPos.z, { type: 'cat', id: cId, actionId });
        break;
      }
      case 'greet_parent':
      case 'lead_parent': {
        const pId: ParentId = sel.id === 'npc_ayah' ? 'ayah' : 'ibu';
        const pPos = pId === 'ayah' ? this.ayahPos : this.ibuPos;
        this.ensureDoorOpenForDestination(pPos.x, pPos.z);
        this.navigatePlayerTo(pPos.x, pPos.z, { type: 'parent', id: pId, actionId });
        break;
      }
    }
    this.emitHud();
  }

  // =========================================================================
  // SCENE PAGE SWITCHING (INTERIOR / EXTERIOR) & 360° WALL CUTAWAY
  // =========================================================================

  private clearTransitionTimers(): void {
    for (const id of this.transitionTimers) {
      window.clearTimeout(id);
    }
    this.transitionTimers = [];
  }

  private startSceneTransition(targetMode: 'exterior' | 'interior', teleportToEntry: boolean): void {
    this.clearTransitionTimers();
    this.selectedTarget = null;
    this.keysPressed.clear();
    gameAudio.playDoor(targetMode === 'interior');

    this.sceneTransition =
      targetMode === 'interior'
        ? { label: 'Ruang Dalam Rumah Aizah', sublabel: 'Memasuki rumah keluarga...' }
        : { label: 'Halaman Depan Rumah Aizah', sublabel: 'Keluar ke taman bermain...' };
    this.emitHud();

    const swapTimer = window.setTimeout(() => {
      if (this.disposed) return;

      if (teleportToEntry) {
        this.exitVehicleIfDriving();
        this.stopCurrentActivity();
        this.playerPath = [];
        this.pendingInteraction = null;

        if (!this.saveData.doorsOpen.pintu_depan) {
          const frontRig = this.world.doors.pintu_depan;
          if (frontRig) {
            frontRig.targetOpen = true;
            frontRig.currentFactor = 1;
            frontRig.pivots.forEach((p) => {
              p.pivot.rotation.y = p.openAngle;
            });
          }
          this.saveData.doorsOpen.pintu_depan = true;
        }

        if (targetMode === 'interior') {
          this.playerPos.set(0.85, 0, -1.25);
          this.playerYaw = Math.PI;
          this.aizah.root.position.set(0.85, HOUSE_FLOOR_Y, -1.25);
          this.aizah.root.rotation.y = this.playerYaw;
          if (this.leadingParent === 'ayah') {
            this.ayahPos.set(1.45, 0, -1.25);
            this.ayah.root.position.set(1.45, HOUSE_FLOOR_Y, -1.25);
          } else if (this.leadingParent === 'ibu') {
            this.ibuPos.set(1.45, 0, -1.25);
            this.ibu.root.position.set(1.45, HOUSE_FLOOR_Y, -1.25);
          }
        } else {
          this.playerPos.set(0, 0, 1.95);
          this.playerYaw = 0;
          const gy = getGroundHeightAt(0, 1.95);
          this.aizah.root.position.set(0, gy, 1.95);
          this.aizah.root.rotation.y = this.playerYaw;
          if (this.leadingParent === 'ayah') {
            this.ayahPos.set(0.72, 0, 1.95);
            this.ayah.root.position.set(0.72, getGroundHeightAt(0.72, 1.95), 1.95);
          } else if (this.leadingParent === 'ibu') {
            this.ibuPos.set(0.72, 0, 1.95);
            this.ibu.root.position.set(0.72, getGroundHeightAt(0.72, 1.95), 1.95);
          }
        }
      }

      this.applySceneModeImmediate(targetMode);

      const finishTimer = window.setTimeout(() => {
        if (this.disposed) return;
        this.sceneTransition = null;
        this.emitHud();
      }, 260);
      this.transitionTimers.push(finishTimer);
    }, 180);
    this.transitionTimers.push(swapTimer);
  }

  private applySceneModeImmediate(mode: 'exterior' | 'interior'): void {
    this.sceneMode = mode;
    const isInterior = mode === 'interior';

    // Hide the entire exterior world in Interior Mode so entering the house feels like a dedicated interior page
    this.world.exteriorGroup.visible = !isInterior;
    this.skyDome.visible = !isInterior;
    this.vehicles.mobil_polisi.root.visible = !isInterior;
    this.vehicles.mobil_ambulans.root.visible = !isInterior;
    this.critters.butterfly.visible = !isInterior;
    this.critters.frog.visible = !isInterior;
    this.rainPoints.visible = !isInterior && this.saveData.weather === 'hujan';

    // Snap camera immediately to an unobstructed framing for the new scene page
    if (isInterior) {
      this.camYaw = 0.46;
      this.camPitch = 0.62;
      this.camDist = 6.4;
      this.camTarget.set(this.playerPos.x, 0.78, Math.min(-1.35, this.playerPos.z));
    } else {
      this.camYaw = 0.22;
      this.camPitch = 0.44;
      this.camDist = 6.8;
      this.camTarget.set(this.playerPos.x, 0.85, this.playerPos.z);
    }

    const horiz = Math.cos(this.camPitch) * this.camDist;
    this.camera.position.set(
      this.camTarget.x + Math.sin(this.camYaw) * horiz,
      Math.max(1.25, this.camTarget.y + Math.sin(this.camPitch) * this.camDist),
      this.camTarget.z + Math.cos(this.camYaw) * horiz,
    );
    this.camera.lookAt(this.camTarget);

    this.updateRoofVisibility();
    this.updateWallCutaway(0.016, true);
    this.applyLighting();
    this.renderer.render(this.scene, this.camera);
    this.emitHud();
  }

  private updateWallCutaway(dt: number, instant = false): void {
    const target = computeWallCutaway(
      this.camera.position.x,
      this.camera.position.z,
      this.camTarget.x,
      this.camTarget.z,
      this.sceneMode === 'interior',
    );
    const keys: Array<keyof typeof target> = ['front', 'back', 'left', 'right', 'interior'];
    for (const k of keys) {
      const nextVal = instant
        ? target[k]
        : THREE.MathUtils.damp(this.wallScales[k], target[k], 14, dt);
      this.wallScales[k] = nextVal;
      const group = this.world.wallGroups[k];
      group.scale.y = nextVal;
      const showAttachments = nextVal > 0.42;
      for (const child of group.children) {
        if (child.userData.hideOnCutaway) {
          child.visible = showAttachments;
        }
      }
    }
  }

  private isObjectChainVisible(obj: THREE.Object3D | null): boolean {
    let cur: THREE.Object3D | null = obj;
    while (cur) {
      if (!cur.visible) return false;
      cur = cur.parent;
    }
    return true;
  }

  // =========================================================================
  // INTERNAL INTERACTION & NAVIGATION HELPERS
  // =========================================================================

  private toggleDoor(doorId: DoorId): void {
    const rig = this.world.doors[doorId];
    if (!rig) return;
    rig.targetOpen = !rig.targetOpen;
    this.saveData.doorsOpen[doorId] = rig.targetOpen;
    gameAudio.playDoor(rig.targetOpen);
    this.showDialogue('Aizah', rig.targetOpen ? `${rig.label} dibuka.` : `${rig.label} ditutup.`);
    saveLocalData(this.saveData);
    this.emitHud();
  }

  private ensureDoorOpenForDestination(destX: number, destZ: number): void {
    const startZone = getZoneAt(this.playerPos.x, this.playerPos.z);
    const destZone = getZoneAt(destX, destZ);
    if (startZone === destZone) return;
    const needFront = isInsideHouse(this.playerPos.x, this.playerPos.z) !== isInsideHouse(destX, destZ);
    if (needFront && !this.saveData.doorsOpen.pintu_depan) {
      this.toggleDoor('pintu_depan');
    }
    if (destZone === 'kamar_mandi' && !this.saveData.doorsOpen.pintu_kamar_mandi) this.toggleDoor('pintu_kamar_mandi');
    if (destZone === 'kamar_aizah' && !this.saveData.doorsOpen.pintu_kamar_aizah) this.toggleDoor('pintu_kamar_aizah');
    if (destZone === 'kamar_ortu' && !this.saveData.doorsOpen.pintu_kamar_ortu) this.toggleDoor('pintu_kamar_ortu');
  }

  /**
   * Automatic 21:00 (9 PM) family bedtime routine:
   * Aizah, Ayah, Ibu, and both cats go to sleep automatically!
   */
  private triggerAutomaticBedtime(instantJump = false): void {
    if (this.autoBedtimeDayTriggered === this.saveData.dayNumber && !instantJump) return;
    this.autoBedtimeDayTriggered = this.saveData.dayNumber;

    this.exitVehicleIfDriving();
    this.releaseLeadingParent();
    this.stopCurrentActivity();
    this.activeInvitation = null;
    this.selectedTarget = null;
    this.wardrobeOpen = 'none';

    // Ensure bedroom & front doors are open so everyone gets to bed cleanly
    for (const dId of ['pintu_depan', 'pintu_kamar_aizah', 'pintu_kamar_ortu'] as const) {
      const rig = this.world.doors[dId];
      if (rig && !rig.targetOpen) {
        rig.targetOpen = true;
        this.saveData.doorsOpen[dId] = true;
      }
    }

    if (instantJump) {
      // Switch straight to Interior Mode and tuck the whole family cleanly onto their beds & cat house
      this.applySceneModeImmediate('interior');
      const aSleep = WORLD_SPOTS.aizahBedSleep;
      this.playerPos.set(aSleep.x, 0, aSleep.z);
      this.playerYaw = 0;
      this.playerPath = [];
      this.pendingInteraction = null;
      this.playerActivity = 'sleeping_aizah';
      this.activityTimer = 0;
      this.aizah.root.position.set(aSleep.x, aSleep.y, aSleep.z);
      this.aizah.root.rotation.y = 0;
      this.aizah.bodyGroup.rotation.set(-Math.PI / 2, 0, 0);

      // Position Ayah & Ibu cleanly ON TOP of Parents' double bed
      const ayahS = WORLD_SPOTS.ortuBedSleepAyah;
      this.ayahPos.set(WORLD_SPOTS.ortuBed.x, 0, WORLD_SPOTS.ortuBed.z);
      this.ayahPath = [];
      this.ayahLastTarget = `${WORLD_SPOTS.ortuBed.x.toFixed(1)},${WORLD_SPOTS.ortuBed.z.toFixed(1)}`;
      this.ayah.root.visible = true;
      this.ayah.root.position.set(ayahS.x, ayahS.y, ayahS.z);
      this.ayah.root.rotation.y = 0;
      this.ayah.bodyGroup.rotation.set(-Math.PI / 2, 0, 0);

      const ibuS = WORLD_SPOTS.ortuBedSleepIbu;
      this.ibuPos.set(1.35, 0, -7.35);
      this.ibuPath = [];
      this.ibuLastTarget = '1.4,-7.3';
      this.ibu.root.visible = true;
      this.ibu.root.position.set(ibuS.x, ibuS.y, ibuS.z);
      this.ibu.root.rotation.y = 0;
      this.ibu.bodyGroup.rotation.set(-Math.PI / 2, 0, 0);

      // Apply sleep poses immediately so paused background renders everyone cleanly on mattresses
      updateHumanoidPose(this.aizah, this.aizahAnim, {
        dt: 0.016,
        elapsed: this.elapsedSec,
        rawSpeed: 0,
        maxSpeed: 2.35,
        mode: 'sleep',
        isToddler: true,
        headingYaw: 0,
      });
      updateHumanoidPose(this.ayah, this.ayahAnim, {
        dt: 0.016,
        elapsed: this.elapsedSec,
        rawSpeed: 0,
        maxSpeed: 1.45,
        mode: 'sleep',
        seedOffset: 1.7,
        headingYaw: 0,
      });
      updateHumanoidPose(this.ibu, this.ibuAnim, {
        dt: 0.016,
        elapsed: this.elapsedSec,
        rawSpeed: 0,
        maxSpeed: 1.45,
        mode: 'sleep',
        seedOffset: 3.4,
        headingYaw: 0,
      });

      // Tuck both cats inside the Indoor Rumah Kucing
      if (this.carriedCat) this.releaseCarriedCat();
      const catIds: CatId[] = ['kucing_oren', 'kucing_putih'];
      catIds.forEach((cid, idx) => {
        const st = this.catStates[cid];
        const tx = WORLD_SPOTS.catHouseIndoor.x - 0.04;
        const tz = WORLD_SPOTS.catHouseIndoor.z + (idx === 0 ? -0.1 : 0.1);
        st.activity = 'sleeping_cat_house';
        st.targetX = tx;
        st.targetZ = tz;
        st.pos.set(tx, 0, tz);
        st.yaw = -Math.PI / 2;
        st.path = [];
        st.timer = 60;
        const rig = this.cats[cid];
        rig.root.visible = true;
        rig.root.position.set(tx, HOUSE_FLOOR_Y + 0.15, tz);
        rig.root.rotation.y = -Math.PI / 2;
      });

      // Frame both bedrooms nicely so the player immediately sees the whole family sleeping on their mattresses!
      this.camTarget.set(0.0, 0.72, -8.45);
      this.camYaw = 0.06;
      this.camPitch = 0.68;
      this.camDist = 6.2;
      const horiz = Math.cos(this.camPitch) * this.camDist;
      this.camera.position.set(
        this.camTarget.x + Math.sin(this.camYaw) * horiz,
        Math.max(1.25, this.camTarget.y + Math.sin(this.camPitch) * this.camDist),
        this.camTarget.z + Math.cos(this.camYaw) * horiz,
      );
      this.camera.lookAt(this.camTarget);
      this.updateRoofVisibility();
      this.updateWallCutaway(0.016, true);
    } else {
      // Smooth real-time walk at 21:00: if outside, enter house page and walk straight to Aizah's bed
      if (this.sceneMode === 'exterior') {
        this.applySceneModeImmediate('interior');
        if (!isInsideHouse(this.playerPos.x, this.playerPos.z)) {
          this.playerPos.set(0.85, 0, -1.25);
          this.aizah.root.position.set(0.85, HOUSE_FLOOR_Y, -1.25);
        }
      }
      this.navigatePlayerTo(WORLD_SPOTS.aizahBed.x, WORLD_SPOTS.aizahBed.z, {
        type: 'bed_aizah',
        id: 'kasur_aizah',
        actionId: 'auto_sleep_aizah',
      });
    }

    gameAudio.playSfx('sleep');
    this.showDialogue('Ibu', 'Sudah jam 9 malam (21:00)! Aizah, Ayah, Ibu, dan kucing-kucing pergi tidur ya...');
  }

  private navigatePlayerTo(x: number, z: number, pending: PendingInteraction | null = null): void {
    const outdoorOnly = this.drivingVehicle !== null;
    const result = findPath(
      { x: this.playerPos.x, z: this.playerPos.z },
      { x, z },
      this.saveData.doorsOpen,
      { outdoorOnly },
    );

    if (!result.reachable && !outdoorOnly) {
      this.showDialogue('Aizah', 'Pintunya masih tertutup! Ketuk pintunya dulu untuk membuka ya.');
      return;
    }

    this.playerPath = result.points;
    this.pendingInteraction = pending;
    if (!this.drivingVehicle) {
      this.playerActivity = 'walking';
    }

    const last = result.points[result.points.length - 1] ?? { x, z };
    this.tapRing.position.set(last.x, getGroundHeightAt(last.x, last.z) + 0.02, last.z);
    this.tapRingTimer = 0.65;
  }

  private completePendingInteraction(p: PendingInteraction): void {
    switch (p.actionId) {
      case 'eat_and_watch_tv': {
        this.playerActivity = 'eating_tv';
        this.familyDiningActive = true;
        this.saveData.tvOn = true;
        this.world.tvScreenMaterial.emissiveIntensity = 0.65;
        this.playerPos.set(-1.2, 0, -1.65);
        this.playerYaw = Math.PI / 2;
        this.aizah.root.position.set(-1.2, HOUSE_FLOOR_Y + 0.08, -1.65);
        this.aizah.root.rotation.y = this.playerYaw;
        gameAudio.playSfx('eat');
        this.showDialogue('Aizah', 'Asyiknya makan bersama di ruang tamu sambil nonton TV!');
        this.triggerLedParentReaction('tv');
        break;
      }
      case 'watch_tv': {
        this.playerActivity = 'watching_tv';
        this.saveData.tvOn = true;
        this.world.tvScreenMaterial.emissiveIntensity = 0.65;
        this.playerPos.set(-2.18, 0, -1.65);
        this.playerYaw = Math.PI / 2;
        this.aizah.root.position.set(-2.18, HOUSE_FLOOR_Y + 0.25, -1.65);
        this.aizah.root.rotation.y = this.playerYaw;
        gameAudio.playSfx('tv');
        this.showDialogue('Aizah', 'Asyik, nonton kartun di ruang tamu!');
        this.triggerLedParentReaction('tv');
        break;
      }
      case 'auto_sleep_aizah':
      case 'sleep_aizah':
      case 'sleep_aizah_morning':
      case 'sleep_ortu':
      case 'sleep_ortu_morning': {
        if (this.carriedCat) this.releaseCarriedCat();
        const isAizahBed = p.actionId.includes('aizah');
        const isAutoNight = p.actionId === 'auto_sleep_aizah';
        this.playerActivity = isAizahBed ? 'sleeping_aizah' : 'sleeping_ortu';
        this.activityTimer = isAutoNight ? 0 : 2.8;
        const sleepSpot = isAizahBed ? WORLD_SPOTS.aizahBedSleep : WORLD_SPOTS.ortuBedSleepAizah;
        this.playerPos.set(sleepSpot.x, 0, sleepSpot.z);
        this.playerYaw = 0;
        this.aizah.root.position.set(sleepSpot.x, sleepSpot.y, sleepSpot.z);
        this.aizah.root.rotation.y = 0;
        this.aizah.bodyGroup.rotation.set(-Math.PI / 2, 0, 0);
        gameAudio.playSfx('sleep');
        const toMorning = p.actionId.endsWith('morning');
        if (!isAutoNight) {
          this.showDialogue(
            'Aizah',
            toMorning ? 'Selamat malam... Aizah tidur sampai pagi ya.' : 'Aizah bobo di atas kasur dulu ya... Zzz.',
          );
          if (toMorning) {
            this.saveData.gameMinutes = 6 * 60 + 30;
            this.saveData.dayNumber += 1;
          } else {
            const next = advanceGameClock(this.saveData.gameMinutes, this.saveData.dayNumber, 120 * 60, 1440);
            this.saveData.gameMinutes = next.gameMinutes;
            this.saveData.dayNumber = next.dayNumber;
          }
          this.applyLighting();
        }
        this.triggerLedParentReaction('bed');
        break;
      }
      case 'cook': {
        this.playerActivity = 'cooking';
        this.activityTimer = 2.4;
        this.playerYaw = Math.PI;
        gameAudio.playSfx('cook');
        this.cookingMealReady = true;
        this.world.cookedFoodGroup.visible = true;
        this.showDialogue('Aizah', 'Aizah bantu masak makanan enak di dapur!');
        this.triggerLedParentReaction('kitchen');
        break;
      }
      case 'eat_meal': {
        this.playerActivity = 'free';
        gameAudio.playSfx('cook');
        this.showDialogue('Aizah', 'Nyam nyam! Masakannya enak sekali!');
        this.triggerLedParentReaction('kitchen');
        break;
      }
      case 'shower': {
        if (this.carriedCat) this.releaseCarriedCat();
        // Respectful privacy screen + closed bathroom door
        if (this.saveData.doorsOpen.pintu_kamar_mandi) {
          this.world.doors.pintu_kamar_mandi.targetOpen = false;
          this.saveData.doorsOpen.pintu_kamar_mandi = false;
        }
        this.playerActivity = 'bathing';
        this.privacyMode = 'shower';
        this.activityTimer = 2.6;
        gameAudio.playSfx('water');
        this.showDialogue('Aizah', 'Segar sekali habis mandi!');
        break;
      }
      case 'toilet': {
        if (this.carriedCat) this.releaseCarriedCat();
        if (this.saveData.doorsOpen.pintu_kamar_mandi) {
          this.world.doors.pintu_kamar_mandi.targetOpen = false;
          this.saveData.doorsOpen.pintu_kamar_mandi = false;
        }
        this.playerActivity = 'toilet';
        this.privacyMode = 'toilet';
        this.activityTimer = 2.2;
        gameAudio.playSfx('water');
        this.showDialogue('Aizah', 'Sudah selesai dari kamar mandi, jangan lupa cuci tangan!');
        break;
      }
      case 'open_wardrobe_aizah': {
        this.wardrobeOpen = 'aizah';
        this.playerActivity = 'free';
        gameAudio.playSfx('tap');
        break;
      }
      case 'open_wardrobe_ortu': {
        this.wardrobeOpen = 'ortu';
        this.playerActivity = 'free';
        gameAudio.playSfx('tap');
        break;
      }
      case 'play_slide': {
        if (this.carriedCat) this.releaseCarriedCat();
        this.playerActivity = 'sliding';
        this.activityTimer = 2.2;
        gameAudio.playSfx('slide');
        this.showDialogue('Aizah', 'Wihiii! Seru sekali meluncur di perosotan!');
        this.triggerLedParentReaction('playground');
        break;
      }
      case 'play_swing': {
        if (this.carriedCat) this.releaseCarriedCat();
        this.playerActivity = 'swinging';
        this.activityTimer = 0;
        this.playerYaw = 0;
        const seatInit = computeSwingSeatWorldPos(0);
        this.playerPos.set(seatInit.x, 0, seatInit.z);
        this.aizah.root.position.set(seatInit.x, seatInit.y, seatInit.z);
        this.aizah.root.rotation.y = 0;
        this.aizah.pelvis.position.set(0, 0.05, 0);
        gameAudio.playSfx('swing');
        this.showDialogue('Aizah', 'Ayun... ayun... tinggi sekali!');
        this.triggerLedParentReaction('playground');
        break;
      }
      case 'drive_vehicle': {
        const vId = p.id as VehicleId;
        this.drivingVehicle = vId;
        this.playerActivity = vId === 'mobil_polisi' ? 'driving_police' : 'driving_ambulance';
        const vRig = this.vehicles[vId];
        this.playerPos.copy(vRig.root.position);
        this.playerYaw = vRig.root.rotation.y;
        gameAudio.playSfx(vId === 'mobil_polisi' ? 'car_police' : 'car_ambulance');
        this.showDialogue(
          'Aizah',
          vId === 'mobil_polisi'
            ? 'Ninu-ninu! Aizah naik mobil polisi! Ketuk halaman untuk melaju.'
            : 'Tetot-tetot! Aizah naik mobil ambulans! Ketuk halaman untuk melaju.',
        );
        this.triggerLedParentReaction('vehicle');
        break;
      }
      case 'play_cat': {
        const cId = p.id as CatId;
        const cRig = this.cats[cId];
        const cState = this.catStates[cId];
        cState.activity = 'petted';
        cState.timer = 2.5;
        gameAudio.playSfx('cat_purr');
        this.showDialogue('Aizah', `Lucunya ${cRig.name}! Ayo main bersama!`);
        break;
      }
      case 'carry_cat': {
        const cId = p.id as CatId;
        if (this.carriedCat && this.carriedCat !== cId) {
          this.releaseCarriedCat();
        }
        this.carriedCat = cId;
        this.catStates[cId].activity = 'carried';
        this.catStates[cId].path = [];
        gameAudio.playSfx('cat_meow');
        this.showDialogue('Aizah', `Aizah gendong ${this.cats[cId].name} pelan-pelan ya!`);
        break;
      }
      case 'greet_parent': {
        const pId = p.id as ParentId;
        if (pId === 'ayah') {
          this.showDialogue('Ayah', 'Halo Aizah sayang! Mau main apa hari ini bersama Ayah?');
        } else {
          this.showDialogue('Ibu', 'Halo anak pintar! Ibu selalu siap menemani Aizah bermain.');
        }
        break;
      }
      case 'lead_parent': {
        const pId = p.id as ParentId;
        this.leadingParent = pId;
        const who = pId === 'ayah' ? 'Ayah' : 'Ibu';
        this.showDialogue(
          who,
          `Ayo gandengan tangan, Aizah! Ketuk tempat atau mainan yang mau kita datangi ya.`,
        );
        break;
      }
    }
    this.emitHud();
  }

  private triggerLedParentReaction(context: 'tv' | 'bed' | 'kitchen' | 'playground' | 'vehicle' | 'walk'): void {
    if (!this.leadingParent) return;
    const who = this.leadingParent === 'ayah' ? 'Ayah' : 'Ibu';
    const lines: Record<typeof context, string> = {
      tv: who === 'Ayah' ? 'Ayah ikut duduk nonton kartun sama Aizah ya!' : 'Seru ya acaranya, kita tonton bersama!',
      bed: who === 'Ayah' ? 'Ayah temani Aizah istirahat sebentar ya.' : 'Selamat tidur sayang, Ibu temani di sini.',
      kitchen: who === 'Ayah' ? 'Wah, koki cilik Aizah hebat sekali!' : 'Pintarnya Aizah bantu Ibu di dapur!',
      playground: who === 'Ayah' ? 'Hati-hati ya sayang, Ayah jaga dari sini!' : 'Wah serunya bermain di taman!',
      vehicle: who === 'Ayah' ? 'Hati-hati menyetir mobil mainannya ya, Bu Polisi cilik!' : 'Hebatnya Aizah mengendarai mobil mainan!',
      walk: who === 'Ayah' ? 'Ayah ikut jalan-jalan bersama Aizah!' : 'Asyiknya jalan berdua sambil bergandengan tangan!',
    };
    this.showDialogue(who, lines[context]);
  }

  private showDialogue(
    speaker: DialogueMessage['speaker'],
    text: string,
  ): void {
    this.dialogue = {
      speaker,
      text,
      expiresAt: this.elapsedSec + 4.8,
    };
    gameAudio.speakLine(speaker, text);
    this.emitHud();
  }

  private buildSelectionInfo(data: { id: string; type: InteractableType; title: string; doorId?: DoorId; catId?: CatId; parentId?: ParentId; vehicleId?: VehicleId }): SelectedTargetInfo {
    const actions: ActionOption[] = [];
    let subtitle = '';

    switch (data.type) {
      case 'dining_tv':
        subtitle = 'Makan bersama keluarga sambil menonton TV';
        if (this.playerActivity === 'eating_tv') {
          actions.push({ id: 'stand_up', label: 'Selesai Makan & Berdiri', icon: 'walk', primary: true });
        } else {
          actions.push({ id: 'eat_and_watch_tv', label: 'Makan Bersama & Nonton TV', icon: 'cook', primary: true });
        }
        actions.push({ id: 'watch_tv', label: 'Duduk di Sofa & Nonton', icon: 'tv' });
        actions.push({ id: 'next_tv_channel', label: 'Ganti Saluran TV', icon: 'sparkle' });
        break;
      case 'tv':
        subtitle = this.saveData.tvOn ? 'TV menyala di ruang tamu' : 'TV sedang mati';
        if (this.playerActivity === 'watching_tv' || this.playerActivity === 'eating_tv') {
          actions.push({ id: 'stand_up', label: 'Berdiri dari Ruang Tamu', icon: 'walk', primary: true });
        } else {
          actions.push({ id: 'watch_tv', label: 'Duduk & Nonton TV', icon: 'tv', primary: true });
          actions.push({ id: 'eat_and_watch_tv', label: 'Makan Bersama & Nonton', icon: 'cook' });
        }
        actions.push({ id: 'next_tv_channel', label: 'Ganti Saluran', icon: 'sparkle' });
        actions.push({
          id: 'toggle_tv_power',
          label: this.saveData.tvOn ? 'Matikan TV' : 'Nyalakan TV',
          icon: 'power',
        });
        break;
      case 'bed_aizah':
        subtitle = 'Kamar Aizah';
        actions.push({ id: 'sleep_aizah', label: 'Tidur Sebentar', icon: 'bed', primary: true });
        actions.push({ id: 'sleep_aizah_morning', label: 'Tidur Sampai Pagi', icon: 'moon' });
        break;
      case 'bed_ortu':
        subtitle = 'Kamar Ayah & Ibu';
        actions.push({ id: 'sleep_ortu', label: 'Tidur di Kamar Orang Tua', icon: 'bed', primary: true });
        actions.push({ id: 'sleep_ortu_morning', label: 'Tidur Sampai Pagi', icon: 'moon' });
        break;
      case 'stove':
        subtitle = this.cookingMealReady ? 'Makanan hangat sudah siap!' : 'Dapur Rumah Aizah';
        actions.push({ id: 'cook', label: 'Memasak di Dapur', icon: 'cook', primary: true });
        if (this.cookingMealReady) {
          actions.push({ id: 'eat_meal', label: 'Makan Masakan', icon: 'sparkle' });
        }
        break;
      case 'shower':
        subtitle = 'Kamar Mandi (Privasi)';
        actions.push({ id: 'shower', label: 'Mandi dengan Shower', icon: 'bath', primary: true });
        break;
      case 'toilet':
        subtitle = 'Kamar Mandi (Privasi)';
        actions.push({ id: 'toilet', label: 'Gunakan Toilet', icon: 'bath', primary: true });
        break;
      case 'wardrobe_aizah':
        subtitle = 'Pilih gaun princess atau piyama';
        actions.push({ id: 'open_wardrobe_aizah', label: 'Ganti Baju Aizah', icon: 'wardrobe', primary: true });
        break;
      case 'wardrobe_ortu':
        subtitle = 'Pilih baju Ayah atau Ibu';
        actions.push({ id: 'open_wardrobe_ortu', label: 'Ganti Baju Ayah / Ibu', icon: 'wardrobe', primary: true });
        break;
      case 'door': {
        const dId = (data.doorId ?? data.id) as DoorId;
        const isOpen = this.saveData.doorsOpen[dId];
        subtitle = isOpen ? 'Status: Terbuka' : 'Status: Tertutup';
        if (dId === 'pintu_depan') {
          if (this.sceneMode === 'exterior') {
            actions.push({
              id: 'enter_house',
              label: 'Masuk ke Dalam Rumah',
              icon: 'door',
              primary: true,
            });
          } else {
            actions.push({
              id: 'exit_house',
              label: 'Keluar ke Halaman Depan',
              icon: 'door',
              primary: true,
            });
          }
          actions.push({
            id: 'toggle_door',
            label: isOpen ? 'Tutup Pintu Depan' : 'Buka Pintu Depan',
            icon: 'sparkle',
          });
        } else {
          actions.push({
            id: 'toggle_door',
            label: isOpen ? 'Tutup Pintu' : 'Buka Pintu',
            icon: 'door',
            primary: true,
          });
        }
        break;
      }
      case 'slide':
        subtitle = 'Taman Bermain Halaman';
        actions.push({ id: 'play_slide', label: 'Main Perosotan', icon: 'slide', primary: true });
        break;
      case 'swing':
        subtitle = 'Taman Bermain Halaman';
        if (this.playerActivity === 'swinging') {
          actions.push({ id: 'stop_swing', label: 'Turun dari Ayunan', icon: 'walk', primary: true });
        } else {
          actions.push({ id: 'play_swing', label: 'Main Ayunan', icon: 'swing', primary: true });
        }
        break;
      case 'vehicle': {
        const vId = (data.vehicleId ?? data.id) as VehicleId;
        subtitle = 'Ketuk halaman untuk menyetir';
        if (this.drivingVehicle === vId) {
          actions.push({ id: 'exit_vehicle', label: 'Turun dari Mobil', icon: 'walk', primary: true });
        } else {
          actions.push({ id: 'drive_vehicle', label: 'Naik & Kemudikan', icon: 'car', primary: true });
        }
        break;
      }
      case 'cat': {
        const cId = (data.catId ?? data.id) as CatId;
        const isCarried = this.carriedCat === cId;
        subtitle = isCarried ? 'Sedang digendong Aizah' : 'Kucing peliharaan keluarga';
        actions.push({ id: 'play_cat', label: 'Ajak Bermain & Elus', icon: 'cat', primary: true });
        actions.push(
          isCarried
            ? { id: 'release_cat', label: 'Turunkan Kucing', icon: 'walk' }
            : { id: 'carry_cat', label: 'Gendong Kucing', icon: 'heart' },
        );
        break;
      }
      case 'cat_house': {
        subtitle = 'Rumah kayu hangat & garukan untuk kucing';
        actions.push({ id: 'call_cats_to_house', label: 'Panggil Kucing ke Rumah Kucing', icon: 'cat', primary: true });
        actions.push({ id: 'cats_sleep_house', label: 'Ajak Kucing Tidur', icon: 'bed' });
        break;
      }
      case 'parent': {
        const pId = (data.parentId ?? (data.id === 'npc_ayah' ? 'ayah' : 'ibu')) as ParentId;
        const isLeading = this.leadingParent === pId;
        subtitle = pId === 'ayah' ? this.ayahStatus : this.ibuStatus;
        actions.push(
          isLeading
            ? { id: 'release_parent', label: 'Lepaskan Gandengan', icon: 'walk', primary: true }
            : { id: 'lead_parent', label: 'Ajak Bermain & Tuntun', icon: 'hand', primary: true },
        );
        actions.push({ id: 'greet_parent', label: pId === 'ayah' ? 'Sapa Ayah' : 'Sapa Ibu', icon: 'chat' });
        break;
      }
    }

    return {
      id: data.id,
      type: data.type,
      title: data.title,
      subtitle,
      actions,
    };
  }

  // =========================================================================
  // POINTER & KEYBOARD INPUT (Gesture separation: Right swipe = camera, Tap = move/select)
  // =========================================================================

  private bindInputEvents(): void {
    const dom = this.renderer.domElement;

    const onPointerDown = (e: PointerEvent) => {
      if (this.screenState !== 'playing' || this.wardrobeOpen !== 'none' || this.privacyMode !== 'none') return;
      if (this.activePointerId !== null) return;
      gameAudio.unlock();
      this.activePointerId = e.pointerId;
      this.pointerDownX = e.clientX;
      this.pointerDownY = e.clientY;
      this.pointerLastX = e.clientX;
      this.pointerLastY = e.clientY;
      this.isDraggingCamera = false;
      const rect = dom.getBoundingClientRect();
      this.pointerStartedOnRightHalf = e.clientX >= rect.left + rect.width * 0.5;
      dom.setPointerCapture?.(e.pointerId);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (this.activePointerId !== e.pointerId) return;
      const totalDx = e.clientX - this.pointerDownX;
      const totalDy = e.clientY - this.pointerDownY;
      const moveDist = Math.hypot(totalDx, totalDy);

      // Movement threshold (10px) prevents taps from being misread as camera drags!
      if (!this.isDraggingCamera && moveDist >= 10) {
        if (this.pointerStartedOnRightHalf || e.buttons === 2) {
          this.isDraggingCamera = true;
        }
      }

      if (this.isDraggingCamera) {
        const dx = e.clientX - this.pointerLastX;
        const dy = e.clientY - this.pointerLastY;
        const sens = 0.0065 * this.settings.cameraSensitivity;
        this.camYaw -= dx * sens;
        this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * sens * 0.85, 0.24, 1.18);
      }

      this.pointerLastX = e.clientX;
      this.pointerLastY = e.clientY;
    };

    const onPointerUp = (e: PointerEvent) => {
      if (this.activePointerId !== e.pointerId) return;
      const totalDist = Math.hypot(e.clientX - this.pointerDownX, e.clientY - this.pointerDownY);
      const wasCameraDrag = this.isDraggingCamera;
      this.activePointerId = null;
      this.isDraggingCamera = false;

      if (!wasCameraDrag && totalDist < 12 && this.screenState === 'playing') {
        this.handleCanvasTap(e.clientX, e.clientY);
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (this.screenState !== 'playing') return;
      this.camDist = THREE.MathUtils.clamp(this.camDist + e.deltaY * 0.005, 2.0, 13.5);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (this.screenState !== 'playing') return;
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        this.keysPressed.add(e.code);
        this.playerPath = [];
        this.pendingInteraction = null;
        if (
          this.playerActivity === 'watching_tv' ||
          this.playerActivity === 'eating_tv' ||
          this.playerActivity === 'swinging' ||
          this.playerActivity === 'sleeping_aizah' ||
          this.playerActivity === 'sleeping_ortu'
        ) {
          this.stopCurrentActivity();
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      this.keysPressed.delete(e.code);
    };

    const onBlur = () => {
      this.keysPressed.clear();
      this.activePointerId = null;
      this.isDraggingCamera = false;
    };

    dom.addEventListener('pointerdown', onPointerDown);
    dom.addEventListener('pointermove', onPointerMove);
    dom.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('pointercancel', onPointerUp);
    dom.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);

    this.resizeObserver = new ResizeObserver(() => {
      const w = Math.max(1, this.container.clientWidth);
      const h = Math.max(1, this.container.clientHeight);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h, false);
    });
    this.resizeObserver.observe(this.container);

    // Store cleanup on instance
    this.cleanupListeners = () => {
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointermove', onPointerMove);
      dom.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('pointercancel', onPointerUp);
      dom.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      this.resizeObserver?.disconnect();
    };
  }

  private cleanupListeners: () => void = () => {};

  private handleCanvasTap(clientX: number, clientY: number): void {
    if (this.sceneTransition || this.privacyMode !== 'none' || this.wardrobeOpen !== 'none') return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(_ndc, this.camera);

    // 1. Check visible interactable objects & NPCs first (block clicking through closed roof/walls from outside)
    const exteriorClosed = this.sceneMode === 'exterior' && !this.roofCurrentlyHidden;
    const hitObjs = this.raycaster
      .intersectObjects(this.world.interactableMeshes, false)
      .filter((h) => {
        if (!this.isObjectChainVisible(h.object)) return false;
        if (exteriorClosed) {
          const id = h.object.userData.interactable?.id;
          if (id === 'pintu_depan') return true;
          return !isInsideHouse(h.point.x, h.point.z);
        }
        return true;
      });
    if (hitObjs.length > 0) {
      const data = hitObjs[0].object.userData.interactable;
      if (data) {
        // Safe second-tap shortcut on non-front doors
        if (data.type === 'door' && data.id !== 'pintu_depan' && this.selectedTarget?.id === data.id) {
          this.toggleDoor(data.id as DoorId);
          this.selectedTarget = this.buildSelectionInfo(data);
          this.emitHud();
          return;
        }
        gameAudio.playSfx('tap');
        this.selectedTarget = this.buildSelectionInfo(data);
        this.emitHud();
        return;
      }
    }

    // 2. Otherwise tap visible floor/yard -> move Aizah (or drive toy vehicle!)
    const hitFloors = this.raycaster
      .intersectObjects(this.world.walkableMeshes, false)
      .filter((h) => {
        if (!this.isObjectChainVisible(h.object)) return false;
        if (exteriorClosed && isInsideHouse(h.point.x, h.point.z)) return false;
        return true;
      });
    if (hitFloors.length > 0) {
      const pt = hitFloors[0].point;
      this.selectedTarget = null;
      if (
        this.playerActivity === 'watching_tv' ||
        this.playerActivity === 'eating_tv' ||
        this.playerActivity === 'swinging' ||
        this.playerActivity === 'sleeping_aizah' ||
        this.playerActivity === 'sleeping_ortu'
      ) {
        this.stopCurrentActivity();
      }
      if (this.drivingVehicle && isInsideHouse(pt.x, pt.z)) {
        this.showDialogue('Aizah', 'Mobil mainannya untuk jalan-jalan di halaman depan ya!');
        this.emitHud();
        return;
      }
      this.navigatePlayerTo(pt.x, pt.z, null);
      this.emitHud();
    }
  }

  // =========================================================================
  // MAIN SIMULATION & RENDER LOOP (with software-WebGL afterDraw pacing)
  // =========================================================================

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => {
        if (!this.disposed) this.tick();
      });
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick(): void {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastFrameMs) / 1000;
    this.lastFrameMs = now;
    const totalDt = Math.min(Math.max(rawDt, 0.001), this.isSoftwareGl ? 0.25 : 0.05);

    if (this.screenState !== 'paused') {
      let remaining = totalDt;
      while (remaining > 0.0001) {
        const step = Math.min(remaining, 0.05);
        this.elapsedSec += step;
        this.updateSimulation(step);
        remaining -= step;
      }
    }

    this.updateCamera(totalDt);
    this.updateWallCutaway(totalDt, false);
    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  }

  private updateSimulation(dt: number): void {
    // 1. Advance internal game clock (only while playing)
    if (this.screenState === 'playing') {
      const nextClock = advanceGameClock(
        this.saveData.gameMinutes,
        this.saveData.dayNumber,
        dt,
        this.settings.dayDurationMinutes,
      );
      this.saveData.gameMinutes = nextClock.gameMinutes;
      this.saveData.dayNumber = nextClock.dayNumber;

      // Gentle autonomous weather changes every few minutes
      this.weatherTimer -= dt;
      if (this.weatherTimer <= 0) {
        this.weatherTimer = 140 + Math.random() * 120;
        const cycle: WeatherType[] = ['cerah', 'cerah', 'mendung', 'hujan'];
        const nextW = cycle[Math.floor(Math.random() * cycle.length)];
        if (nextW !== this.saveData.weather) {
          this.setWeather(nextW);
        }
      }

      // Automatic 21:00 bedtime for ALL characters (Aizah, Ayah, Ibu & both cats)
      if (isBedtimeHour(this.saveData.gameMinutes) && this.privacyMode === 'none') {
        this.triggerAutomaticBedtime(false);
      }

      // Check Ibu's non-blocking invitations (suppressed after automatic 21:00 bedtime)
      if (!this.activeInvitation && this.privacyMode === 'none' && !isBedtimeHour(this.saveData.gameMinutes)) {
        const inv = checkMotherInvitation(
          this.saveData.gameMinutes,
          this.saveData.dayNumber,
          this.dismissedInvitations,
          this.snoozedInvitations,
        );
        if (inv) {
          this.activeInvitation = inv;
          this.showDialogue('Ibu', inv.message);
        }
      }
    }

    // 2. Dynamic lighting, sky, roof cutaway, doors, TV screen, rain
    this.applyLighting();
    this.updateRoofVisibility();
    this.updateDoors(dt);
    this.updateRain(dt);
    this.updateCritters(dt);

    // Redraw live TV animation at ~6Hz
    this.tvRedrawAccum += dt;
    if (this.saveData.tvOn && this.tvRedrawAccum >= 0.16) {
      this.tvRedrawAccum = 0;
      drawTvScreen(this.textures.tvCanvas, true, this.saveData.tvChannel, this.elapsedSec);
      this.textures.tvTexture.needsUpdate = true;
    }

    // Tap ring fade
    if (this.tapRingTimer > 0) {
      this.tapRingTimer = Math.max(0, this.tapRingTimer - dt);
      const t = this.tapRingTimer / 0.65;
      (this.tapRing.material as THREE.MeshBasicMaterial).opacity = t * 0.85;
      const s = 1 + (1 - t) * 0.7;
      this.tapRing.scale.set(s, s, 1);
    }

    // Expire dialogue subtitle
    if (this.dialogue && this.elapsedSec >= this.dialogue.expiresAt) {
      this.dialogue = null;
      this.emitHud();
    }

    // 3. Update Player (Aizah + Driving + Activities)
    this.updatePlayer(dt);

    // Automatic page transition when Aizah walks through the front doorway
    if (this.screenState === 'playing' && !this.sceneTransition && !this.drivingVehicle) {
      if (this.sceneMode === 'exterior' && isInsideHouse(this.playerPos.x, this.playerPos.z) && this.playerPos.z < -0.22) {
        this.startSceneTransition('interior', false);
      } else if (this.sceneMode === 'interior' && this.playerPos.z > 0.28) {
        this.startSceneTransition('exterior', false);
      }
    }

    // 4. Update NPCs (Ayah, Ibu, 2 Cats)
    this.updateParents(dt);
    this.updateCats(dt);

    // 5. Throttled HUD sync (~4Hz) & periodic local autosave
    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.28) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
    this.saveAccum += dt;
    if (this.saveAccum >= 12) {
      this.saveAccum = 0;
      saveLocalData(this.saveData);
    }
  }

  private updatePlayer(dt: number): void {
    // Pause player locomotion during page fade transitions so Aizah never overshoots doorways
    if (this.sceneTransition) {
      return;
    }

    // Handle timed activities (cooking, bathing, toilet, sliding, sleeping)
    if (this.activityTimer > 0) {
      this.activityTimer -= dt;
      let timedMode: HumanoidPoseMode = 'idle';
      if (this.playerActivity === 'sliding') {
        timedMode = 'slide';
        const p = 1 - Math.max(0, this.activityTimer) / 2.2;
        if (p < 0.35) {
          const k = p / 0.35;
          this.aizah.root.position.set(
            THREE.MathUtils.lerp(2.5, 3.4, k),
            THREE.MathUtils.lerp(0.03, 1.2, k),
            THREE.MathUtils.lerp(3.2, 3.25, k),
          );
          this.aizah.root.rotation.y = Math.PI / 2;
          timedMode = 'walk';
        } else {
          const k = (p - 0.35) / 0.65;
          this.aizah.root.position.set(
            3.4,
            THREE.MathUtils.lerp(1.2, 0.08, k),
            THREE.MathUtils.lerp(3.45, 5.18, k),
          );
          this.aizah.root.rotation.y = 0;
        }
      } else if (this.playerActivity === 'cooking') {
        timedMode = 'cook';
      } else if (this.playerActivity === 'sleeping_aizah' || this.playerActivity === 'sleeping_ortu') {
        timedMode = 'sleep';
      }

      updateHumanoidPose(this.aizah, this.aizahAnim, {
        dt,
        elapsed: this.elapsedSec,
        rawSpeed: timedMode === 'walk' ? 1.5 : 0,
        maxSpeed: 2.35,
        mode: timedMode,
        isToddler: true,
      });

      if (this.activityTimer <= 0) {
        if (this.playerActivity === 'sliding') {
          this.playerPos.set(3.4, 0, 5.3);
          this.playerYaw = 0;
          this.aizah.bodyGroup.rotation.set(0, 0, 0);
        } else if (this.playerActivity === 'sleeping_aizah') {
          this.playerPos.set(WORLD_SPOTS.aizahBed.x, 0, WORLD_SPOTS.aizahBed.z);
          this.aizah.bodyGroup.rotation.set(0, 0, 0);
        } else if (this.playerActivity === 'sleeping_ortu') {
          this.playerPos.set(WORLD_SPOTS.ortuBed.x, 0, WORLD_SPOTS.ortuBed.z);
          this.aizah.bodyGroup.rotation.set(0, 0, 0);
        }
        this.privacyMode = 'none';
        this.playerActivity = 'free';
        const gy = getGroundHeightAt(this.playerPos.x, this.playerPos.z);
        this.aizah.root.position.set(this.playerPos.x, gy, this.playerPos.z);
        this.aizah.pelvis.position.set(0, this.aizahAnim.basePelvisY, 0);
        this.emitHud();
      }
      return;
    }

    // Peaceful continuous bedtime sleep ON TOP of mattress (until morning or player wakes up)
    if (this.playerActivity === 'sleeping_aizah' || this.playerActivity === 'sleeping_ortu') {
      const sleepSpot =
        this.playerActivity === 'sleeping_aizah' ? WORLD_SPOTS.aizahBedSleep : WORLD_SPOTS.ortuBedSleepAizah;
      this.aizah.root.position.set(sleepSpot.x, sleepSpot.y, sleepSpot.z);
      this.aizah.root.rotation.y = 0;
      updateHumanoidPose(this.aizah, this.aizahAnim, {
        dt,
        elapsed: this.elapsedSec,
        rawSpeed: 0,
        maxSpeed: 2.35,
        mode: 'sleep',
        isToddler: true,
      });
      if (!isBedtimeHour(this.saveData.gameMinutes)) {
        this.stopCurrentActivity();
        this.showDialogue('Aizah', 'Selamat pagi! Aizah sudah bangun dan segar!');
      }
      return;
    }

    // Swinging loop — exact right-hand-rule swing kinematics (in-sync with swingPivot.rotation.x!)
    if (this.playerActivity === 'swinging') {
      const swingAngle = Math.sin(this.elapsedSec * 2.5) * 0.52;
      this.world.swingPivot.rotation.x = swingAngle;
      const seatPos = computeSwingSeatWorldPos(swingAngle);
      this.playerPos.set(seatPos.x, 0, seatPos.z);
      this.playerYaw = 0;
      this.aizah.root.position.set(seatPos.x, seatPos.y, seatPos.z);
      this.aizah.root.rotation.y = 0;
      updateHumanoidPose(this.aizah, this.aizahAnim, {
        dt,
        elapsed: this.elapsedSec,
        rawSpeed: 0,
        maxSpeed: 2.35,
        mode: 'swing',
        isToddler: true,
        swingAngle,
      });
      return;
    }

    // Watching TV or Eating Together While Watching TV in Living Room
    if (this.playerActivity === 'watching_tv' || this.playerActivity === 'eating_tv') {
      this.playerYaw = dampAngle(this.playerYaw, Math.PI / 2, 10, dt);
      this.aizah.root.rotation.y = this.playerYaw;
      updateHumanoidPose(this.aizah, this.aizahAnim, {
        dt,
        elapsed: this.elapsedSec,
        rawSpeed: 0,
        maxSpeed: 2.35,
        mode: this.playerActivity === 'eating_tv' ? 'eat_tv' : 'sit_tv',
        isToddler: true,
      });
      return;
    }

    // Movement via keyboard OR smooth string-pulled A* tap path
    const maxSpeed = this.drivingVehicle ? 3.55 : 2.35;
    let rawSpeed = 0;

    if (this.screenState === 'playing' && this.keysPressed.size > 0) {
      let ix = 0;
      let iz = 0;
      if (this.keysPressed.has('KeyW') || this.keysPressed.has('ArrowUp')) iz -= 1;
      if (this.keysPressed.has('KeyS') || this.keysPressed.has('ArrowDown')) iz += 1;
      if (this.keysPressed.has('KeyA') || this.keysPressed.has('ArrowLeft')) ix -= 1;
      if (this.keysPressed.has('KeyD') || this.keysPressed.has('ArrowRight')) ix += 1;
      if (ix !== 0 || iz !== 0) {
        const len = Math.hypot(ix, iz);
        ix /= len;
        iz /= len;
        const sinY = Math.sin(this.camYaw);
        const cosY = Math.cos(this.camYaw);
        const wx = ix * cosY + iz * sinY;
        const wz = -ix * sinY + iz * cosY;
        const minX = this.sceneMode === 'interior' ? HOUSE_BOUNDS.minX + 0.35 : YARD_BOUNDS.minX + 0.4;
        const maxX = this.sceneMode === 'interior' ? HOUSE_BOUNDS.maxX - 0.35 : YARD_BOUNDS.maxX - 0.4;
        const minZ = this.sceneMode === 'interior' ? HOUSE_BOUNDS.minZ + 0.35 : YARD_BOUNDS.minZ + 0.4;
        const maxZ = this.sceneMode === 'interior' ? 0.45 : YARD_BOUNDS.maxZ - 0.4;
        const nx = THREE.MathUtils.clamp(this.playerPos.x + wx * maxSpeed * dt, minX, maxX);
        const nz = THREE.MathUtils.clamp(this.playerPos.z + wz * maxSpeed * dt, minZ, maxZ);
        const walkOpts = {
          outdoorOnly: this.drivingVehicle !== null,
          interiorOnly: this.sceneMode === 'interior',
        };
        let moved = false;
        if (isWalkablePoint(nx, nz, this.saveData.doorsOpen, walkOpts)) {
          this.playerPos.set(nx, 0, nz);
          moved = true;
        } else if (isWalkablePoint(nx, this.playerPos.z, this.saveData.doorsOpen, walkOpts)) {
          this.playerPos.x = nx;
          moved = true;
        } else if (isWalkablePoint(this.playerPos.x, nz, this.saveData.doorsOpen, walkOpts)) {
          this.playerPos.z = nz;
          moved = true;
        }
        if (moved) {
          this.playerYaw = dampAngle(this.playerYaw, Math.atan2(wx, wz), 12, dt);
          rawSpeed = maxSpeed;
        }
      }
    } else if (this.playerPath.length > 0) {
      const target = this.playerPath[0];
      const dx = target.x - this.playerPos.x;
      const dz = target.z - this.playerPos.z;
      const dist = Math.hypot(dx, dz);
      // Smooth arrival slowdown on final waypoint
      const isFinal = this.playerPath.length === 1;
      const arrivalScale = isFinal ? THREE.MathUtils.clamp(dist / 0.55, 0.35, 1) : 1;
      const desiredSpeed = maxSpeed * arrivalScale;
      if (dist <= 0.14) {
        this.playerPath.shift();
        if (this.playerPath.length === 0) {
          if (this.pendingInteraction) {
            const p = this.pendingInteraction;
            this.pendingInteraction = null;
            this.completePendingInteraction(p);
          } else {
            if (!this.drivingVehicle) this.playerActivity = 'free';
            if (this.leadingParent) this.triggerLedParentReaction('walk');
          }
        }
      } else {
        const step = Math.min(dist, desiredSpeed * dt);
        this.playerPos.x += (dx / dist) * step;
        this.playerPos.z += (dz / dist) * step;
        this.playerYaw = dampAngle(this.playerYaw, Math.atan2(dx, dz), 11, dt);
        rawSpeed = step / Math.max(dt, 0.001);
      }
    }

    const groundY = getGroundHeightAt(this.playerPos.x, this.playerPos.z);
    this.lastPlayerSpeed = rawSpeed;

    if (this.drivingVehicle) {
      const vRig = this.vehicles[this.drivingVehicle];
      vRig.root.position.set(this.playerPos.x, Math.max(0, groundY - 0.01), this.playerPos.z);
      vRig.root.rotation.y = this.playerYaw;
      this.aizah.root.position.set(this.playerPos.x, groundY + 0.25, this.playerPos.z);
      this.aizah.root.rotation.y = this.playerYaw;
      updateHumanoidPose(this.aizah, this.aizahAnim, {
        dt,
        elapsed: this.elapsedSec,
        rawSpeed: 0,
        maxSpeed,
        mode: 'drive',
        carryingCat: this.carriedCat !== null,
        isToddler: true,
        headingYaw: this.playerYaw,
      });
      if (rawSpeed > 0.1) {
        vRig.wheels.forEach((w) => {
          w.rotation.x += dt * (rawSpeed * 2.8);
        });
      }
      const flash = Math.sin(this.elapsedSec * 12) > 0;
      vRig.sirenLeft.emissiveIntensity = flash ? 1.5 : 0.2;
      vRig.sirenRight.emissiveIntensity = flash ? 0.2 : 1.5;
    } else {
      this.aizah.root.position.set(this.playerPos.x, groundY, this.playerPos.z);
      this.aizah.root.rotation.y = this.playerYaw;

      if (rawSpeed > 0.25) {
        this.footstepAccum += dt * (rawSpeed / maxSpeed);
        if (this.footstepAccum >= 0.36) {
          this.footstepAccum = 0;
          gameAudio.playFootstep(!isInsideHouse(this.playerPos.x, this.playerPos.z));
        }
      }

      const mode: HumanoidPoseMode =
        this.screenState === 'title' ? 'wave' : rawSpeed > 0.1 ? 'walk' : 'idle';
      updateHumanoidPose(this.aizah, this.aizahAnim, {
        dt,
        elapsed: this.elapsedSec,
        rawSpeed,
        maxSpeed,
        mode,
        carryingCat: this.carriedCat !== null,
        holdingHandSide: this.leadingParent ? 'right' : null,
        isToddler: true,
        headingYaw: this.playerYaw,
      });
    }
  }

  private updateParents(dt: number): void {
    const ayahSched = resolveAyahRoutine(this.saveData.gameMinutes, this.saveData.weather, this.manualAyahOutfit);
    const ibuSched = resolveIbuRoutine(this.saveData.gameMinutes, this.saveData.weather, this.manualIbuOutfit);

    if (this.saveData.ayahOutfit !== ayahSched.outfit && !this.manualAyahOutfit) {
      this.saveData.ayahOutfit = ayahSched.outfit;
      this.ayah.applyOutfit(ayahSched.outfit);
    }
    if (this.saveData.ibuOutfit !== ibuSched.outfit && !this.manualIbuOutfit) {
      this.saveData.ibuOutfit = ibuSched.outfit;
      this.ibu.applyOutfit(ibuSched.outfit);
    }

    // Update Ayah
    if (this.leadingParent === 'ayah') {
      this.ayah.root.visible = true;
      this.ayahStatus = 'Bergandengan tangan dengan Aizah';
      this.moveNpcToFollowPlayer(this.ayah, this.ayahAnim, this.ayahPos, (y) => (this.ayahYaw = y), this.ayahYaw, dt, 1.3);
    } else if (ayahSched.offMap) {
      this.ayah.root.visible = false;
      this.ayahStatus = ayahSched.label;
    } else {
      this.ayah.root.visible = true;
      const diningJoin = this.familyDiningActive && ayahSched.activity !== 'praying';
      const targetX = diningJoin ? WORLD_SPOTS.livingRoomDiningAyah.x : ayahSched.targetX;
      const targetZ = diningJoin ? WORLD_SPOTS.livingRoomDiningAyah.z : ayahSched.targetZ;
      this.ayahStatus = diningJoin ? 'Makan bersama Aizah sambil nonton TV' : ayahSched.label;
      const tKey = `${targetX.toFixed(1)},${targetZ.toFixed(1)}`;
      if (tKey !== this.ayahLastTarget) {
        this.ayahLastTarget = tKey;
        this.ayahPath = findPath(
          { x: this.ayahPos.x, z: this.ayahPos.z },
          { x: targetX, z: targetZ },
          this.saveData.doorsOpen,
          { ignoreDoors: true },
        ).points;
      }
      const idlePose: HumanoidPoseMode = diningJoin
        ? 'eat_tv'
        : ayahSched.activity === 'praying'
          ? 'pray'
          : ayahSched.activity === 'eating'
            ? 'eat_tv'
            : ayahSched.activity === 'watching_tv'
              ? 'sit_tv'
              : ayahSched.activity === 'sleeping'
                ? 'sleep'
                : 'idle';
      const faceYaw =
        idlePose === 'eat_tv' || idlePose === 'sit_tv' ? Math.PI / 2 : undefined;
      this.stepNpcAlongPath(
        this.ayah,
        this.ayahAnim,
        this.ayahPos,
        this.ayahPath,
        (y) => (this.ayahYaw = y),
        this.ayahYaw,
        dt,
        idlePose,
        1.3,
        faceYaw,
        WORLD_SPOTS.ortuBedSleepAyah,
      );
      this.ayah.root.visible =
        this.sceneMode === 'exterior' || isInsideHouse(this.ayahPos.x, this.ayahPos.z);
    }

    // Update Ibu
    if (this.leadingParent === 'ibu') {
      this.ibu.root.visible = true;
      this.ibuStatus = 'Bergandengan tangan dengan Aizah';
      this.moveNpcToFollowPlayer(this.ibu, this.ibuAnim, this.ibuPos, (y) => (this.ibuYaw = y), this.ibuYaw, dt, 2.9);
    } else {
      const diningJoin = this.familyDiningActive;
      const targetX = diningJoin ? WORLD_SPOTS.livingRoomDiningIbu.x : ibuSched.targetX;
      const targetZ = diningJoin ? WORLD_SPOTS.livingRoomDiningIbu.z : ibuSched.targetZ;
      this.ibuStatus = diningJoin ? 'Makan bersama Aizah sambil nonton TV' : ibuSched.label;
      const tKey = `${targetX.toFixed(1)},${targetZ.toFixed(1)}`;
      if (tKey !== this.ibuLastTarget) {
        this.ibuLastTarget = tKey;
        this.ibuPath = findPath(
          { x: this.ibuPos.x, z: this.ibuPos.z },
          { x: targetX, z: targetZ },
          this.saveData.doorsOpen,
          { ignoreDoors: true },
        ).points;
      }
      const idlePose: HumanoidPoseMode = diningJoin
        ? 'eat_tv'
        : ibuSched.activity === 'eating'
          ? 'eat_tv'
          : ibuSched.activity === 'watching_tv'
            ? 'sit_tv'
            : ibuSched.activity === 'cooking'
              ? 'cook'
              : ibuSched.activity === 'sleeping'
                ? 'sleep'
                : 'idle';
      const faceYaw =
        idlePose === 'eat_tv' || idlePose === 'sit_tv' ? Math.PI / 2 : undefined;
      this.stepNpcAlongPath(
        this.ibu,
        this.ibuAnim,
        this.ibuPos,
        this.ibuPath,
        (y) => (this.ibuYaw = y),
        this.ibuYaw,
        dt,
        idlePose,
        2.9,
        faceYaw,
        WORLD_SPOTS.ortuBedSleepIbu,
      );
      this.ibu.root.visible =
        this.sceneMode === 'exterior' || isInsideHouse(this.ibuPos.x, this.ibuPos.z);
    }
  }

  private moveNpcToFollowPlayer(
    rig: HumanoidRig,
    anim: ActorAnimState,
    pos: THREE.Vector3,
    setYaw: (y: number) => void,
    currentYaw: number,
    dt: number,
    seedOffset: number,
  ): void {
    const sideX = this.playerPos.x + Math.cos(this.playerYaw) * 0.68;
    const sideZ = this.playerPos.z - Math.sin(this.playerYaw) * 0.68;
    const dx = sideX - pos.x;
    const dz = sideZ - pos.z;
    const dist = Math.hypot(dx, dz);
    let rawSpeed = 0;
    let nextYaw = currentYaw;
    if (dist > 0.16) {
      const desiredSpd = THREE.MathUtils.clamp(dist * 3.4, 0.5, 2.35);
      const step = Math.min(dist, desiredSpd * dt);
      pos.x += (dx / dist) * step;
      pos.z += (dz / dist) * step;
      nextYaw = dampAngle(currentYaw, Math.atan2(dx, dz), 9, dt);
      rawSpeed = step / Math.max(dt, 0.001);
    } else {
      nextYaw = dampAngle(currentYaw, this.playerYaw, 8, dt);
    }
    setYaw(nextYaw);
    const gy = getGroundHeightAt(pos.x, pos.z);
    rig.root.position.set(pos.x, gy, pos.z);
    rig.root.rotation.y = nextYaw;

    updateHumanoidPose(rig, anim, {
      dt,
      elapsed: this.elapsedSec,
      rawSpeed,
      maxSpeed: 2.35,
      mode: rawSpeed > 0.08 ? 'walk' : 'idle',
      holdingHandSide: 'left',
      seedOffset,
      headingYaw: nextYaw,
    });
  }

  private stepNpcAlongPath(
    rig: HumanoidRig,
    anim: ActorAnimState,
    pos: THREE.Vector3,
    path: Point2D[],
    setYaw: (y: number) => void,
    currentYaw: number,
    dt: number,
    idlePose: HumanoidPoseMode,
    seedOffset: number,
    faceYawWhenIdle?: number,
    sleepAnchor?: { x: number; y: number; z: number },
  ): void {
    const maxNpcSpeed = 1.55;
    let rawSpeed = 0;
    let nextYaw = currentYaw;

    if (path.length > 0) {
      const target = path[0];
      const dx = target.x - pos.x;
      const dz = target.z - pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= 0.15) {
        path.shift();
      } else {
        const isFinal = path.length === 1;
        const speedScale = isFinal ? THREE.MathUtils.clamp(dist / 0.5, 0.4, 1) : 1;
        const step = Math.min(dist, maxNpcSpeed * speedScale * dt);
        pos.x += (dx / dist) * step;
        pos.z += (dz / dist) * step;
        nextYaw = dampAngle(currentYaw, Math.atan2(dx, dz), 9, dt);
        rawSpeed = step / Math.max(dt, 0.001);
      }
    } else if (idlePose === 'sleep' && sleepAnchor) {
      nextYaw = 0;
    } else if (faceYawWhenIdle !== undefined) {
      nextYaw = dampAngle(currentYaw, faceYawWhenIdle, 7, dt);
    }

    setYaw(nextYaw);
    const isSleepingOnBed = path.length === 0 && rawSpeed < 0.08 && idlePose === 'sleep' && !!sleepAnchor;
    if (isSleepingOnBed && sleepAnchor) {
      rig.root.position.set(sleepAnchor.x, sleepAnchor.y, sleepAnchor.z);
      rig.root.rotation.y = 0;
    } else {
      const gy = getGroundHeightAt(pos.x, pos.z);
      const seatLift = rawSpeed < 0.08 && (idlePose === 'eat_tv' || idlePose === 'sit_tv') ? 0.07 : 0;
      rig.root.position.set(pos.x, gy + seatLift, pos.z);
      rig.root.rotation.y = nextYaw;
    }

    updateHumanoidPose(rig, anim, {
      dt,
      elapsed: this.elapsedSec,
      rawSpeed,
      maxSpeed: maxNpcSpeed,
      mode: rawSpeed > 0.08 ? 'walk' : idlePose,
      seedOffset,
      headingYaw: nextYaw,
    });
  }

  private updateCats(dt: number): void {
    const catIds: CatId[] = ['kucing_oren', 'kucing_putih'];
    const isNightSleep = isBedtimeHour(this.saveData.gameMinutes);

    for (const id of catIds) {
      const rig = this.cats[id];
      const st = this.catStates[id];
      const anim = this.catAnim[id];
      const seedOffset = id === 'kucing_oren' ? 0 : 2.1;

      if (this.carriedCat === id) {
        rig.root.visible = true;
        const forwardX = Math.sin(this.playerYaw) * 0.27;
        const forwardZ = Math.cos(this.playerYaw) * 0.27;
        const baseY = this.drivingVehicle
          ? 0.65
          : getGroundHeightAt(this.playerPos.x, this.playerPos.z) + 0.44;
        rig.root.position.set(this.playerPos.x + forwardX, baseY, this.playerPos.z + forwardZ);
        rig.root.rotation.y = this.playerYaw + Math.PI / 2;
        updateCatPose(rig, anim, {
          dt,
          elapsed: this.elapsedSec,
          rawSpeed: 0,
          activity: 'carried',
          isCarried: true,
          seedOffset,
        });
        continue;
      }

      // Automatic 21:00 bedtime: both cats head inside to sleep in Indoor Rumah Kucing!
      if (isNightSleep) {
        const tx = WORLD_SPOTS.catHouseIndoor.x - 0.04;
        const tz = WORLD_SPOTS.catHouseIndoor.z + (id === 'kucing_oren' ? -0.1 : 0.1);
        if (st.activity !== 'sleeping_cat_house' || Math.hypot(st.targetX - tx, st.targetZ - tz) > 0.35) {
          st.activity = 'sleeping_cat_house';
          st.targetX = tx;
          st.targetZ = tz;
          st.timer = 30;
          st.path = findPath({ x: st.pos.x, z: st.pos.z }, { x: tx, z: tz }, this.saveData.doorsOpen, {
            ignoreDoors: true,
          }).points;
        }
      } else {
        // Rain shelter override
        if (this.saveData.weather === 'hujan' && !isInsideHouse(st.pos.x, st.pos.z) && st.activity !== 'sheltering') {
          st.activity = 'sheltering';
          st.targetX = WORLD_SPOTS.catHouseIndoor.x - 0.04;
          st.targetZ = WORLD_SPOTS.catHouseIndoor.z + (id === 'kucing_oren' ? -0.1 : 0.1);
          st.path = findPath({ x: st.pos.x, z: st.pos.z }, { x: st.targetX, z: st.targetZ }, this.saveData.doorsOpen, {
            ignoreDoors: true,
          }).points;
          st.timer = 14;
        }

        st.timer -= dt;
        if (st.timer <= 0) {
          const modes: CatRoutineState['activity'][] =
            this.saveData.weather === 'hujan'
              ? ['sleeping_cat_house', 'sleeping_indoor', 'sheltering']
              : ['sleeping_cat_house', 'sleeping_tree', 'sleeping_indoor', 'eating', 'running', 'playing_critter'];
          const nextAct = modes[Math.floor(Math.random() * modes.length)];
          st.activity = nextAct;
          st.timer = 8 + Math.random() * 7;

          let tx = 2.0;
          let tz = 3.5;
          if (nextAct === 'sleeping_cat_house') {
            const useIndoor = this.saveData.weather === 'hujan' || this.sceneMode === 'interior';
            const anchor = useIndoor ? WORLD_SPOTS.catHouseIndoor : WORLD_SPOTS.catHouseOutdoor;
            tx = anchor.x + (useIndoor ? -0.04 : id === 'kucing_oren' ? -0.1 : 0.1);
            tz = anchor.z + (useIndoor ? (id === 'kucing_oren' ? -0.1 : 0.1) : -0.04);
          } else if (nextAct === 'sleeping_tree') {
            tx = WORLD_SPOTS.shadeTree.x + (id === 'kucing_oren' ? -0.65 : 0.55);
            tz = WORLD_SPOTS.shadeTree.z + 0.85;
          } else if (nextAct === 'sleeping_indoor') {
            tx = WORLD_SPOTS.catIndoorNap.x - 0.45;
            tz = WORLD_SPOTS.catIndoorNap.z + (id === 'kucing_oren' ? -0.25 : 0.25);
          } else if (nextAct === 'eating') {
            tx = WORLD_SPOTS.catFoodBowls.x + (id === 'kucing_oren' ? 0 : 0.22);
            tz = WORLD_SPOTS.catFoodBowls.z + 0.36;
          } else if (nextAct === 'playing_critter') {
            const targetCritter = id === 'kucing_oren' ? this.critters.butterfly.position : this.critters.frog.position;
            tx = THREE.MathUtils.clamp(targetCritter.x, -4.5, 5.5);
            tz = THREE.MathUtils.clamp(targetCritter.z, -2.5, 6.8);
          } else {
            tx = -2.5 + Math.random() * 7.2;
            tz = 2.2 + Math.random() * 4.6;
          }
          st.targetX = tx;
          st.targetZ = tz;
          st.path = findPath({ x: st.pos.x, z: st.pos.z }, { x: tx, z: tz }, this.saveData.doorsOpen, {
            ignoreDoors: true,
          }).points;
        }
      }

      let rawSpeed = 0;
      if (st.path.length > 0) {
        const pt = st.path[0];
        const dx = pt.x - st.pos.x;
        const dz = pt.z - st.pos.z;
        const dist = Math.hypot(dx, dz);
        if (dist <= 0.14) {
          st.path.shift();
        } else {
          const spd = st.activity === 'running' || st.activity === 'playing_critter' ? 1.8 : 1.05;
          const step = Math.min(dist, spd * dt);
          st.pos.x += (dx / dist) * step;
          st.pos.z += (dz / dist) * step;
          st.yaw = dampAngle(st.yaw, Math.atan2(dx, dz), 10, dt);
          rawSpeed = step / Math.max(dt, 0.001);
        }
      }

      const inCatHouseRest = st.activity === 'sleeping_cat_house' && st.path.length === 0 && rawSpeed < 0.06;
      const restX = inCatHouseRest ? st.targetX : st.pos.x;
      const restZ = inCatHouseRest ? st.targetZ : st.pos.z;
      const baseGy = getGroundHeightAt(restX, restZ);
      const gy = inCatHouseRest ? baseGy + 0.15 : baseGy;
      if (inCatHouseRest) {
        st.yaw = isInsideHouse(restX, restZ) ? -Math.PI / 2 : 0;
      }
      rig.root.position.set(restX, gy, restZ);
      rig.root.rotation.y = st.yaw;
      rig.root.visible =
        this.sceneMode === 'exterior' || isInsideHouse(restX, restZ);

      updateCatPose(rig, anim, {
        dt,
        elapsed: this.elapsedSec,
        rawSpeed,
        activity: st.activity,
        isCarried: false,
        seedOffset,
      });
    }
  }

  private updateCritters(dt: number): void {
    // Fluttering yellow butterfly over front lawn
    const t = this.elapsedSec;
    this.critters.butterfly.position.set(
      1.8 + Math.sin(t * 0.75) * 2.1,
      0.58 + Math.sin(t * 3.8) * 0.16,
      4.8 + Math.cos(t * 0.55) * 1.4,
    );
    this.critters.butterfly.rotation.y = Math.atan2(Math.cos(t * 0.75) * 2.1, -Math.sin(t * 0.55) * 1.4);
    const flap = Math.sin(t * 20) * 0.65;
    this.critters.butterflyWings[0].rotation.y = flap;
    this.critters.butterflyWings[1].rotation.y = -flap;

    // Hopping green frog near side garden
    const hopPhase = (t * 0.6) % 1;
    const hopArc = hopPhase < 0.35 ? Math.sin((hopPhase / 0.35) * Math.PI) * 0.24 : 0;
    this.critters.frog.position.set(
      3.8 + Math.sin(t * 0.35) * 1.2,
      hopArc,
      -0.2 + Math.cos(t * 0.35) * 1.2,
    );
    this.critters.frog.rotation.y = t * 0.35;
    void dt;
  }

  private updateDoors(dt: number): void {
    for (const rig of Object.values(this.world.doors)) {
      const target = rig.targetOpen ? 1 : 0;
      if (Math.abs(rig.currentFactor - target) > 0.002) {
        rig.currentFactor = THREE.MathUtils.damp(rig.currentFactor, target, 8, dt);
        for (const p of rig.pivots) {
          p.pivot.rotation.y = p.openAngle * rig.currentFactor;
        }
      }
    }
  }

  private updateRain(dt: number): void {
    if (!this.rainPoints.visible) return;
    const arr = this.rainPositions;
    for (let i = 0; i < arr.length; i += 3) {
      arr[i + 1] -= dt * 13.5;
      arr[i] -= dt * 1.4;
      if (arr[i + 1] < 0) {
        arr[i + 1] = 10.5 + Math.random() * 2;
        arr[i] = (Math.random() - 0.5) * 18;
      }
    }
    this.rainPoints.geometry.attributes.position.needsUpdate = true;
  }

  private applyLighting(): void {
    const L = computeLightingState(this.saveData.gameMinutes, this.saveData.weather);
    const isRain = this.saveData.weather === 'hujan';
    const isOvercast = this.saveData.weather === 'mendung';
    const hour = this.saveData.gameMinutes / 60;
    const isGolden = (hour >= 5.2 && hour <= 7.8) || (hour >= 16.0 && hour <= 18.6);

    if (this.sceneMode === 'interior') {
      // Cozy architectural studio backdrop when inside the dedicated Interior Page
      const indoorBg = L.isNight ? 0x1d1816 : isGolden ? 0xe4d2be : 0xe9dfd2;
      _color.setHex(indoorBg);
      (this.scene.background as THREE.Color).copy(_color);
      if (this.scene.fog instanceof THREE.Fog) {
        this.scene.fog.color.setHex(indoorBg);
        this.scene.fog.near = 48;
        this.scene.fog.far = 135;
      }
      this.sunLight.color.setHex(L.isNight ? 0xffdfb8 : 0xfff3de);
      this.sunLight.intensity = L.isNight ? 0.65 : 0.92;
      this.hemiLight.intensity = L.isNight ? 0.56 : 0.78;
      this.fillLight.intensity = L.isNight ? 0.34 : 0.44;
      this.scene.environmentIntensity = L.isNight ? 0.48 : 0.68;
    } else {
      _color.setHex(L.skyHex);
      (this.scene.background as THREE.Color).copy(_color);
      if (this.scene.fog instanceof THREE.Fog) {
        this.scene.fog.color.setHex(L.fogHex);
        this.scene.fog.near = 28;
        this.scene.fog.far = 84;
      }
      this.sunLight.color.setHex(L.sunColorHex);
      this.sunLight.intensity = L.sunIntensity * 1.15;
      this.hemiLight.intensity = L.hemiIntensity;
      this.fillLight.intensity = L.isNight ? 0.14 : isRain ? 0.22 : 0.34;
      this.scene.environmentIntensity = L.isNight ? 0.32 : isRain ? 0.52 : 0.65;
    }

    const r = 22;
    this.sunLight.position.set(
      Math.cos(L.sunAzimuthRad) * Math.cos(L.sunElevationRad) * r,
      Math.max(4, Math.sin(L.sunElevationRad) * r),
      Math.sin(L.sunAzimuthRad) * Math.cos(L.sunElevationRad) * r,
    );

    // Sync GTA-style procedural atmospheric sky dome shader uniforms
    const u = this.skyDomeMat.uniforms;
    u.uTime.value = this.elapsedSec;
    u.uSunDir.value.copy(this.sunLight.position).normalize();
    u.uSunColor.value.setHex(L.sunColorHex);
    if (L.isNight) {
      u.uTopColor.value.setHex(0x060b18);
      u.uHorizonColor.value.setHex(0x16243d);
      u.uCloudColor.value.setHex(0x23324a);
      u.uCloudDensity.value = isRain ? 0.82 : 0.32;
      u.uStarIntensity.value = isRain ? 0.08 : 0.95;
    } else if (isRain) {
      u.uTopColor.value.setHex(0x3a495c);
      u.uHorizonColor.value.setHex(0x7c8b9c);
      u.uCloudColor.value.setHex(0x5d6a7a);
      u.uCloudDensity.value = 0.88;
      u.uStarIntensity.value = 0.0;
    } else if (isGolden) {
      u.uTopColor.value.setHex(0x28568f);
      u.uHorizonColor.value.setHex(0xf2a16b);
      u.uCloudColor.value.setHex(0xffcca3);
      u.uCloudDensity.value = isOvercast ? 0.65 : 0.44;
      u.uStarIntensity.value = 0.08;
    } else {
      u.uTopColor.value.setHex(isOvercast ? 0x5c7c9c : 0x2268ba);
      u.uHorizonColor.value.setHex(isOvercast ? 0xb5c6d4 : 0xc0e1f7);
      u.uCloudColor.value.setHex(isOvercast ? 0xd9e0e6 : 0xffffff);
      u.uCloudDensity.value = isOvercast ? 0.72 : 0.42;
      u.uStarIntensity.value = 0.0;
    }

    const indoorBoost = this.sceneMode === 'interior' ? Math.max(L.indoorLightIntensity, 0.92) : L.indoorLightIntensity;
    for (const pl of this.world.indoorLights) {
      pl.intensity = indoorBoost;
    }
    this.world.porchLight.intensity = L.isNight || isRain ? 1.65 : 0.35;
    for (const lm of this.world.lampMaterials) {
      lm.emissiveIntensity = L.isNight ? 1.45 : isGolden || isRain ? 0.72 : 0.25;
    }

    // Glossy wet asphalt / stone reflections during rain (classic GTA rain sheen!)
    this.world.wetSurfaces.forEach((surf, idx) => {
      // Index 0 is lawn grass (stays matte-damp), indices >= 1 are stone path, asphalt road & sidewalk
      surf.roughness = isRain ? (idx === 0 ? 0.56 : 0.14) : idx === 0 ? 0.92 : 0.82;
    });
  }

  private updateRoofVisibility(): void {
    const inside = isInsideHouse(this.playerPos.x, this.playerPos.z);
    const shouldHide =
      this.screenState === 'playing' &&
      (this.sceneMode === 'interior' || this.roofForceHidden || (this.settings.autoRoofCutaway && inside));
    this.roofCurrentlyHidden = shouldHide;
    this.world.roofGroup.visible = !shouldHide;
  }

  private updateCamera(dt: number): void {
    if (this.screenState === 'title') {
      // Live GTA-style cinematic establishing shot framing the asphalt street, streetlamps, clearcoat cars, stucco house & sky
      this.titleAngle += dt * 0.1;
      const cx = -2.2 + Math.sin(this.titleAngle) * 1.6;
      const cz = 14.6 + Math.cos(this.titleAngle) * 0.55;
      this.camera.position.set(cx, 4.35, cz);
      this.camera.lookAt(0.15, 1.55, 0.8);
      if (Math.abs(this.camera.fov - 44) > 0.05) {
        this.camera.fov = 44;
        this.camera.updateProjectionMatrix();
      }
      return;
    }

    // Dynamic GTA speed-reactive FOV surge (subtle expansion while driving toy cars!)
    const targetFov = this.drivingVehicle
      ? 46 + THREE.MathUtils.clamp(this.lastPlayerSpeed / 3.55, 0, 1) * 5.5
      : 44 + THREE.MathUtils.clamp(this.lastPlayerSpeed / 2.35, 0, 1) * 1.5;
    if (Math.abs(this.camera.fov - targetFov) > 0.04) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 5.5, dt);
      this.camera.updateProjectionMatrix();
    }

    // Smooth cinematic GTA third-person follow camera (or wide dual-bedroom framing while sleeping!)
    const isSleepingBed =
      (this.playerActivity === 'sleeping_aizah' || this.playerActivity === 'sleeping_ortu') &&
      this.activityTimer === 0;
    const isSwinging = this.playerActivity === 'swinging';
    const lookAhead = this.drivingVehicle ? 0.85 : this.lastPlayerSpeed > 0.3 ? 0.35 : 0.0;
    const desiredTargetX = isSleepingBed
      ? 0.0
      : isSwinging
        ? 5.0
        : this.playerPos.x + Math.sin(this.playerYaw) * lookAhead;
    const desiredTargetY = isSleepingBed ? 0.72 : isSwinging ? 1.05 : this.drivingVehicle ? 0.92 : 0.88;
    const desiredTargetZ = isSleepingBed
      ? -8.45
      : isSwinging
        ? this.aizah.root.position.z
        : this.playerPos.z + Math.cos(this.playerYaw) * lookAhead;
    const dampK = 1 - Math.exp(-7 * dt);
    this.camTarget.x += (desiredTargetX - this.camTarget.x) * dampK;
    this.camTarget.y += (desiredTargetY - this.camTarget.y) * dampK;
    this.camTarget.z += (desiredTargetZ - this.camTarget.z) * dampK;

    const horiz = Math.cos(this.camPitch) * this.camDist;
    const offsetX = Math.sin(this.camYaw) * horiz;
    const offsetY = Math.sin(this.camPitch) * this.camDist;
    const offsetZ = Math.cos(this.camYaw) * horiz;

    _v3A.set(this.camTarget.x + offsetX, this.camTarget.y + offsetY, this.camTarget.z + offsetZ);
    // Keep camera comfortably above ground
    _v3A.y = Math.max(1.25, _v3A.y);
    _v3B.copy(this.camera.position).lerp(_v3A, 1 - Math.exp(-10 * dt));
    this.camera.position.copy(_v3B);
    this.camera.lookAt(this.camTarget);
  }

  private emitHud(): void {
    const zone = getZoneAt(this.playerPos.x, this.playerPos.z);
    this.onHudUpdate({
      gameMinutes: this.saveData.gameMinutes,
      dayNumber: this.saveData.dayNumber,
      weather: this.saveData.weather,
      zone,
      zoneLabel: ZONE_LABELS[zone],
      playerActivity: this.playerActivity,
      carriedCat: this.carriedCat,
      leadingParent: this.leadingParent,
      drivingVehicle: this.drivingVehicle,
      roofHidden: this.roofCurrentlyHidden,
      sceneMode: this.sceneMode,
      sceneTransition: this.sceneTransition,
      tvOn: this.saveData.tvOn,
      ayahStatus: this.ayahStatus,
      ibuStatus: this.ibuStatus,
      aizahOutfit: this.saveData.aizahOutfit,
      ayahOutfit: this.saveData.ayahOutfit,
      ibuOutfit: this.saveData.ibuOutfit,
      selectedTarget: this.selectedTarget,
      activeInvitation: this.activeInvitation,
      dialogue: this.settings.audio.subtitlesEnabled ? this.dialogue : null,
      privacyMode: this.privacyMode,
      wardrobeOpen: this.wardrobeOpen,
      cookingMealReady: this.cookingMealReady,
    });
  }

  public dispose(): void {
    this.disposed = true;
    this.clearTransitionTimers();
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.cleanupListeners();
    this.textures.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}

export const INITIAL_HUD_SNAPSHOT: HudSnapshot = {
  gameMinutes: DEFAULT_SAVE_DATA.gameMinutes,
  dayNumber: DEFAULT_SAVE_DATA.dayNumber,
  weather: DEFAULT_SAVE_DATA.weather,
  zone: 'halaman_depan',
  zoneLabel: ZONE_LABELS.halaman_depan,
  playerActivity: 'free',
  carriedCat: null,
  leadingParent: null,
  drivingVehicle: null,
  roofHidden: false,
  sceneMode: 'exterior',
  sceneTransition: null,
  tvOn: true,
  ayahStatus: 'Di rumah',
  ibuStatus: 'Di rumah',
  aizahOutfit: DEFAULT_SAVE_DATA.aizahOutfit,
  ayahOutfit: DEFAULT_SAVE_DATA.ayahOutfit,
  ibuOutfit: DEFAULT_SAVE_DATA.ibuOutfit,
  selectedTarget: null,
  activeInvitation: null,
  dialogue: null,
  privacyMode: 'none',
  wardrobeOpen: 'none',
  cookingMealReady: false,
};
