import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CricketAudio } from './audio';
import {
  applyTeamToRig,
  createStadium,
  createStickmanRig,
  createStumpsSet,
  resetStumps,
  shatterStumps,
  type StadiumBundle,
  type StickmanRig,
  type StumpsSet,
} from './models';
import {
  createBallTexture,
  createOutfieldTexture,
  createPitchTexture,
  createSkyDomeTexture,
  createSoftShadowTexture,
  createSponsorBoardTexture,
  createWoodBatTexture,
} from './textures';
import {
  TEAMS,
  type BallEvent,
  type BallOutcomeBanner,
  type CameraAngle,
  type CareerStats,
  type DeliveryType,
  type GameMode,
  type HudSnapshot,
  type MatchFormat,
  type MatchSummary,
  type PlayPhase,
  type ScreenMode,
  type ShotIntent,
  type TeamConfig,
  type TimeOfDay,
} from './types';

// Pre-allocated math helpers (zero GC inside animation loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _camTargetPos = new THREE.Vector3();
const _camTargetLook = new THREE.Vector3();
const _camCurrentLook = new THREE.Vector3();
const _trailColor = new THREE.Color();

const STUMPS_STRIKER_Z = 10.6;
const STUMPS_BOWLER_Z = -10.6;
const BATSMAN_Z = 9.5;
const NON_STRIKER_Z = -9.6;
const BOWLER_START_Z = -16.8;
const BOWLER_RELEASE_Z = -10.1;
const BOUNDARY_RADIUS = 57.5;
const GRAVITY = -19.6;

const STORAGE_KEY = 'stickman_cricket_pro_stats_v1';

const DELIVERY_META: Record<DeliveryType, { label: string; speedMin: number; speedMax: number; spin: number; swing: number }> = {
  fast: { label: 'Express Fast', speedMin: 138, speedMax: 149, spin: 0.2, swing: 0.4 },
  swing: { label: 'Outswinger', speedMin: 128, speedMax: 139, spin: 0.1, swing: 3.4 },
  spin: { label: 'Leg Spin', speedMin: 82, speedMax: 95, spin: 4.5, swing: 0.2 },
  yorker: { label: 'Toe Yorker', speedMin: 135, speedMax: 146, spin: 0.0, swing: 0.6 },
  bouncer: { label: 'Short Bouncer', speedMin: 134, speedMax: 145, spin: 0.1, swing: 0.2 },
};

const FIELDING_SPOTS: Array<[number, number]> = [
  [-11, 21],   // First slip / third man area (closer)
  [-23, 8],    // Point
  [-22, -12],  // Cover
  [-12, -26],  // Mid-off
  [12, -26],   // Mid-on
  [24, -10],   // Mid-wicket
  [22, 12],    // Square leg
  [-30, -34],  // Long-off
  [30, -34],   // Long-on
];

interface FielderAgent {
  rig: StickmanRig;
  home: THREE.Vector3;
  pos: THREE.Vector3;
  diving: number;
}

interface BurstParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  active: boolean;
}

export function loadCareerStats(): CareerStats {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw) as CareerStats;
  } catch {
    // ignore storage errors
  }
  return {
    matchesPlayed: 0,
    matchesWon: 0,
    highScore: 0,
    totalRuns: 0,
    totalSixes: 0,
    totalFours: 0,
    totalWickets: 0,
  };
}

function saveCareerStats(stats: CareerStats) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // ignore storage errors
  }
}

export class CricketGameEngine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private audio = new CricketAudio();

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private isSoftwareGl = false;
  private frameId = 0;
  private disposed = false;
  private clock = new THREE.Clock();
  private lastHudPush = 0;

  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private rimLight!: THREE.DirectionalLight;
  private stadium!: StadiumBundle;

  // Textures cached for cleanup & switching
  private maxAniso = 4;
  private shadowTex!: THREE.CanvasTexture;
  private batTex!: THREE.CanvasTexture;

  // Entities
  private batsman!: StickmanRig;
  private nonStriker!: StickmanRig;
  private bowler!: StickmanRig;
  private keeper!: StickmanRig;
  private umpire!: StickmanRig;
  private fielders: FielderAgent[] = [];
  private strikerStumps!: StumpsSet;
  private bowlerStumps!: StumpsSet;

  private ballMesh!: THREE.Mesh;
  private ballShadow!: THREE.Mesh;
  private pitchMarker!: THREE.Mesh;
  private pitchMarkerRing!: THREE.Mesh;

  // Ball trail ribbon (line strip)
  private trailPoints: THREE.Vector3[] = [];
  private trailLine!: THREE.Line;
  private trailGeo!: THREE.BufferGeometry;
  private trailMat!: THREE.LineBasicMaterial;
  private readonly MAX_TRAIL = 36;

  // Burst particles pool (for 4, 6, wicket)
  private particles: BurstParticle[] = [];

  // Core match state
  private screen: ScreenMode = 'menu';
  private phase: PlayPhase = 'pre_ball';
  private gameMode: GameMode = 'match';
  private matchFormat: MatchFormat = 2;
  private timeOfDay: TimeOfDay = 'night';
  private cameraAngle: CameraAngle = 'broadcast';

  private playerTeam: TeamConfig = TEAMS[0];
  private opponentTeam: TeamConfig = TEAMS[1];
  private innings: 1 | 2 = 1;
  private role: 'batting' | 'bowling' = 'batting';
  private target: number | null = null;

  private runs = 0;
  private wickets = 0;
  private maxWickets = 6;
  private legalBalls = 0;
  private totalBalls = 12;
  private fours = 0;
  private sixes = 0;
  private bestShotSpeed = 0;
  private thisOver: BallEvent[] = [];
  private firstInningsScore: { team: TeamConfig; runs: number; wickets: number; overs: string } | null = null;
  private summary: MatchSummary | null = null;

  private strikerIdx = 0;
  private nonStrikerIdx = 1;
  private bowlerIdx = 3;
  private strikerRuns = 0;
  private strikerBalls = 0;

  // Ball physics
  private ballPos = new THREE.Vector3(0, 1.9, BOWLER_RELEASE_Z);
  private ballVel = new THREE.Vector3();
  private ballBounced = false;
  private ballSpinX = 0;
  private ballSwingX = 0;
  private ballSpeedKmh = 136;
  private deliveryType: DeliveryType = 'fast';
  private deliveryTarget = new THREE.Vector3(0.05, 0.03, 5.4);
  private ballHitDistance = 0;
  private hitType: 'ground' | 'loft' | 'defend' | 'edge' = 'ground';
  private boundaryAwarded = false;
  private activeFielder: FielderAgent | null = null;
  private caughtChance = false;
  private fielderPickupTimer = 0;
  private returnOrigin = new THREE.Vector3();
  private returnProgress = 0;
  private ballHitTime = 0;
  private aiBatSwung = false;
  private aiSwingTiming = 0.7;

  // Player controls & timing
  private timingValue = 0;
  private timingDir = 1;
  private timingActive = false;
  private timingZoneStart = 0.62;
  private timingZoneEnd = 0.80;
  private shotIntent: ShotIntent = 'attack';
  private shotAimAngle = 0; // -1 (off side left) to +1 (leg side right)
  private shotDirLabel = 'Straight Drive';
  private playerSwungThisBall = false;
  private swingAnimTimer = 0;
  private swingType: ShotIntent = 'attack';
  private swingAim = 0;

  // Running between wickets
  private isRunning = false;
  private runProgress = 0;
  private runQueued = false;
  private pendingRuns = 0;
  private runsCompletedThisBall = 0;
  private batsmanAtEnd: 'striker' | 'nonstriker' = 'striker';
  private canRun = false;

  // Timers & Juice
  private phaseTimer = 0;
  private nextBallDelay = 0;
  private hitStopTimer = 0;
  private screenShake = 0;
  private menuOrbitAngle = 0;
  private umpireSignalTimer = 0;
  private umpireSignalKind: 'six' | 'out' = 'six';
  private banner: BallOutcomeBanner | null = null;
  private bannerSeq = 1;
  private bannerTimer = 0;
  private commentary = 'Welcome to the Stickman Cricket Pro League!';

  constructor(container: HTMLElement, onHudUpdate: (snapshot: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;

    this.initRenderer();
    this.initScene();
    this.initEntities();
    this.initParticles();
    this.bindEvents();
    this.applyTimeOfDay(this.timeOfDay);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.pushHud(true);
    this.startLoop();
  }

  private detectSoftwareGl(): boolean {
    try {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    } catch {
      return false;
    }
  }

  private initRenderer() {
    this.isSoftwareGl = this.detectSoftwareGl();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    this.container.appendChild(this.renderer.domElement);

    this.maxAniso = this.renderer.capabilities.getMaxAnisotropy();
  }

  private initScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x091426);
    this.scene.fog = new THREE.FogExp2(0x0b1930, 0.0052);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 420);
    this.camera.position.set(0, 5.2, 19.5);
    this.camera.lookAt(0, 1.0, -2.0);
    _camCurrentLook.set(0, 1.0, -2.0);

    // 3-Point Stadium Lighting Rig (warm key, cool hemi fill, crisp rim)
    this.hemiLight = new THREE.HemisphereLight(0x6b9de8, 0x163820, 0.85);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1d6, 2.1);
    this.sunLight.position.set(24, 38, 22);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 110;
    const d = 32;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);

    this.rimLight = new THREE.DirectionalLight(0x93c5fd, 0.95);
    this.rimLight.position.set(-22, 18, -28);
    this.scene.add(this.rimLight);

    // Stadium procedural assets
    const outfield = createOutfieldTexture(this.maxAniso);
    const pitchTex = createPitchTexture(this.maxAniso);
    const sponsorTex = createSponsorBoardTexture(this.maxAniso);
    const skyTex = createSkyDomeTexture(this.timeOfDay, this.maxAniso);
    this.stadium = createStadium(outfield.map, outfield.roughnessMap, pitchTex, sponsorTex, skyTex);
    this.scene.add(this.stadium.group);

    this.shadowTex = createSoftShadowTexture();
    this.batTex = createWoodBatTexture(this.maxAniso);
  }

  private initEntities() {
    // Stumps at both ends
    this.strikerStumps = createStumpsSet(STUMPS_STRIKER_Z);
    this.bowlerStumps = createStumpsSet(STUMPS_BOWLER_Z);
    this.scene.add(this.strikerStumps.group, this.bowlerStumps.group);

    // Batsman (player/batting team)
    this.batsman = createStickmanRig(this.playerTeam, {
      hasBat: true,
      hasHelmet: true,
      hasPads: true,
      batTexture: this.batTex,
      shadowTexture: this.shadowTex,
    });
    this.batsman.root.position.set(0.38, 0, BATSMAN_Z);
    this.batsman.root.rotation.y = Math.PI; // face bowler at -Z
    this.scene.add(this.batsman.root);

    // Non-striker batsman
    this.nonStriker = createStickmanRig(this.playerTeam, {
      hasBat: true,
      hasHelmet: true,
      hasPads: true,
      batTexture: this.batTex,
      shadowTexture: this.shadowTex,
    });
    this.nonStriker.root.position.set(-0.95, 0, NON_STRIKER_Z);
    this.nonStriker.root.rotation.y = 0; // face striker end
    this.scene.add(this.nonStriker.root);

    // Bowler
    this.bowler = createStickmanRig(this.opponentTeam, {
      shadowTexture: this.shadowTex,
    });
    this.bowler.root.position.set(0.55, 0, BOWLER_START_Z);
    this.bowler.root.rotation.y = 0; // face batsman (+Z)
    this.scene.add(this.bowler.root);

    // Wicketkeeper behind striker stumps
    this.keeper = createStickmanRig(this.opponentTeam, {
      hasPads: true,
      shadowTexture: this.shadowTex,
    });
    this.keeper.root.position.set(0, 0, STUMPS_STRIKER_Z + 3.1);
    this.keeper.root.rotation.y = Math.PI;
    this.scene.add(this.keeper.root);

    // Umpire behind bowler stumps
    this.umpire = createStickmanRig(this.opponentTeam, {
      isUmpire: true,
      shadowTexture: this.shadowTex,
    });
    this.umpire.root.position.set(-0.65, 0, STUMPS_BOWLER_Z - 2.6);
    this.umpire.root.rotation.y = 0;
    this.scene.add(this.umpire.root);

    // 9 Outfielders
    this.fielders = FIELDING_SPOTS.map(([fx, fz]) => {
      const rig = createStickmanRig(this.opponentTeam, {
        shadowTexture: this.shadowTex,
      });
      const home = new THREE.Vector3(fx, 0, fz);
      rig.root.position.copy(home);
      rig.root.lookAt(0, 0, BATSMAN_Z);
      this.scene.add(rig.root);
      return { rig, home, pos: home.clone(), diving: 0 };
    });

    // Cricket ball (slightly scaled up from real 3.6cm for crisp 3D read!)
    const ballTex = createBallTexture(this.maxAniso);
    const ballGeo = new THREE.SphereGeometry(0.11, 18, 14);
    const ballMat = new THREE.MeshPhysicalMaterial({
      map: ballTex,
      roughness: 0.24,
      metalness: 0.08,
      clearcoat: 0.85,
      clearcoatRoughness: 0.15,
    });
    this.ballMesh = new THREE.Mesh(ballGeo, ballMat);
    this.ballMesh.castShadow = true;
    this.ballMesh.position.copy(this.ballPos);
    this.scene.add(this.ballMesh);

    // Ground contact shadow directly beneath ball for accurate depth perception!
    const bsGeo = new THREE.PlaneGeometry(0.65, 0.65);
    bsGeo.rotateX(-Math.PI / 2);
    const bsMat = new THREE.MeshBasicMaterial({
      map: this.shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
    });
    this.ballShadow = new THREE.Mesh(bsGeo, bsMat);
    this.ballShadow.position.y = 0.028;
    this.scene.add(this.ballShadow);

    // Pitch bounce target marker (glowing disc + ring)
    const mkGeo = new THREE.CircleGeometry(0.28, 24);
    mkGeo.rotateX(-Math.PI / 2);
    const mkMat = new THREE.MeshBasicMaterial({
      color: 0x00ff88,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    this.pitchMarker = new THREE.Mesh(mkGeo, mkMat);
    this.pitchMarker.position.set(0.05, 0.032, 5.4);
    this.scene.add(this.pitchMarker);

    const ringGeo = new THREE.RingGeometry(0.36, 0.46, 28);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffd700,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    this.pitchMarkerRing = new THREE.Mesh(ringGeo, ringMat);
    this.pitchMarkerRing.position.set(0.05, 0.034, 5.4);
    this.scene.add(this.pitchMarkerRing);

    // Ball trajectory trail line
    const posArr = new Float32Array(this.MAX_TRAIL * 3);
    this.trailGeo = new THREE.BufferGeometry();
    this.trailGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
    this.trailGeo.setDrawRange(0, 0);
    this.trailMat = new THREE.LineBasicMaterial({
      color: 0xffd700,
      transparent: true,
      opacity: 0.78,
    });
    this.trailLine = new THREE.Line(this.trailGeo, this.trailMat);
    this.trailLine.frustumCulled = false;
    this.scene.add(this.trailLine);
  }

  private initParticles() {
    const pGeo = new THREE.BoxGeometry(0.18, 0.18, 0.06);
    for (let i = 0; i < 60; i++) {
      const pMat = new THREE.MeshBasicMaterial({ color: 0xffd700, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(pGeo, pMat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 1.5,
        active: false,
      });
    }
  }

  private spawnBurst(origin: THREE.Vector3, count: number, colors: number[]) {
    let spawned = 0;
    for (let i = 0; i < this.particles.length && spawned < count; i++) {
      const p = this.particles[i];
      if (!p.active) {
        p.active = true;
        p.life = 0;
        p.maxLife = 0.9 + Math.random() * 0.9;
        p.mesh.visible = true;
        p.mesh.position.copy(origin);
        p.mesh.scale.setScalar(0.8 + Math.random() * 0.9);
        (p.mesh.material as THREE.MeshBasicMaterial).color.setHex(colors[spawned % colors.length]);
        p.vel.set(
          (Math.random() - 0.5) * 14,
          4 + Math.random() * 10,
          (Math.random() - 0.5) * 14
        );
        spawned++;
      }
    }
  }

  private clearTrail() {
    this.trailPoints.length = 0;
    this.trailGeo.setDrawRange(0, 0);
  }

  private addTrailPoint(pos: THREE.Vector3) {
    this.trailPoints.push(pos.clone());
    if (this.trailPoints.length > this.MAX_TRAIL) {
      this.trailPoints.shift();
    }
    const attr = this.trailGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < this.trailPoints.length; i++) {
      const p = this.trailPoints[i];
      attr.setXYZ(i, p.x, p.y, p.z);
    }
    attr.needsUpdate = true;
    this.trailGeo.setDrawRange(0, this.trailPoints.length);
  }

  private bindEvents() {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    const dom = this.renderer.domElement;
    dom.addEventListener('webglcontextlost', this.handleContextLost);
    dom.addEventListener('webglcontextrestored', this.handleContextRestored);
  }

  private handleResize = () => {
    if (this.disposed) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  };

  private handleContextLost = (e: Event) => {
    e.preventDefault();
  };

  private handleContextRestored = () => {
    // Three.js restores resources automatically on modern browsers
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if (this.screen !== 'playing') return;
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
      if (this.role === 'bowling' && this.phase === 'pre_ball') {
        this.nudgeBowlingTarget(0.18, 0);
      } else {
        this.setShotAim(-0.78);
      }
    } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
      if (this.role === 'bowling' && this.phase === 'pre_ball') {
        this.nudgeBowlingTarget(-0.18, 0);
      } else {
        this.setShotAim(0.78);
      }
    } else if (e.code === 'ArrowUp' || e.code === 'KeyW') {
      if (this.role === 'bowling' && this.phase === 'pre_ball') {
        this.nudgeBowlingTarget(0, -0.65);
      } else {
        this.setShotAim(0);
        this.setShotIntent('loft');
      }
    } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
      if (this.role === 'bowling' && this.phase === 'pre_ball') {
        this.nudgeBowlingTarget(0, 0.65);
      } else {
        this.setShotIntent('defend');
      }
    } else if (e.code === 'Space' || e.code === 'Enter') {
      if (this.role === 'batting') {
        if (this.phase === 'pre_ball') this.triggerNextDelivery();
        else if (this.phase === 'ball_in_air') this.swingBat();
        else if (this.canRun) this.triggerRun();
      } else {
        if (this.phase === 'pre_ball') this.startPlayerBowl();
        else if (this.phase === 'bowler_runup') this.releasePlayerBowl();
      }
    } else if (e.code === 'KeyR' && this.canRun) {
      this.triggerRun();
    }
  };

  // --- Public UI API ---

  public unlockAudio() {
    this.audio.unlock();
  }

  public setMuted(muted: boolean) {
    this.audio.setMuted(muted);
    this.pushHud(true);
  }

  public setCameraAngle(angle: CameraAngle) {
    this.cameraAngle = angle;
    this.audio.playClick();
    this.pushHud(true);
  }

  public setTimeOfDay(mode: TimeOfDay) {
    this.timeOfDay = mode;
    this.applyTimeOfDay(mode);
    this.audio.playClick();
    this.pushHud(true);
  }

  private applyTimeOfDay(mode: TimeOfDay) {
    const newSky = createSkyDomeTexture(mode, this.maxAniso);
    this.stadium.setTimeOfDay(mode, newSky);

    if (mode === 'night') {
      this.scene.background = new THREE.Color(0x091426);
      (this.scene.fog as THREE.FogExp2).color.setHex(0x0b1930);
      (this.scene.fog as THREE.FogExp2).density = 0.005;
      this.sunLight.color.setHex(0xfff1d6);
      this.sunLight.intensity = 2.15;
      this.hemiLight.color.setHex(0x6b9de8);
      this.hemiLight.groundColor.setHex(0x163820);
      this.hemiLight.intensity = 0.85;
      this.rimLight.color.setHex(0x93c5fd);
      this.rimLight.intensity = 1.0;
    } else if (mode === 'sunset') {
      this.scene.background = new THREE.Color(0x4b2f45);
      (this.scene.fog as THREE.FogExp2).color.setHex(0x663a47);
      (this.scene.fog as THREE.FogExp2).density = 0.0046;
      this.sunLight.color.setHex(0xffb570);
      this.sunLight.intensity = 2.35;
      this.hemiLight.color.setHex(0xe89b72);
      this.hemiLight.groundColor.setHex(0x1d3b21);
      this.hemiLight.intensity = 0.9;
      this.rimLight.color.setHex(0xfdba74);
      this.rimLight.intensity = 1.05;
    } else {
      this.scene.background = new THREE.Color(0x6ba7e6);
      (this.scene.fog as THREE.FogExp2).color.setHex(0x9ec8f2);
      (this.scene.fog as THREE.FogExp2).density = 0.0036;
      this.sunLight.color.setHex(0xfffbe8);
      this.sunLight.intensity = 2.45;
      this.hemiLight.color.setHex(0x8bc4ff);
      this.hemiLight.groundColor.setHex(0x28542a);
      this.hemiLight.intensity = 1.0;
      this.rimLight.color.setHex(0xdbeafe);
      this.rimLight.intensity = 0.7;
    }
  }

  public setScreen(screen: ScreenMode) {
    this.audio.playClick();
    this.screen = screen;
    this.pushHud(true);
  }

  public setTeams(playerTeamId: string, opponentTeamId: string) {
    const p = TEAMS.find((t) => t.id === playerTeamId) || TEAMS[0];
    let o = TEAMS.find((t) => t.id === opponentTeamId) || TEAMS[1];
    if (o.id === p.id) {
      o = TEAMS.find((t) => t.id !== p.id)!;
    }
    this.playerTeam = p;
    this.opponentTeam = o;
    this.applyActiveTeamKits();
    this.audio.playClick();
    this.pushHud(true);
  }

  public startMatch(mode: GameMode, format: MatchFormat, batFirst: boolean) {
    this.audio.unlock();
    this.audio.playClick();
    this.gameMode = mode;
    this.matchFormat = mode === 'super_over' ? 1 : format;
    this.totalBalls = this.matchFormat * 6;
    this.maxWickets = mode === 'super_over' ? 2 : 6;
    this.summary = null;
    this.firstInningsScore = null;
    this.bestShotSpeed = 0;

    if (mode === 'chase') {
      // Quick chase: opponent set a competitive target!
      const basePerOver = 7 + Math.floor(Math.random() * 6);
      const targetRuns = this.matchFormat * basePerOver + Math.floor(Math.random() * 4);
      this.innings = 2;
      this.role = 'batting';
      this.target = targetRuns + 1;
      this.firstInningsScore = {
        team: this.opponentTeam,
        runs: targetRuns,
        wickets: 2,
        overs: `${this.matchFormat}.0`,
      };
    } else {
      this.innings = 1;
      this.role = batFirst ? 'batting' : 'bowling';
      this.target = null;
    }

    this.resetInningsState();
    this.screen = 'playing';
    this.showBanner(
      mode === 'super_over' ? 'SUPER OVER' : mode === 'chase' ? `CHASE ${this.target}` : 'MATCH ON',
      `${this.playerTeam.shortName} vs ${this.opponentTeam.shortName}`,
      'gold',
      1.6
    );
    this.commentary =
      this.role === 'batting'
        ? `${this.playerTeam.name} are batting. Swipe or press Hit to score!`
        : `${this.playerTeam.name} are bowling. Aim the pitch marker and bowl!`;
    this.pushHud(true);
  }

  public startSecondInnings() {
    this.audio.unlock();
    this.audio.playClick();
    this.innings = 2;
    this.role = this.role === 'batting' ? 'bowling' : 'batting';
    this.target = (this.firstInningsScore?.runs ?? 0) + 1;
    this.resetInningsState();
    this.screen = 'playing';
    this.showBanner('2ND INNINGS', `TARGET ${this.target}`, 'gold', 1.6);
    this.commentary =
      this.role === 'batting'
        ? `Chasing ${this.target} runs to win!`
        : `Defend ${this.target - 1} runs with the ball!`;
    this.pushHud(true);
  }

  public returnToMenu() {
    this.audio.playClick();
    this.screen = 'menu';
    this.phase = 'pre_ball';
    this.timingActive = false;
    this.canRun = false;
    this.banner = null;
    this.pushHud(true);
  }

  private resetInningsState() {
    this.runs = 0;
    this.wickets = 0;
    this.legalBalls = 0;
    this.fours = 0;
    this.sixes = 0;
    this.thisOver = [];
    this.strikerIdx = 0;
    this.nonStrikerIdx = 1;
    this.bowlerIdx = 3;
    this.strikerRuns = 0;
    this.strikerBalls = 0;
    this.applyActiveTeamKits();
    this.prepareNextBall();
  }

  private getBattingTeam(): TeamConfig {
    return this.role === 'batting' ? this.playerTeam : this.opponentTeam;
  }

  private getBowlingTeam(): TeamConfig {
    return this.role === 'bowling' ? this.playerTeam : this.opponentTeam;
  }

  private applyActiveTeamKits() {
    const batTeam = this.getBattingTeam();
    const bowlTeam = this.getBowlingTeam();
    applyTeamToRig(this.batsman, batTeam);
    applyTeamToRig(this.nonStriker, batTeam);
    applyTeamToRig(this.bowler, bowlTeam);
    applyTeamToRig(this.keeper, bowlTeam);
    this.fielders.forEach((f) => applyTeamToRig(f.rig, bowlTeam));
  }

  private prepareNextBall() {
    this.phase = 'pre_ball';
    this.phaseTimer = 0;
    this.ballBounced = false;
    this.boundaryAwarded = false;
    this.playerSwungThisBall = false;
    this.aiBatSwung = false;
    this.swingAnimTimer = 0;
    this.timingActive = false;
    this.timingValue = 0;
    this.timingDir = 1;
    this.canRun = false;
    this.isRunning = false;
    this.runQueued = false;
    this.runProgress = 0;
    this.pendingRuns = 0;
    this.runsCompletedThisBall = 0;
    this.batsmanAtEnd = 'striker';
    this.activeFielder = null;
    this.caughtChance = false;
    this.clearTrail();

    resetStumps(this.strikerStumps);
    resetStumps(this.bowlerStumps);

    // Reset character positions
    this.batsman.root.position.set(0.38, 0, BATSMAN_Z);
    this.batsman.root.rotation.y = Math.PI;
    this.nonStriker.root.position.set(-0.95, 0, NON_STRIKER_Z);
    this.nonStriker.root.rotation.y = 0;
    this.bowler.root.position.set(0.55, 0, BOWLER_START_Z);
    this.bowler.root.rotation.y = 0;
    this.keeper.root.position.set(0, 0, STUMPS_STRIKER_Z + 3.1);
    this.keeper.root.rotation.y = Math.PI;

    this.fielders.forEach((f) => {
      f.pos.copy(f.home);
      f.rig.root.position.copy(f.home);
      f.rig.root.lookAt(0, 0, BATSMAN_Z);
      f.diving = 0;
    });

    this.ballPos.set(0.55, 1.45, BOWLER_START_Z + 0.35);
    this.ballVel.set(0, 0, 0);
    this.ballMesh.position.copy(this.ballPos);

    if (this.role === 'batting') {
      // AI picks varied delivery & shows bounce marker on pitch!
      const types: DeliveryType[] = ['fast', 'swing', 'spin', 'yorker', 'bouncer'];
      this.deliveryType = types[Math.floor(Math.random() * types.length)];
      this.pickDeliveryTarget(this.deliveryType);
      this.nextBallDelay = 1.15;
    } else {
      // Player is bowling: keep current target clamped
      this.pickDeliveryTarget(this.deliveryType);
      this.nextBallDelay = 0;
    }

    this.updatePitchMarkerAppearance();
  }

  private pickDeliveryTarget(type: DeliveryType) {
    const x = (Math.random() - 0.5) * 0.62;
    let z = 5.4;
    if (type === 'yorker') z = 8.95 + Math.random() * 0.5;
    else if (type === 'bouncer') z = 0.8 + Math.random() * 1.4;
    else if (type === 'spin') z = 5.2 + Math.random() * 1.6;
    else z = 4.2 + Math.random() * 2.4;
    this.deliveryTarget.set(x, 0.032, z);
    this.pitchMarker.position.set(x, 0.032, z);
    this.pitchMarkerRing.position.set(x, 0.034, z);
  }

  private updatePitchMarkerAppearance() {
    const colorHex =
      this.deliveryType === 'yorker'
        ? 0xff2d55
        : this.deliveryType === 'bouncer'
          ? 0xff9f1c
          : this.deliveryType === 'spin'
            ? 0x00e5ff
            : this.deliveryType === 'swing'
              ? 0xfacc15
              : 0x00ff88;
    (this.pitchMarker.material as THREE.MeshBasicMaterial).color.setHex(colorHex);
    this.pitchMarker.visible = this.phase === 'pre_ball' || this.phase === 'bowler_runup' || this.phase === 'ball_in_air';
    this.pitchMarkerRing.visible = this.pitchMarker.visible;
  }

  public setShotIntent(intent: ShotIntent) {
    this.shotIntent = intent;
    this.updateShotLabel();
    this.pushHud(true);
  }

  public setShotAim(aim: number) {
    this.shotAimAngle = THREE.MathUtils.clamp(aim, -1, 1);
    this.updateShotLabel();
    this.pushHud(true);
  }

  private updateShotLabel() {
    const aim = this.shotAimAngle;
    if (this.shotIntent === 'defend') {
      this.shotDirLabel = 'Forward Defense';
      return;
    }
    if (aim < -0.55) this.shotDirLabel = this.shotIntent === 'loft' ? 'Lofted Cover' : 'Square Cut';
    else if (aim < -0.18) this.shotDirLabel = this.shotIntent === 'loft' ? 'Inside-Out Loft' : 'Cover Drive';
    else if (aim <= 0.18) this.shotDirLabel = this.shotIntent === 'loft' ? 'Straight Six' : 'Straight Drive';
    else if (aim <= 0.55) this.shotDirLabel = this.shotIntent === 'loft' ? 'Lofted On-Drive' : 'On Drive';
    else this.shotDirLabel = this.shotIntent === 'loft' ? 'Pull For Six' : 'Pull Shot';
  }

  public setDeliveryType(type: DeliveryType) {
    this.deliveryType = type;
    this.pickDeliveryTarget(type);
    this.updatePitchMarkerAppearance();
    this.audio.playClick();
    this.pushHud(true);
  }

  public nudgeBowlingTarget(dx: number, dz: number) {
    if (this.role !== 'bowling' || this.phase !== 'pre_ball') return;
    const nx = THREE.MathUtils.clamp(this.deliveryTarget.x + dx, -0.78, 0.78);
    const nz = THREE.MathUtils.clamp(this.deliveryTarget.z + dz, -0.5, 9.6);
    this.deliveryTarget.set(nx, 0.032, nz);
    this.pitchMarker.position.set(nx, 0.032, nz);
    this.pitchMarkerRing.position.set(nx, 0.034, nz);
  }

  public handleCanvasSwipe(dx: number, dy: number) {
    this.audio.unlock();
    if (this.screen !== 'playing') return;

    if (this.role === 'bowling' && this.phase === 'pre_ball') {
      this.nudgeBowlingTarget(-dx * 0.008, dy * 0.025);
      return;
    }

    if (this.role === 'batting') {
      const mag = Math.hypot(dx, dy);
      if (mag > 22) {
        const aim = THREE.MathUtils.clamp(dx / 110, -1, 1);
        this.shotAimAngle = aim;
        if (dy < -42) {
          this.shotIntent = 'loft';
        } else if (dy > 48) {
          this.shotIntent = 'defend';
        } else {
          this.shotIntent = 'attack';
        }
        this.updateShotLabel();
      }
      if (this.phase === 'ball_in_air') {
        this.swingBat(this.shotIntent, this.shotAimAngle);
      } else if (this.phase === 'pre_ball') {
        this.triggerNextDelivery();
      }
    }
  }

  public triggerNextDelivery() {
    if (this.screen !== 'playing' || this.phase !== 'pre_ball') return;
    this.phase = 'bowler_runup';
    this.phaseTimer = 0;
    this.timingValue = 0;
    this.timingDir = 1;
    this.timingActive = this.role === 'bowling';
    this.timingZoneStart = 0.64;
    this.timingZoneEnd = 0.82;
    this.pushHud(true);
  }

  public startPlayerBowl() {
    if (this.screen !== 'playing' || this.role !== 'bowling' || this.phase !== 'pre_ball') return;
    this.audio.unlock();
    this.audio.playClick();
    this.triggerNextDelivery();
  }

  public releasePlayerBowl() {
    if (this.role !== 'bowling' || this.phase !== 'bowler_runup') return;
    this.audio.playWhoosh();
    const t = this.timingValue;
    const accuracy = Math.abs(t - 0.73);
    // Slightly perturb delivery if timing is outside green zone
    if (accuracy > 0.09) {
      this.deliveryTarget.x += (Math.random() - 0.5) * accuracy * 1.1;
      this.deliveryTarget.z += (Math.random() - 0.5) * accuracy * 2.2;
    }
    this.timingActive = false;
    this.launchDelivery(accuracy < 0.09 ? 1.0 : Math.max(0.7, 1 - accuracy));
  }

  private launchDelivery(quality = 0.9) {
    this.phase = 'ball_in_air';
    this.phaseTimer = 0;
    this.ballBounced = false;
    this.clearTrail();

    const meta = DELIVERY_META[this.deliveryType];
    const baseSpeed = meta.speedMin + Math.random() * (meta.speedMax - meta.speedMin);
    this.ballSpeedKmh = Math.round(baseSpeed * (0.94 + quality * 0.08));

    // Convert speed to playable Z units/sec so reaction window feels awesome (~0.75-1.05s)
    const speedZ = this.deliveryType === 'spin' ? 18.5 : 22.8 + quality * 2.2;
    this.ballPos.set(0.45, 2.05, BOWLER_RELEASE_Z);

    const distToBounce = Math.max(4, this.deliveryTarget.z - this.ballPos.z);
    const timeToBounce = distToBounce / speedZ;
    const vy = (0.08 - this.ballPos.y - 0.5 * GRAVITY * timeToBounce * timeToBounce) / timeToBounce;
    const vx = (this.deliveryTarget.x - this.ballPos.x) / timeToBounce;

    this.ballVel.set(vx, vy, speedZ);
    this.ballSpinX = meta.spin * (Math.random() > 0.5 ? 1 : -1);
    this.ballSwingX = meta.swing * (this.deliveryTarget.x >= 0 ? -1 : 1);

    // Sync timing bar for batting
    if (this.role === 'batting') {
      this.timingActive = true;
      this.timingValue = 0;
      this.timingZoneStart = 0.62;
      this.timingZoneEnd = 0.82;
    } else {
      // AI batsman decides when to swing
      this.timingActive = false;
      this.aiBatSwung = false;
      const skill = this.getBattingTeam().battingSkill;
      this.aiSwingTiming = 0.71 + (Math.random() - 0.5) * (0.34 - skill * 0.16);
    }

    this.commentary = `${this.getBowlingTeam().roster[this.bowlerIdx]} bowls ${meta.label} (${this.ballSpeedKmh} km/h)`;
    this.pushHud(true);
  }

  public swingBat(intentOverride?: ShotIntent, aimOverride?: number) {
    if (this.screen !== 'playing' || this.role !== 'batting') return;
    if (this.phase === 'pre_ball') {
      this.triggerNextDelivery();
      return;
    }
    if (this.phase !== 'ball_in_air' || this.playerSwungThisBall) return;

    this.audio.unlock();
    this.playerSwungThisBall = true;
    const intent = intentOverride ?? this.shotIntent;
    const aim = aimOverride ?? this.shotAimAngle;
    this.swingType = intent;
    this.swingAim = aim;
    this.swingAnimTimer = 0.42;
    this.audio.playWhoosh();

    // Evaluate bat-ball contact based on ball proximity to striker Z
    const distZ = BATSMAN_Z - this.ballPos.z;
    const absDist = Math.abs(distZ);

    // Generous sweet spot for fun arcade-pro cricket feel!
    if (absDist < 2.95) {
      const timingScore = 1 - Math.min(1, absDist / 2.95); // 1 = dead center!
      const isSweet = this.timingValue >= this.timingZoneStart && this.timingValue <= this.timingZoneEnd;
      this.resolveBatContact(intent, aim, isSweet ? Math.max(0.86, timingScore) : timingScore, distZ > 0);
    } else {
      this.commentary = 'Swung too early — missed!';
    }
  }

  private resolveBatContact(intent: ShotIntent, aim: number, quality: number, isEarly: boolean) {
    this.timingActive = false;
    this.phase = 'ball_hit';
    this.phaseTimer = 0;
    this.ballHitTime = 0;
    this.ballHitDistance = 0;
    this.boundaryAwarded = false;
    this.canRun = false;

    const lateral = Math.abs(this.ballPos.x - 0.12);
    const edgeChance = quality < 0.32 ? 0.65 : lateral > 0.72 ? 0.42 : 0.04;

    if (edgeChance > Math.random()) {
      // Thin edge! Can fly to keeper/slip
      this.hitType = 'edge';
      this.audio.playEdge();
      this.ballVel.set(
        (Math.random() > 0.5 ? 1 : -1) * (5 + Math.random() * 6),
        4.5 + Math.random() * 4.5,
        8 + Math.random() * 9
      );
      this.caughtChance = true;
      this.commentary = 'Outside edge! Flies behind the stumps!';
      this.pickActiveFielder();
      this.pushHud(true);
      return;
    }

    // Sweet spot willow contact!
    const powerBoost = intent === 'loft' ? 1.18 : intent === 'defend' ? 0.36 : 0.94;
    const contactPower = THREE.MathUtils.clamp((0.42 + quality * 0.68) * powerBoost, 0.25, 1.32);

    this.audio.playBatCrack(Math.min(1, contactPower));
    if (contactPower > 0.98) {
      this.hitStopTimer = 0.055;
      this.screenShake = 0.34;
    } else if (contactPower > 0.72) {
      this.screenShake = 0.16;
    }

    // Aim angle: -1.18 rad (deep off/point) to +1.18 rad (square leg/pull)
    const earlyAdjust = isEarly ? 0.16 : -0.16;
    const angle = THREE.MathUtils.clamp(aim * 1.18 + earlyAdjust + (Math.random() - 0.5) * 0.16, -1.35, 1.35);

    const exitSpeed =
      intent === 'defend'
        ? 6.5 + Math.random() * 4.5
        : intent === 'loft'
          ? 24.5 + contactPower * 12.5
          : 22.0 + contactPower * 12.0;

    const launchSpeedKmh = Math.round(exitSpeed * 3.8);
    if (launchSpeedKmh > this.bestShotSpeed) this.bestShotSpeed = launchSpeedKmh;

    const loftY =
      intent === 'defend'
        ? 2.2 + Math.random() * 1.4
        : intent === 'loft'
          ? 12.5 + contactPower * 7.2
          : 2.8 + quality * 5.2;

    this.hitType = intent === 'loft' ? 'loft' : intent === 'defend' ? 'defend' : 'ground';
    this.ballVel.set(Math.sin(angle) * exitSpeed, loftY, -Math.cos(angle) * exitSpeed);
    this.ballBounced = false;
    this.caughtChance = intent === 'loft' && quality < 0.74;

    if (intent === 'loft' && quality >= 0.84) {
      this.showBanner('PERFECT!', `${launchSpeedKmh} KM/H`, 'gold', 0.85);
      this.spawnBurst(this.ballPos, 18, [0xffd700, 0x00ff88, 0xffffff]);
      this.commentary = `CRACKING ${this.shotDirLabel}! That flew off the middle!`;
    } else if (quality >= 0.76 && intent !== 'defend') {
      this.commentary = `Timed sweetly! ${this.shotDirLabel} into the gap!`;
    } else if (intent === 'defend') {
      this.commentary = 'Solid forward defense down the pitch.';
    } else {
      this.commentary = `Hit into the outfield (${this.shotDirLabel}).`;
    }

    this.pickActiveFielder();
    if (this.role === 'batting' && intent !== 'defend') {
      this.canRun = true;
    }
    this.pushHud(true);
  }

  private pickActiveFielder() {
    // Predict rough landing direction along -Z / X
    const predX = this.ballPos.x + this.ballVel.x * 1.65;
    const predZ = this.ballPos.z + this.ballVel.z * 1.65;
    let best: FielderAgent = this.fielders[0];
    let bestDist = Infinity;
    for (const f of this.fielders) {
      const d = Math.hypot(f.pos.x - predX, f.pos.z - predZ);
      if (d < bestDist) {
        bestDist = d;
        best = f;
      }
    }
    this.activeFielder = best;
    this.fielderPickupTimer = 0;
  }

  public triggerRun() {
    if (this.screen !== 'playing' || this.role !== 'batting') return;
    if (!this.canRun || this.runsCompletedThisBall >= 3) return;
    this.audio.playClick();
    if (!this.isRunning) {
      this.isRunning = true;
      this.runProgress = 0;
      this.pendingRuns = this.runsCompletedThisBall + 1;
      this.commentary = 'Running hard between the wickets!';
    } else {
      this.runQueued = true;
    }
    this.pushHud(true);
  }

  public cancelRun() {
    this.runQueued = false;
    this.commentary = 'Staying safe in the crease.';
    this.pushHud(true);
  }

  private completeBall(event: BallEvent, runsScored: number, bannerLabel: string, bannerSub: string, tone: BallOutcomeBanner['tone'], commentaryText: string) {
    if (this.phase === 'celebration' || this.phase === 'innings_end' || this.phase === 'match_end') return;

    this.timingActive = false;
    this.canRun = false;
    this.isRunning = false;
    this.phase = 'celebration';
    this.phaseTimer = 0;
    this.commentary = commentaryText;

    if (event !== 'WD' && event !== 'NB') {
      this.legalBalls++;
      this.strikerBalls++;
    }
    this.runs += runsScored;
    this.strikerRuns += runsScored;
    if (event === '4') this.fours++;
    if (event === '6') this.sixes++;
    if (event === 'W') {
      this.wickets++;
      this.strikerIdx = Math.min(this.getBattingTeam().roster.length - 1, this.wickets + 1);
      this.strikerRuns = 0;
      this.strikerBalls = 0;
    } else if (runsScored % 2 === 1) {
      // Rotate strike
      const tmp = this.strikerIdx;
      this.strikerIdx = this.nonStrikerIdx;
      this.nonStrikerIdx = tmp;
    }

    if (this.legalBalls > 0 && this.legalBalls % 6 === 0) {
      this.thisOver = [];
      this.bowlerIdx = (this.bowlerIdx + 1) % this.getBowlingTeam().roster.length;
      const tmp = this.strikerIdx;
      this.strikerIdx = this.nonStrikerIdx;
      this.nonStrikerIdx = tmp;
    } else {
      this.thisOver.push(event);
    }

    this.showBanner(bannerLabel, bannerSub, tone, event === '6' || event === 'W' ? 1.8 : 1.35);

    if (event === '6') {
      this.audio.playSixCelebration();
      this.umpireSignalKind = 'six';
      this.umpireSignalTimer = 1.6;
      this.spawnBurst(this.ballPos, 45, [0xffd700, 0x00ff88, 0xff6a00, 0xffffff]);
    } else if (event === '4') {
      this.audio.playCrowdRoar(1.7, 0.78);
      this.spawnBurst(this.ballPos, 28, [0x00e5ff, 0xffd700, 0xffffff]);
    } else if (event === 'W') {
      this.audio.playStumpsShatter();
      this.audio.playCrowdRoar(1.8, 0.85);
      this.umpireSignalKind = 'out';
      this.umpireSignalTimer = 1.6;
    } else if (runsScored > 0) {
      this.audio.playCrowdRoar(0.9, 0.35);
    }

    this.pushHud(true);
  }

  private checkInningsOrMatchEnd(): boolean {
    const chased = this.target !== null && this.runs >= this.target;
    const allOut = this.wickets >= this.maxWickets;
    const oversDone = this.legalBalls >= this.totalBalls;

    if (!chased && !allOut && !oversDone) return false;

    const oversText = `${Math.floor(this.legalBalls / 6)}.${this.legalBalls % 6}`;

    if (this.innings === 1) {
      this.firstInningsScore = {
        team: this.getBattingTeam(),
        runs: this.runs,
        wickets: this.wickets,
        overs: oversText,
      };
      this.phase = 'innings_end';
      this.screen = 'innings_break';
      this.pushHud(true);
      return true;
    }

    // Match finished! Compute summary
    const playerBattedSecond = this.role === 'batting';
    const playerRuns = playerBattedSecond ? this.runs : (this.firstInningsScore?.runs ?? 0);
    const playerWickets = playerBattedSecond ? this.wickets : (this.firstInningsScore?.wickets ?? 0);
    const playerOvers = playerBattedSecond ? oversText : (this.firstInningsScore?.overs ?? '0.0');
    const oppRuns = playerBattedSecond ? (this.firstInningsScore?.runs ?? 0) : this.runs;
    const oppWickets = playerBattedSecond ? (this.firstInningsScore?.wickets ?? 0) : this.wickets;
    const oppOvers = playerBattedSecond ? (this.firstInningsScore?.overs ?? '0.0') : oversText;

    const won = playerRuns > oppRuns;
    const tied = playerRuns === oppRuns;
    const resultText = won
      ? playerBattedSecond
        ? `${this.playerTeam.name} won by ${this.maxWickets - playerWickets} wicket${this.maxWickets - playerWickets === 1 ? '' : 's'}`
        : `${this.playerTeam.name} won by ${playerRuns - oppRuns} run${playerRuns - oppRuns === 1 ? '' : 's'}`
      : tied
        ? 'Match Tied!'
        : playerBattedSecond
          ? `${this.opponentTeam.name} won by ${oppRuns - playerRuns} run${oppRuns - playerRuns === 1 ? '' : 's'}`
          : `${this.opponentTeam.name} won by ${this.maxWickets - oppWickets} wicket${this.maxWickets - oppWickets === 1 ? '' : 's'}`;

    this.summary = {
      won,
      tied,
      playerTeam: this.playerTeam,
      opponentTeam: this.opponentTeam,
      playerRuns,
      playerWickets,
      playerOvers,
      opponentRuns: oppRuns,
      opponentWickets: oppWickets,
      opponentOvers: oppOvers,
      fours: this.fours,
      sixes: this.sixes,
      bestShotSpeed: Math.max(this.bestShotSpeed, 98),
      resultText,
      playerOfMatch: won ? this.playerTeam.roster[0] : this.opponentTeam.roster[0],
    };

    // Persist career stats to localStorage
    const stats = loadCareerStats();
    stats.matchesPlayed += 1;
    if (won) stats.matchesWon += 1;
    stats.highScore = Math.max(stats.highScore, playerRuns);
    stats.totalRuns += playerRuns;
    stats.totalSixes += this.sixes;
    stats.totalFours += this.fours;
    stats.totalWickets += playerBattedSecond ? oppWickets : this.wickets;
    saveCareerStats(stats);

    this.phase = 'match_end';
    this.screen = 'match_over';
    this.pushHud(true);
    return true;
  }

  private showBanner(label: string, sublabel: string, tone: BallOutcomeBanner['tone'], duration: number) {
    this.banner = { label, sublabel, tone, id: this.bannerSeq++ };
    this.bannerTimer = duration;
  }

  // --- Loop & Update ---

  private startLoop() {
    this.clock.getDelta();
    const tick = () => {
      if (this.disposed) return;
      const rawDt = this.clock.getDelta();
      const dt = Math.min(rawDt, 0.05);

      this.update(dt);
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };
    if (this.isSoftwareGl) {
      this.afterDraw(tick);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private update(dt: number) {
    const elapsed = this.clock.elapsedTime;

    // Brief hit-stop freeze frame for juicy SIXES
    if (this.hitStopTimer > 0) {
      this.hitStopTimer -= dt;
      return;
    }

    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) {
        this.banner = null;
        this.pushHud(true);
      }
    }

    if (this.umpireSignalTimer > 0) {
      this.umpireSignalTimer -= dt;
    }

    this.updateParticles(dt);
    this.updateStumpsPhysics(dt);

    // Subtle pitch marker pulse scale
    if (this.pitchMarker.visible) {
      const s = 0.92 + Math.sin(elapsed * 6.5) * 0.14;
      this.pitchMarkerRing.scale.set(s, s, s);
    }

    if (this.screen === 'menu' || this.screen === 'teams' || this.screen === 'innings_break' || this.screen === 'match_over') {
      this.menuOrbitAngle += dt * 0.14;
      _camTargetPos.set(
        Math.sin(this.menuOrbitAngle) * 34,
        13.5 + Math.sin(this.menuOrbitAngle * 2) * 1.8,
        Math.cos(this.menuOrbitAngle) * 34
      );
      _camTargetLook.set(0, 1.4, 0);
      this.animateIdleActors(elapsed);
      this.updateCamera(dt);
      return;
    }

    // Active gameplay state machine
    this.phaseTimer += dt;

    if (this.phase === 'pre_ball') {
      if (this.role === 'batting' && this.phaseTimer >= this.nextBallDelay) {
        this.triggerNextDelivery();
      }
    } else if (this.phase === 'bowler_runup') {
      const progress = Math.min(1, this.phaseTimer / 0.85);
      const bz = THREE.MathUtils.lerp(BOWLER_START_Z, BOWLER_RELEASE_Z, progress);
      this.bowler.root.position.set(0.55, 0, bz);
      this.ballPos.set(0.55, 1.65 + Math.sin(progress * Math.PI) * 0.45, bz + 0.35);

      if (this.role === 'bowling') {
        this.timingValue += dt * 1.48 * this.timingDir;
        if (this.timingValue >= 1) {
          this.timingValue = 1;
          this.timingDir = -1;
        } else if (this.timingValue <= 0) {
          this.timingValue = 0;
          this.timingDir = 1;
        }
        if (this.phaseTimer > 2.2) {
          this.releasePlayerBowl();
        }
      } else if (progress >= 1) {
        this.launchDelivery(0.9);
      }
    } else if (this.phase === 'ball_in_air') {
      this.updateBallDelivery(dt);
    } else if (this.phase === 'ball_hit') {
      this.updateBallHit(dt);
      this.updateFieldersChase(dt);
      this.updateRunning(dt);
    } else if (this.phase === 'ball_returning') {
      this.updateBallReturn(dt);
      this.updateRunning(dt);
    } else if (this.phase === 'celebration') {
      this.updateBallPostBounce(dt);
      if (this.phaseTimer >= 1.75) {
        if (!this.checkInningsOrMatchEnd()) {
          this.prepareNextBall();
          this.pushHud(true);
        }
      }
    }

    // Update meshes & shadows
    this.ballMesh.position.copy(this.ballPos);
    this.ballMesh.rotation.x += dt * 12;
    this.ballShadow.position.set(this.ballPos.x, 0.028, this.ballPos.z);
    const shScale = Math.max(0.35, 1 - this.ballPos.y * 0.06);
    this.ballShadow.scale.set(shScale, shScale, 1);

    if (this.phase === 'ball_in_air' || this.phase === 'ball_hit' || this.phase === 'ball_returning') {
      this.addTrailPoint(this.ballPos);
      _trailColor.setHex(this.hitType === 'loft' && this.phase === 'ball_hit' ? 0xffd700 : 0xffffff);
      this.trailMat.color.copy(_trailColor);
    }

    this.animateActors(dt, elapsed);
    this.updateCamera(dt);

    if (elapsed - this.lastHudPush > 0.05) {
      this.pushHud(false);
    }
  }

  private updateBallDelivery(dt: number) {
    // Aerodynamic swing before bounce, spin after bounce
    if (!this.ballBounced) {
      this.ballVel.x += this.ballSwingX * dt;
    }
    this.ballVel.y += GRAVITY * dt;
    this.ballPos.addScaledVector(this.ballVel, dt);

    // Sync batting timing bar to ball approach toward striker!
    if (this.role === 'batting') {
      const norm = THREE.MathUtils.clamp(
        (this.ballPos.z - BOWLER_RELEASE_Z) / (BATSMAN_Z - BOWLER_RELEASE_Z),
        0,
        1
      );
      this.timingValue = norm * 0.78;
    } else if (!this.aiBatSwung && this.ballPos.z > BATSMAN_Z - 3.6) {
      // AI batsman tries to play the delivery!
      this.aiBatSwung = true;
      const aim = (Math.random() - 0.5) * 1.6;
      const distFromStumps = Math.abs(this.ballPos.x);
      const q = THREE.MathUtils.clamp(
        this.aiSwingTiming * (1 - distFromStumps * 0.18) + (Math.random() - 0.45) * 0.22,
        0.15,
        0.96
      );
      if (Math.random() < 0.22 && distFromStumps < 0.34) {
        // AI misses — chance to get bowled!
        this.swingAnimTimer = 0.38;
        this.commentary = 'Beaten! Past the edge!';
      } else {
        const intent: ShotIntent = q > 0.8 && Math.random() < 0.45 ? 'loft' : Math.random() < 0.25 ? 'defend' : 'attack';
        this.swingType = intent;
        this.swingAim = aim;
        this.swingAnimTimer = 0.42;
        this.resolveBatContact(intent, aim, q, Math.random() > 0.5);
        return;
      }
    }

    // Bounce off the clay pitch
    if (!this.ballBounced && this.ballPos.y <= 0.11) {
      this.ballBounced = true;
      this.ballPos.y = 0.11;
      const restitution = this.deliveryType === 'bouncer' ? 0.76 : this.deliveryType === 'yorker' ? 0.46 : 0.62;
      this.ballVel.y = Math.abs(this.ballVel.y) * restitution;
      this.ballVel.x += this.ballSpinX * 0.6;
      this.audio.playBounce(0.75);
    }

    // Check BOWLED stumps collision!
    if (
      Math.abs(this.ballPos.z - STUMPS_STRIKER_Z) < 0.42 &&
      Math.abs(this.ballPos.x) < 0.28 &&
      this.ballPos.y < 0.86
    ) {
      shatterStumps(this.strikerStumps, this.ballVel.clone().normalize());
      this.screenShake = 0.4;
      this.completeBall('W', 0, 'BOWLED!', 'TIMBER SHATTERED', 'red', 'CLEAN BOWLED! Stumps sent cartwheeling!');
      return;
    }

    // Ball passes striker to wicketkeeper (dot ball)
    if (this.ballPos.z > STUMPS_STRIKER_Z + 2.8) {
      this.completeBall('0', 0, 'DOT BALL', `${this.ballSpeedKmh} km/h`, 'neutral', 'Good carry through to the keeper.');
    }
  }

  private updateBallHit(dt: number) {
    this.ballHitTime += dt;
    this.ballVel.y += GRAVITY * dt;
    this.ballVel.x *= Math.pow(0.92, dt);
    this.ballVel.z *= Math.pow(0.92, dt);
    this.ballPos.addScaledVector(this.ballVel, dt);

    // Bounce on emerald outfield grass
    if (this.ballPos.y <= 0.11) {
      if (!this.ballBounced) {
        this.audio.playBounce(0.5);
      }
      this.ballBounced = true;
      this.ballPos.y = 0.11;
      if (Math.abs(this.ballVel.y) > 1.2) {
        this.ballVel.y = Math.abs(this.ballVel.y) * 0.48;
        this.ballVel.x *= 0.82;
        this.ballVel.z *= 0.82;
      } else {
        this.ballVel.y = 0;
        this.ballVel.x *= Math.pow(0.45, dt);
        this.ballVel.z *= Math.pow(0.45, dt);
      }
    }

    this.ballHitDistance = Math.hypot(this.ballPos.x, this.ballPos.z);

    // Boundary check (4 or 6!)
    if (!this.boundaryAwarded && this.ballHitDistance >= BOUNDARY_RADIUS) {
      this.boundaryAwarded = true;
      if (!this.ballBounced) {
        this.completeBall('6', 6, 'SIX!', `${Math.round(this.ballHitDistance + 12)}M MONSTER`, 'gold', 'MASSIVE SIX! Out of the park!');
      } else {
        this.completeBall('4', 4, 'FOUR!', 'CRACKING BOUNDARY', 'green', 'Crashing boundary! Races to the rope for four!');
      }
      return;
    }

    // Timeout safety if ball stops rolling
    if (this.ballHitTime > 4.6) {
      const autoRuns = this.role === 'batting' ? this.runsCompletedThisBall : Math.min(2, Math.floor(this.ballHitDistance / 22));
      this.completeBall(
        String(autoRuns) as BallEvent,
        autoRuns,
        autoRuns === 0 ? 'DOT BALL' : `${autoRuns} RUN${autoRuns > 1 ? 'S' : ''}`,
        this.shotDirLabel,
        autoRuns > 0 ? 'blue' : 'neutral',
        autoRuns === 0 ? 'Fielded cleanly — no run.' : `Quick running yields ${autoRuns} run${autoRuns > 1 ? 's' : ''}.`
      );
    }
  }

  private updateFieldersChase(dt: number) {
    if (!this.activeFielder) return;
    const f = this.activeFielder;
    const dx = this.ballPos.x - f.pos.x;
    const dz = this.ballPos.z - f.pos.z;
    const dist = Math.hypot(dx, dz);

    if (dist > 0.9) {
      const speed = 11.2;
      f.pos.x += (dx / dist) * speed * dt;
      f.pos.z += (dz / dist) * speed * dt;
      f.rig.root.position.copy(f.pos);
      f.rig.root.lookAt(this.ballPos.x, 0, this.ballPos.z);
    }

    // Caught in the air!
    if (this.caughtChance && !this.ballBounced && dist < 2.15 && this.ballPos.y > 0.4 && this.ballPos.y < 2.8 && this.ballHitTime > 0.35) {
      f.diving = 0.6;
      this.completeBall('W', 0, 'CAUGHT OUT!', 'GREAT CATCH', 'red', 'OH! Straight into the safe hands of the fielder!');
      return;
    }

    // Fielder collects grounded ball
    if (this.ballBounced && dist < 1.65 && this.ballPos.y < 1.4 && this.ballHitTime > 0.45) {
      this.fielderPickupTimer += dt;
      if (this.fielderPickupTimer > 0.18) {
        this.phase = 'ball_returning';
        this.returnOrigin.copy(this.ballPos);
        this.returnProgress = 0;
        this.canRun = false;
        this.ballVel.set(0, 0, 0);
        if (this.role === 'bowling') {
          // AI scores based on how far the ball went
          const aiRuns = this.hitType === 'defend' ? 0 : this.ballHitDistance > 38 ? 2 : this.ballHitDistance > 20 ? 1 : 0;
          this.pendingRuns = aiRuns;
          this.runsCompletedThisBall = aiRuns;
        }
        this.pushHud(true);
      }
    }
  }

  private updateBallReturn(dt: number) {
    this.returnProgress += dt * 1.45;
    const t = Math.min(1, this.returnProgress);
    const targetZ = STUMPS_STRIKER_Z;
    this.ballPos.lerpVectors(this.returnOrigin, _v1.set(0, 0.7, targetZ), t);
    this.ballPos.y += Math.sin(t * Math.PI) * 3.8;

    if (t >= 1) {
      // Check for RUN OUT if batsman is still mid-pitch!
      if (this.role === 'batting' && this.isRunning && this.runProgress > 0.18 && this.runProgress < 0.85) {
        shatterStumps(this.strikerStumps, _v2.set(0, 0.3, 1));
        this.screenShake = 0.32;
        this.completeBall('W', this.runsCompletedThisBall, 'RUN OUT!', 'DIRECT HIT', 'red', 'DIRECT HIT! Caught short of the crease!');
        return;
      }

      const finalRuns = this.runsCompletedThisBall;
      const ev = String(Math.min(3, finalRuns)) as BallEvent;
      this.completeBall(
        ev,
        finalRuns,
        finalRuns === 0 ? 'DOT BALL' : `${finalRuns} RUN${finalRuns > 1 ? 'S' : ''}`,
        finalRuns === 0 ? 'Fielded Tightly' : 'Good Running',
        finalRuns > 0 ? 'blue' : 'neutral',
        finalRuns === 0 ? 'No run taken, tight fielding!' : `${finalRuns} run${finalRuns > 1 ? 's' : ''} added to the total.`
      );
    }
  }

  private updateRunning(dt: number) {
    if (!this.isRunning) return;
    this.runProgress += dt * 1.05;
    const fromZ = this.batsmanAtEnd === 'striker' ? BATSMAN_Z : NON_STRIKER_Z;
    const toZ = this.batsmanAtEnd === 'striker' ? NON_STRIKER_Z : BATSMAN_Z;
    const t = Math.min(1, this.runProgress);

    this.batsman.root.position.set(0.55, 0, THREE.MathUtils.lerp(fromZ, toZ, t));
    this.batsman.root.rotation.y = toZ > fromZ ? 0 : Math.PI;
    this.nonStriker.root.position.set(-0.55, 0, THREE.MathUtils.lerp(toZ, fromZ, t));
    this.nonStriker.root.rotation.y = fromZ > toZ ? 0 : Math.PI;

    if (t >= 1) {
      this.runsCompletedThisBall++;
      this.batsmanAtEnd = this.batsmanAtEnd === 'striker' ? 'nonstriker' : 'striker';
      this.runProgress = 0;
      if (this.runQueued && this.runsCompletedThisBall < 3 && this.phase === 'ball_hit') {
        this.runQueued = false;
        this.pendingRuns = this.runsCompletedThisBall + 1;
      } else {
        this.isRunning = false;
        this.runQueued = false;
      }
      this.pushHud(true);
    }
  }

  private updateBallPostBounce(dt: number) {
    this.ballVel.y += GRAVITY * dt;
    this.ballPos.addScaledVector(this.ballVel, dt);
    if (this.ballPos.y < 0.11) {
      this.ballPos.y = 0.11;
      this.ballVel.y = Math.abs(this.ballVel.y) * 0.35;
      this.ballVel.x *= 0.85;
      this.ballVel.z *= 0.85;
    }
  }

  private updateStumpsPhysics(dt: number) {
    const updateSet = (set: StumpsSet) => {
      for (const p of set.pieces) {
        if (!p.flying) continue;
        p.vel.y += GRAVITY * 0.9 * dt;
        p.mesh.position.addScaledVector(p.vel, dt);
        p.mesh.rotation.x += p.angVel.x * dt;
        p.mesh.rotation.y += p.angVel.y * dt;
        p.mesh.rotation.z += p.angVel.z * dt;
        if (p.mesh.position.y < 0.08) {
          p.mesh.position.y = 0.08;
          p.vel.y = Math.abs(p.vel.y) * 0.35;
          p.vel.x *= 0.7;
          p.vel.z *= 0.7;
          p.angVel.multiplyScalar(0.75);
        }
      }
    };
    updateSet(this.strikerStumps);
    updateSet(this.bowlerStumps);
  }

  private updateParticles(dt: number) {
    for (const p of this.particles) {
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.vel.y += GRAVITY * 0.55 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += dt * 7;
      p.mesh.rotation.z += dt * 5;
      p.mesh.scale.setScalar((1 - p.life / p.maxLife) * 1.1);
    }
  }

  private animateIdleActors(elapsed: number) {
    const breathe = Math.sin(elapsed * 2.2) * 0.03;
    this.batsman.torso.position.y = 0.92 + breathe;
    this.batsman.rightArm.rotation.set(-0.55, 0, -0.2);
    this.batsman.leftArm.rotation.set(-0.6, 0, 0.25);
    this.bowler.torso.position.y = 0.92 + breathe;
    this.keeper.torso.position.y = 0.76 + breathe * 0.5;
  }

  private animateActors(dt: number, elapsed: number) {
    // 1. Batsman animation (stance, swing, running)
    if (this.swingAnimTimer > 0) {
      this.swingAnimTimer -= dt;
      const p = 1 - Math.max(0, this.swingAnimTimer / 0.42);
      const swingArc = Math.sin(p * Math.PI);
      const lift = this.swingType === 'loft' ? -2.1 : this.swingType === 'defend' ? -0.6 : -1.5;
      this.batsman.torso.rotation.y = this.swingAim * 0.95 * swingArc;
      this.batsman.rightArm.rotation.set(lift * swingArc - 0.35, 0, -0.25 - this.swingAim * 0.4);
      this.batsman.leftArm.rotation.set(lift * swingArc - 0.3, 0, 0.25);
      this.batsman.rightForearm.rotation.x = -0.3 * swingArc;
    } else if (this.isRunning) {
      const stride = Math.sin(elapsed * 18) * 0.85;
      this.batsman.leftLeg.rotation.x = stride;
      this.batsman.rightLeg.rotation.x = -stride;
      this.batsman.leftArm.rotation.x = -stride * 0.7;
      this.batsman.rightArm.rotation.x = stride * 0.5;
      this.batsman.torso.rotation.y = 0;
    } else {
      // Ready batting stance with subtle backlift breathing
      const breathe = Math.sin(elapsed * 3.1) * 0.04;
      this.batsman.torso.rotation.y = -0.35;
      this.batsman.torso.position.y = 0.88 + breathe * 0.4;
      this.batsman.leftLeg.rotation.x = -0.15;
      this.batsman.rightLeg.rotation.x = 0.12;
      this.batsman.rightArm.rotation.set(-0.7 + breathe, 0, -0.18);
      this.batsman.leftArm.rotation.set(-0.65, 0, 0.28);
      this.batsman.rightForearm.rotation.x = -0.55;
    }

    // 2. Non-striker running animation
    if (this.isRunning) {
      const stride = Math.sin(elapsed * 17 + 1) * 0.82;
      this.nonStriker.leftLeg.rotation.x = stride;
      this.nonStriker.rightLeg.rotation.x = -stride;
    } else {
      this.nonStriker.leftLeg.rotation.x = 0;
      this.nonStriker.rightLeg.rotation.x = 0;
      this.nonStriker.rightArm.rotation.set(-0.35, 0, -0.15);
    }

    // 3. Bowler run-up & windmill delivery action
    if (this.phase === 'bowler_runup') {
      const stride = Math.sin(elapsed * 20) * 0.9;
      this.bowler.leftLeg.rotation.x = stride;
      this.bowler.rightLeg.rotation.x = -stride;
      this.bowler.rightArm.rotation.x = -stride * 0.85;
      this.bowler.leftArm.rotation.x = stride * 0.85;
    } else if (this.phase === 'ball_in_air' && this.phaseTimer < 0.45) {
      const windmill = -Math.PI * 2 * Math.min(1, this.phaseTimer / 0.36);
      this.bowler.rightArm.rotation.x = windmill;
      this.bowler.torso.rotation.x = 0.25 * Math.sin((this.phaseTimer / 0.45) * Math.PI);
    } else {
      this.bowler.leftLeg.rotation.x = 0;
      this.bowler.rightLeg.rotation.x = 0;
      this.bowler.rightArm.rotation.x = 0;
      this.bowler.torso.rotation.x = 0;
    }

    // 4. Wicketkeeper crouched stance
    this.keeper.torso.position.y = 0.72;
    this.keeper.leftLeg.rotation.x = -0.35;
    this.keeper.rightLeg.rotation.x = -0.35;
    this.keeper.leftArm.rotation.set(-0.6, 0, 0.28);
    this.keeper.rightArm.rotation.set(-0.6, 0, -0.28);

    // 5. Umpire signal (both arms raised for SIX, single arm for OUT!)
    if (this.umpireSignalTimer > 0) {
      this.umpire.rightArm.rotation.set(-2.9, 0, -0.15);
      this.umpire.leftArm.rotation.set(this.umpireSignalKind === 'six' ? -2.9 : 0, 0, 0.15);
    } else {
      this.umpire.rightArm.rotation.set(0, 0, -0.1);
      this.umpire.leftArm.rotation.set(0, 0, 0.1);
    }
  }

  private updateCamera(dt: number) {
    if (this.phase === 'ball_hit' || this.phase === 'ball_returning') {
      // Dynamic stadium follow camera tracking the hit ball!
      const followX = THREE.MathUtils.clamp(this.ballPos.x * 0.45, -24, 24);
      const followZ = THREE.MathUtils.clamp(this.ballPos.z * 0.35 + 18, 6, 36);
      _camTargetPos.set(followX, 9.5 + Math.max(0, this.ballPos.y * 0.42), followZ);
      _camTargetLook.set(this.ballPos.x * 0.85, Math.max(1.2, this.ballPos.y * 0.75), this.ballPos.z * 0.85);
    } else if (this.role === 'bowling' && (this.phase === 'pre_ball' || this.phase === 'bowler_runup' || this.phase === 'ball_in_air')) {
      // Behind bowler looking down the pitch
      _camTargetPos.set(1.8, 5.2, -21.5);
      _camTargetLook.set(this.deliveryTarget.x * 0.5, 1.0, BATSMAN_Z - 1.5);
    } else if (this.screen === 'playing') {
      // Batting view based on selected camera angle
      if (this.cameraAngle === 'pro') {
        _camTargetPos.set(0.15, 2.35, 14.2);
        _camTargetLook.set(0, 1.0, -4.5);
      } else if (this.cameraAngle === 'aerial') {
        _camTargetPos.set(11.5, 17.5, 22.0);
        _camTargetLook.set(0, 0.8, 1.5);
      } else {
        // Classic crisp broadcast view behind striker
        _camTargetPos.set(0.35, 4.4, 17.8);
        _camTargetLook.set(0, 1.0, -2.5);
      }
    }

    // Subtle impact screen shake decay
    if (this.screenShake > 0.01) {
      _camTargetPos.x += (Math.random() - 0.5) * this.screenShake;
      _camTargetPos.y += (Math.random() - 0.5) * this.screenShake;
      this.screenShake = THREE.MathUtils.damp(this.screenShake, 0, 12, dt);
    }

    const dampSpeed = this.phase === 'ball_hit' ? 5.2 : 4.2;
    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camTargetPos.x, dampSpeed, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camTargetPos.y, dampSpeed, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camTargetPos.z, dampSpeed, dt);

    _camCurrentLook.x = THREE.MathUtils.damp(_camCurrentLook.x, _camTargetLook.x, 6.0, dt);
    _camCurrentLook.y = THREE.MathUtils.damp(_camCurrentLook.y, _camTargetLook.y, 6.0, dt);
    _camCurrentLook.z = THREE.MathUtils.damp(_camCurrentLook.z, _camTargetLook.z, 6.0, dt);
    this.camera.lookAt(_camCurrentLook);
  }

  private pushHud(force: boolean) {
    if (!force && this.clock.elapsedTime - this.lastHudPush < 0.045) return;
    this.lastHudPush = this.clock.elapsedTime;

    const batTeam = this.getBattingTeam();
    const bowlTeam = this.getBowlingTeam();
    const overs = this.legalBalls / 6;
    const rr = overs > 0 ? (this.runs / overs).toFixed(2) : '0.00';
    const ballsLeft = Math.max(0, this.totalBalls - this.legalBalls);
    const reqRuns = this.target !== null ? Math.max(0, this.target - this.runs) : 0;

    this.onHudUpdate({
      screen: this.screen,
      phase: this.phase,
      role: this.role,
      innings: this.innings,
      playerTeam: this.playerTeam,
      opponentTeam: this.opponentTeam,
      battingTeam: batTeam,
      bowlingTeam: bowlTeam,
      runs: this.runs,
      wickets: this.wickets,
      maxWickets: this.maxWickets,
      legalBalls: this.legalBalls,
      totalBalls: this.totalBalls,
      oversText: `${Math.floor(this.legalBalls / 6)}.${this.legalBalls % 6}`,
      target: this.target,
      requiredText: this.target !== null ? `Need ${reqRuns} off ${ballsLeft}` : `${this.matchFormat} Ov Match`,
      runRate: rr,
      thisOver: [...this.thisOver],
      commentary: this.commentary,
      timingValue: this.timingValue,
      timingActive: this.timingActive,
      timingZoneStart: this.timingZoneStart,
      timingZoneEnd: this.timingZoneEnd,
      shotIntent: this.shotIntent,
      shotAimAngle: this.shotAimAngle,
      deliveryType: this.deliveryType,
      selectedDeliveryLabel: DELIVERY_META[this.deliveryType].label,
      ballSpeedKmh: this.ballSpeedKmh,
      canRun: this.canRun,
      isRunning: this.isRunning,
      pendingRuns: this.pendingRuns,
      strikerName: batTeam.roster[this.strikerIdx % batTeam.roster.length],
      nonStrikerName: batTeam.roster[this.nonStrikerIdx % batTeam.roster.length],
      bowlerName: bowlTeam.roster[this.bowlerIdx % bowlTeam.roster.length],
      strikerRuns: this.strikerRuns,
      strikerBalls: this.strikerBalls,
      fours: this.fours,
      sixes: this.sixes,
      banner: this.banner,
      summary: this.summary,
      firstInningsScore: this.firstInningsScore,
      shotDirLabel: this.shotDirLabel,
      muted: this.audio.muted,
      cameraAngle: this.cameraAngle,
      timeOfDay: this.timeOfDay,
    } as HudSnapshot);
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    const dom = this.renderer.domElement;
    dom.removeEventListener('webglcontextlost', this.handleContextLost);
    dom.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.stadium.disposables.geometries.forEach((g) => g.dispose());
    this.stadium.disposables.materials.forEach((m) => m.dispose());
    this.stadium.disposables.textures.forEach((t) => t.dispose());
    this.shadowTex.dispose();
    this.batTex.dispose();
    this.trailGeo.dispose();
    this.trailMat.dispose();
    this.renderer.dispose();
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}
