import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { BLOCK, blockAt, collide, districtName, hash, insideBuilding, type Footprint } from "./city";
import { car, lamp, signal, tree, wheel, WHEELS } from "./geometry";
import { facadeMaterial, groundMaterial, patch, setTimeOfDay, shared, skyMaterial } from "./materials";

export type Hud = {
  speed: number;
  hour: number;
  district: string;
  onFoot: boolean;
  nearCar: boolean;
  surveyed: number;
  x: number;
  z: number;
  heading: number;
};
export type Input = { throttle: number; steer: number; brake: boolean };
export type Spawn = { x: number; z: number; heading: number; hour: number };
export type Options = { spawn?: Partial<Spawn>; camera?: "chase" | "low" | "high"; frozen?: boolean; pixelRatio?: number };

const RADIUS = 7; // blocks drawn in each direction
const SPAN = 2 * RADIUS + 1;
const TRAFFIC = 96;
const PARKED_REACH = 3; // blocks
const PARKED = (2 * PARKED_REACH + 1) ** 2 * 9 * 2; // every possible bay, so no street runs out
const LANE = 2.35;
const SAVE_KEY = "grand-world:survey";
const PAINTS = [0x17191b, 0x8d9296, 0xc9c9c4, 0x1f2f3d, 0x3a120c, 0x31372f, 0x6d6457, 0x0f1b22];

type TrafficCar = { axis: 0 | 1; street: number; dir: 1 | -1; pos: number; speed: number; x: number; z: number };

export class Game {
  readonly surveyed = new Set<string>();
  onHud: (h: Hud) => void = () => {};
  /** Combined with the keyboard, for touch controls. */
  readonly touch: Input = { throttle: 0, steer: 0, brake: false };
  /** While false the city keeps moving but the player's controls are ignored. */
  active = false;

  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(58, 1, 0.15, 1600);
  private composer: EffectComposer;
  private bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.26, 0.5, 1.2);
  private mirror = new THREE.PerspectiveCamera();
  private mirrorTarget: THREE.WebGLRenderTarget;
  private sun = new THREE.DirectionalLight();
  private hemi = new THREE.HemisphereLight();
  private head = new THREE.SpotLight(0xffe9c9, 0, 70, 0.8, 0.8, 1.2);
  private pmrem: THREE.PMREMGenerator;
  private envScene = new THREE.Scene();
  private envTarget: THREE.WebGLRenderTarget | null = null;
  private envHour = -99;

  private facades!: THREE.InstancedMesh;
  private slabs!: THREE.InstancedMesh;
  private road!: THREE.Mesh;
  private sky!: THREE.Mesh;
  private lamps: THREE.InstancedMesh[] = [];
  private lampGlow!: THREE.MeshBasicMaterial;
  private signals!: THREE.InstancedMesh;
  private bulbs: THREE.InstancedMesh[] = [];
  private trees: THREE.InstancedMesh[] = [];
  private farTrees: THREE.InstancedMesh[] = [];
  private fleet: THREE.InstancedMesh[] = [];
  private parked: THREE.InstancedMesh[] = [];
  private beams!: THREE.InstancedMesh;
  private blobs!: THREE.InstancedMesh;
  private hero = new THREE.Group();
  private heroBody = new THREE.Group();
  private heroWheels: THREE.Group[] = [];
  private tail!: THREE.MeshBasicMaterial;

  private traffic: TrafficCar[] = [];
  private kerbside: Footprint[] = [];
  private trafficPaint: THREE.Color[] = [];
  private keys = new Set<string>();
  private center = { i: 1e9, j: 1e9 };
  private clock = 0;
  private last = 0;
  private raf = 0;
  private hour = 18.05;
  private speedAvg = 16;
  private slowFrames = 0;
  private reflect = true;
  private hudAt = 0;
  private abort = new AbortController();

  private pos = { x: 2.35, z: 60 };
  private vel = { x: 0, z: 0 };
  private heading = Math.PI;
  private steer = 0;
  private spin = 0;
  private onFoot = false;
  private walker = { x: 0, z: 0, yaw: 0, pitch: 0, bob: 0 };
  private camPos = new THREE.Vector3();
  private look = new THREE.Vector3();
  private camReady = false;

  constructor(private canvas: HTMLCanvasElement, private opts: Options = {}) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.info.autoReset = true;

    this.mirrorTarget = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    shared.uReflect.value = this.mirrorTarget.texture;
    shared.uReflectOn.value = 1;
    this.pmrem = new THREE.PMREMGenerator(this.renderer);

    Object.assign(this.pos, { x: opts.spawn?.x ?? this.pos.x, z: opts.spawn?.z ?? this.pos.z });
    this.heading = opts.spawn?.heading ?? this.heading;
    this.hour = opts.spawn?.hour ?? this.hour;

    this.build();
    this.load();
    // Photo captures settle traffic into a repeatable arrangement, then hold it.
    if (opts.frozen) for (let n = 0; n < 150; n++) this.moveTraffic((this.clock += 1 / 30) && 1 / 30);

    const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(this.renderer, target);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.composer.addPass(new ShaderPass(GRADE));

    const signalOpt = { signal: this.abort.signal };
    window.addEventListener("keydown", this.onKey, signalOpt);
    window.addEventListener("keyup", (e) => this.keys.delete(e.code), signalOpt);
    window.addEventListener("blur", () => this.keys.clear(), signalOpt);
    const ro = new ResizeObserver(() => this.resize());
    ro.observe(canvas);
    this.abort.signal.addEventListener("abort", () => ro.disconnect());
    this.resize();
    this.raf = requestAnimationFrame(this.frame);
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.abort.abort();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      for (const mat of m.material ? [m.material].flat() : []) mat.dispose();
    });
    this.envTarget?.dispose();
    this.mirrorTarget.dispose();
    this.pmrem.dispose();
    this.composer.dispose();
    this.renderer.dispose();
  }

  // ————— public actions —————

  toggleFoot() {
    if (this.onFoot) {
      if (Math.hypot(this.walker.x - this.pos.x, this.walker.z - this.pos.z) > 5) return;
      this.onFoot = false;
    } else {
      this.onFoot = true;
      this.vel.x = this.vel.z = 0;
      const [sin, cos] = [Math.sin(this.heading), Math.cos(this.heading)];
      const near = [...this.obstacles(this.pos), ...this.movingCars(this.pos)];
      // Driver's side, the other side, behind, in front: the first with room to stand.
      for (const [right, ahead] of [[1.75, 0], [-1.75, 0], [0, -3.1], [0, 3.1]]) {
        const spot = { x: this.pos.x + cos * right + sin * ahead, z: this.pos.z - sin * right + cos * ahead };
        this.walker.x = spot.x;
        this.walker.z = spot.z;
        if (!collide(spot, 0.45, near)) break;
      }
      this.walker.yaw = this.heading;
      this.walker.pitch = 0;
      this.keepClear(this.walker);
    }
    this.camReady = false;
  }

  setHour(h: number) {
    this.hour = ((h % 24) + 24) % 24;
  }

  /** Drops the player on the street beside block (i, j). The ride costs in-game time. */
  taxi(i: number, j: number) {
    const x = i * BLOCK - LANE;
    const z = j * BLOCK + 40;
    this.hour = (this.hour + (Math.hypot(x - this.pos.x, z - this.pos.z) / 1000) * 0.05) % 24;
    this.pos = { x, z };
    this.vel = { x: 0, z: 0 };
    this.heading = 0;
    this.onFoot = false;
    this.camReady = false;
    this.traffic.forEach((t, n) => this.seedTraffic(t, n));
  }

  look2(dx: number, dy: number) {
    this.walker.yaw -= dx * 0.0032;
    this.walker.pitch = Math.max(-1.2, Math.min(1.2, this.walker.pitch - dy * 0.0032));
  }

  save() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify([...this.surveyed].slice(-6000)));
    } catch {
      // Storage can be blocked in private windows; the session still plays.
    }
  }

  private load() {
    try {
      const raw = JSON.parse(localStorage.getItem(SAVE_KEY) ?? "[]");
      if (Array.isArray(raw)) for (const k of raw) if (typeof k === "string") this.surveyed.add(k);
    } catch {
      // A corrupt or blocked save starts a fresh survey.
    }
  }

  private onKey = (e: KeyboardEvent) => {
    if (!this.active || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target instanceof HTMLElement && e.target.closest("input,[role=slider],[role=dialog]")) return;
    if (/^(Arrow|Space)/.test(e.code)) {
      if (e.target instanceof HTMLElement && e.target.closest("button,a") && e.code === "Space") return;
      e.preventDefault();
    }
    if (e.code === "KeyF" && !e.repeat) this.toggleFoot();
    this.keys.add(e.code);
  };

  // ————— scene —————

  private instanced(geo: THREE.BufferGeometry, mat: THREE.Material, count: number, cast = true) {
    const m = new THREE.InstancedMesh(geo, mat, count);
    m.frustumCulled = false;
    m.castShadow = cast;
    m.receiveShadow = true;
    m.count = 0;
    this.scene.add(m);
    return m;
  }

  private build() {
    const cells = SPAN * SPAN;
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1400, 48, 24), skyMaterial());
    this.sky.frustumCulled = false;
    this.scene.add(this.sky);
    this.envScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), skyMaterial()));

    const maxBoxes = cells * 40;
    const unit = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    unit.setAttribute("aMeta", new THREE.InstancedBufferAttribute(new Float32Array(maxBoxes * 2), 2));
    this.facades = this.instanced(unit, facadeMaterial(), maxBoxes);

    const slab = new THREE.BoxGeometry(BLOCK - 14, 0.16, BLOCK - 14).translate(0, 0.08, 0);
    slab.setAttribute("aPark", new THREE.InstancedBufferAttribute(new Float32Array(cells), 1));
    this.slabs = this.instanced(slab, groundMaterial(true), cells, false);

    this.road = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000).rotateX(-Math.PI / 2), groundMaterial(false));
    this.road.receiveShadow = true;
    this.road.frustumCulled = false;
    this.scene.add(this.road);

    const metal = patch(new THREE.MeshStandardMaterial({ color: 0x14171a, roughness: 0.5, metalness: 0.7 }), "gw-metal");
    const l = lamp();
    this.lampGlow = new THREE.MeshBasicMaterial();
    this.lamps = [this.instanced(l.post, metal, cells * 12), this.instanced(l.head, this.lampGlow, cells * 12, false)];
    this.signals = this.instanced(signal().post, metal, cells * 4);
    const bulb = new THREE.CircleGeometry(0.11, 14);
    this.bulbs = [0, 1, 2, 3].map(() => this.instanced(bulb, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), cells * 2, false));

    const bark = patch(new THREE.MeshStandardMaterial({ color: 0x2b2119, roughness: 0.95 }), "gw-metal");
    const leaf = patch(new THREE.MeshStandardMaterial({ color: 0x2f3d17, roughness: 0.75, side: THREE.DoubleSide }), "gw-metal");
    const [near, far] = [tree(), tree(false)];
    this.trees = [this.instanced(near.wood, bark, NEAR_TREES), this.instanced(near.leaves, leaf, NEAR_TREES)];
    this.farTrees = [this.instanced(far.wood, bark, FAR_TREES, false), this.instanced(far.leaves, leaf, FAR_TREES, false)];

    const fine = car();
    const c = car(false);
    const paint = () => patch(new THREE.MeshPhysicalMaterial({ roughness: 0.38, metalness: 0.55, clearcoat: 1, clearcoatRoughness: 0.05 }), "gw-paint", PAINT);
    const glass = patch(new THREE.MeshStandardMaterial({ color: 0x050708, roughness: 0.04, metalness: 0.1, envMapIntensity: 1.6 }), "gw-metal2", { occlusion: ".8" });
    const trim = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.3 }), "gw-trim");
    const front = new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 6.3, 5.2) });
    const rear = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.7, 0.02, 0.008) });
    const off = patch(new THREE.MeshStandardMaterial({ color: 0x1b0b09, roughness: 0.2 }), "gw-metal");
    const shared4 = [c.glass, c.trim, c.wheels] as const;
    const fleetPaint = paint();
    this.fleet = [
      this.instanced(c.paint, fleetPaint, TRAFFIC),
      ...shared4.map((g, i) => this.instanced(g, [glass, trim, trim][i], TRAFFIC)),
      this.instanced(c.front, front, TRAFFIC, false),
      this.instanced(c.rear, rear, TRAFFIC, false),
    ];
    this.parked = [
      this.instanced(c.paint, fleetPaint, PARKED),
      ...shared4.map((g, i) => this.instanced(g, [glass, trim, trim][i], PARKED)),
      this.instanced(c.rear, off, PARKED, false),
    ];

    const glow = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.beams = this.instanced(glow, decal(true), TRAFFIC + 1, false);
    this.blobs = this.instanced(glow, decal(false), TRAFFIC + PARKED + 1, false);
    this.beams.renderOrder = this.blobs.renderOrder = 2;

    const heroPaint = paint();
    heroPaint.color.setHex(0x0c3036);
    heroPaint.roughness = 0.3;
    const rearHero = (this.tail = new THREE.MeshBasicMaterial());
    const parts: [THREE.BufferGeometry, THREE.Material][] = [[fine.paint, heroPaint], [fine.glass, glass], [fine.trim, trim], [fine.front, front], [fine.rear, rearHero]];
    for (const [g, m] of parts) {
      const mesh = new THREE.Mesh(g, m);
      mesh.castShadow = mesh.receiveShadow = true;
      this.heroBody.add(mesh);
    }
    const w = wheel();
    for (const [x, z] of WHEELS) {
      const g = new THREE.Group();
      g.position.set(x, 0.345, z);
      const mesh = new THREE.Mesh(w, trim);
      mesh.castShadow = true;
      g.add(mesh);
      this.heroWheels.push(g);
      this.hero.add(g);
    }
    this.hero.add(this.heroBody);
    this.head.position.set(0, 1.1, 2.3);
    this.head.target.position.set(0, -0.4, 13);
    this.hero.add(this.head, this.head.target);
    this.scene.add(this.hero);

    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const cam = this.sun.shadow.camera;
    cam.left = cam.bottom = -110;
    cam.right = cam.top = 110;
    cam.near = 1;
    cam.far = 700;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.06;
    this.scene.add(this.sun, this.sun.target, this.hemi);

    for (let n = 0; n < TRAFFIC; n++) {
      const tc: TrafficCar = { axis: 0, street: 0, dir: 1, pos: 0, speed: 0, x: 0, z: 0 };
      this.seedTraffic(tc, n);
      this.traffic.push(tc);
      this.trafficPaint.push(new THREE.Color(PAINTS[Math.floor(hash(n, 3) * PAINTS.length)]));
    }
  }

  private seedTraffic(t: TrafficCar, n: number) {
    t.axis = n % 2 ? 1 : 0;
    const [across, along] = t.axis ? [this.pos.z, this.pos.x] : [this.pos.x, this.pos.z];
    t.street = Math.round(across / BLOCK) + Math.floor(hash(n, 7) * 7) - 3;
    t.dir = hash(n, 8) < 0.5 ? 1 : -1;
    t.pos = along + (hash(n, 9) - 0.5) * 2 * RANGE;
    if (Math.abs(t.pos - along) < 14) t.pos += 30;
    t.speed = 8;
  }

  /** Refill every instance buffer around the player's block. */
  private populate(ci: number, cj: number) {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const p = new THREE.Vector3();
    const s = new THREE.Vector3(1, 1, 1);
    const meta = this.facades.geometry.attributes.aMeta as THREE.InstancedBufferAttribute;
    const parkAttr = this.slabs.geometry.attributes.aPark as THREE.InstancedBufferAttribute;
    let boxes = 0;
    let slabs = 0;
    let lamps = 0;
    let trees = 0;
    let farTrees = 0;
    let lampPosts = 0;
    let posts = 0;
    const heads = [0, 0, 0, 0];
    let parked = 0;
    this.kerbside = [];
    const color = new THREE.Color();
    const place = (mesh: THREE.InstancedMesh[], n: number, x: number, y: number, z: number, ry: number, scale = 1) => {
      m.compose(p.set(x, y, z), q.setFromAxisAngle(up, ry), s.setScalar(scale));
      for (const mm of mesh) if (n < mm.instanceMatrix.count) mm.setMatrixAt(n, m);
    };

    for (let i = ci - RADIUS; i <= ci + RADIUS; i++) {
      for (let j = cj - RADIUS; j <= cj + RADIUS; j++) {
        const b = blockAt(i, j);
        const near = Math.max(Math.abs(i - ci), Math.abs(j - cj));
        const x0 = i * BLOCK;
        const z0 = j * BLOCK;
        for (const box of b.boxes) {
          if (boxes >= meta.count) break;
          m.compose(p.set(box.x, box.y + 0.16, box.z), q.identity(), s.set(box.w, box.h, box.d));
          this.facades.setMatrixAt(boxes, m);
          meta.setXY(boxes++, box.seed, box.style);
        }
        parkAttr.setX(slabs, b.park ? 1 : 0);
        place([this.slabs], slabs++, x0 + 48, 0, z0 + 48, 0);
        for (const t of b.trees) {
          if (near <= 1 && trees < NEAR_TREES) place(this.trees, trees++, t.x, 0.1, t.z, t.r, t.s);
          else if (near <= 5 && farTrees < FAR_TREES) place(this.farTrees, farTrees++, t.x, 0.1, t.z, t.r, t.s);
        }
        for (const k of [16, 48, 80]) {
          const spots: [number, number, number][] = [[7.9, k, 0], [-7.9, k, Math.PI], [k, 7.9, -Math.PI / 2], [k, -7.9, Math.PI / 2]];
          for (const [x, z, ry] of spots) {
            // Lamp heads read from far away; their posts do not.
            place([this.lamps[1]], lamps++, x0 + x, 0.16, z0 + z, ry);
            if (near <= 3) place([this.lamps[0]], lampPosts++, x0 + x, 0.16, z0 + z, ry);
          }
        }
        // Signals: post on the far-right corner, arm reaching back over the lane it controls.
        const corners: [number, number, number, number][] = [
          [7.8, 8.2, 0, 0],
          [-7.8, -8.2, Math.PI, 0],
          [-8.2, 7.8, -Math.PI / 2, 2],
          [8.2, -7.8, Math.PI / 2, 2],
        ];
        for (const [x, z, ry, group] of corners) {
          place([this.signals], posts++, x0 + x, 0.16, z0 + z, ry);
          const ox = Math.cos(ry) * -4.3;
          const oz = Math.sin(ry) * 4.3;
          const back = group === 0 ? -Math.sign(z) * 0.13 : 0;
          const side = group === 2 ? -Math.sign(x) * 0.13 : 0;
          const face = group === 0 ? 0 : Math.PI / 2;
          place([this.bulbs[group]], heads[group]++, x0 + x + ox + side, 5.68, z0 + z + oz + back, face);
          place([this.bulbs[group + 1]], heads[group + 1]++, x0 + x + ox + side, 5.04, z0 + z + oz + back, face);
        }
        if (near <= PARKED_REACH) {
          for (let n = 0; n < 9; n++) {
            for (const side of [0, 1]) {
              if (hash(i * 31 + n, j, 40 + side) > 0.42) continue;
              const along = 19 + n * 6.6;
              const flip = hash(i, j, n) > 0.5 ? 1 : -1;
              color.setHex(PAINTS[Math.floor(hash(i + n, j, 50 + side) * PAINTS.length)]);
              this.parked[0].setColorAt(parked, color);
              const x = x0 + (side ? 5.85 * flip : along);
              const z = z0 + (side ? along : 5.85 * flip);
              const [hx, hz] = side ? [0.93, 2.27] : [2.27, 0.93];
              if (near <= 1) this.kerbside.push({ x0: x - hx, x1: x + hx, z0: z - hz, z1: z + hz });
              place(this.parked, parked++, x, 0, z, side ? (flip > 0 ? Math.PI : 0) : (flip > 0 ? Math.PI / 2 : -Math.PI / 2));
            }
          }
        }
      }
    }
    const commit = (mesh: THREE.InstancedMesh, n: number) => {
      mesh.count = Math.min(n, mesh.instanceMatrix.count);
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    };
    meta.needsUpdate = parkAttr.needsUpdate = true;
    commit(this.facades, boxes);
    commit(this.slabs, slabs);
    commit(this.lamps[0], lampPosts);
    commit(this.lamps[1], lamps);
    this.trees.forEach((x) => commit(x, trees));
    this.farTrees.forEach((x) => commit(x, farTrees));
    commit(this.signals, posts);
    this.bulbs.forEach((x, k) => commit(x, heads[k]));
    this.parked.forEach((x) => commit(x, parked));
    for (let n = 0; n < parked; n++) {
      this.parked[0].getMatrixAt(n, m);
      this.blobs.setMatrixAt(TRAFFIC + 1 + n, m.multiply(BLOB));
    }
    this.blobs.count = TRAFFIC + 1 + parked;
  }

  // ————— simulation —————

  private down(...codes: string[]) {
    return codes.some((c) => this.keys.has(c));
  }

  private drive(dt: number) {
    const k = this.touch;
    const throttle = (this.down("KeyW", "ArrowUp") ? 1 : 0) - (this.down("KeyS", "ArrowDown") ? 1 : 0) + k.throttle;
    const turn = (this.down("KeyA", "ArrowLeft") ? 1 : 0) - (this.down("KeyD", "ArrowRight") ? 1 : 0) + k.steer;
    const handbrake = this.down("Space") || k.brake;

    const fx = Math.sin(this.heading);
    const fz = Math.cos(this.heading);
    let along = this.vel.x * fx + this.vel.z * fz;
    let side = this.vel.x * fz - this.vel.z * fx;

    const limit = 0.55 / (1 + Math.abs(along) * 0.055);
    this.steer += (turn * limit - this.steer) * Math.min(1, dt * 7);
    if (throttle > 0) along += (along < -0.5 ? 16 : 9.5 * Math.max(0, 1 - along / 52)) * dt * throttle;
    else if (throttle < 0) along += (along > 0.5 ? -17 : -5 * Math.max(0, 1 + along / 9)) * dt * -throttle;
    along -= along * (0.09 + (throttle === 0 ? 0.35 : 0)) * dt;
    if (handbrake) along -= Math.sign(along) * Math.min(Math.abs(along), 11 * dt);
    side *= Math.exp(-(handbrake ? 1.7 : 8.5) * dt);

    this.heading += (along / 2.8) * Math.tan(this.steer) * dt * (handbrake ? 1.35 : 1);
    const nx = Math.sin(this.heading);
    const nz = Math.cos(this.heading);
    // Keep part of the old momentum so the tail steps out under the handbrake.
    const grip = 1 - Math.exp(-(handbrake ? 2.2 : 14) * dt);
    const wx = fx * along + fz * side;
    const wz = fz * along - fx * side;
    this.vel.x = wx + (nx * along - wx) * grip;
    this.vel.z = wz + (nz * along - wz) * grip;
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;

    const near = [...this.obstacles(this.pos), ...this.movingCars(this.pos)];
    for (const o of [1.3, -1.3]) {
      const c = { x: this.pos.x + nx * o, z: this.pos.z + nz * o };
      const bx = c.x;
      const bz = c.z;
      const hit = collide(c, 0.95, near);
      if (hit) {
        const px = c.x - bx;
        const pz = c.z - bz;
        this.pos.x += px;
        this.pos.z += pz;
        // A push at one end turns the car, so it slides along a wall instead of wedging.
        this.heading += ((px * nz - pz * nx) / o) * 0.6;
        const into = this.vel.x * hit.nx + this.vel.z * hit.nz;
        if (into < 0) {
          const scrub = 1 - Math.min(0.3, -into * 0.03);
          this.vel.x = (this.vel.x - hit.nx * into * 1.2) * scrub;
          this.vel.z = (this.vel.z - hit.nz * into * 1.2) * scrub;
        }
      }
    }
    this.spin += (along / 0.345) * dt;
    this.heroBody.rotation.z = THREE.MathUtils.lerp(this.heroBody.rotation.z, this.steer * along * 0.006, 0.12);
    this.heroBody.rotation.x = THREE.MathUtils.lerp(this.heroBody.rotation.x, -throttle * 0.012, 0.1);
    const braking = handbrake || (throttle < 0 && along > 0.5);
    this.tail.color.setRGB(braking ? 6 : 1.7, braking ? 0.06 : 0.02, braking ? 0.02 : 0.008);
  }

  /** Parked cars close enough to matter this frame. */
  private obstacles(p: { x: number; z: number }) {
    return this.kerbside.filter((s) => s.x1 > p.x - 8 && s.x0 < p.x + 8 && s.z1 > p.z - 8 && s.z0 < p.z + 8);
  }

  /** Traffic close enough to touch. Streets are axis-aligned, so a plain box fits. A car that touches the player's car stops. */
  private movingCars(p: { x: number; z: number }) {
    const boxes: Footprint[] = [];
    for (const t of this.traffic) {
      const [dx, dz] = [Math.abs(t.x - p.x), Math.abs(t.z - p.z)];
      if (dx > 8 || dz > 8) continue;
      const [hx, hz] = t.axis ? [2.27, 0.93] : [0.93, 2.27];
      for (const o of [1.3, -1.3]) {
        const ex = Math.max(0, Math.abs(this.pos.x + Math.sin(this.heading) * o - t.x) - hx);
        const ez = Math.max(0, Math.abs(this.pos.z + Math.cos(this.heading) * o - t.z) - hz);
        if (Math.hypot(ex, ez) < 1) t.speed = 0;
      }
      boxes.push({ x0: t.x - hx, x1: t.x + hx, z0: t.z - hz, z1: t.z + hz });
    }
    return boxes;
  }

  /** Keep somebody on foot out of walls, traffic, parked cars and their own car. */
  private keepClear(w: { x: number; z: number }) {
    const [sin, cos] = [Math.sin(this.heading), Math.cos(this.heading)];
    const dx = w.x - this.pos.x;
    const dz = w.z - this.pos.z;
    const right = dx * cos - dz * sin;
    const ahead = dx * sin + dz * cos;
    const [overSide, overEnd] = [1.3 - Math.abs(right), 2.65 - Math.abs(ahead)];
    if (overSide > 0 && overEnd > 0) {
      // Leave through the nearest face, so walking along the car always works.
      const side = overSide < overEnd ? overSide * (Math.sign(right) || 1) : 0;
      const end = side ? 0 : overEnd * (Math.sign(ahead) || 1);
      w.x += cos * side + sin * end;
      w.z += cos * end - sin * side;
    }
    collide(w, 0.4, [...this.obstacles(w), ...this.movingCars(w)]);
  }

  private walk(dt: number) {
    const w = this.walker;
    const f = (this.down("KeyW", "ArrowUp") ? 1 : 0) - (this.down("KeyS", "ArrowDown") ? 1 : 0) + this.touch.throttle;
    const s = (this.down("KeyD") ? 1 : 0) - (this.down("KeyA") ? 1 : 0);
    w.yaw += ((this.down("ArrowLeft") ? 1 : 0) - (this.down("ArrowRight") ? 1 : 0) + this.touch.steer) * dt * 1.9;
    const v = this.down("ShiftLeft", "ShiftRight") ? 6.2 : 2.6;
    w.x += (Math.sin(w.yaw) * f - Math.cos(w.yaw) * s) * v * dt;
    w.z += (Math.cos(w.yaw) * f + Math.sin(w.yaw) * s) * v * dt;
    if (f || s) w.bob += dt * v * 2.3;
    this.keepClear(w);
  }

  private moveTraffic(dt: number) {
    const phase = this.clock % 20;
    const green = [phase < 8.5, phase >= 10 && phase < 18.5];
    const eye = this.onFoot ? this.walker : this.pos;
    for (let n = 0; n < this.traffic.length; n++) {
      const t = this.traffic[n];
      const along = t.axis ? eye.x : eye.z;
      if (t.pos - along > RANGE) t.pos -= RANGE * 2;
      else if (along - t.pos > RANGE) t.pos += RANGE * 2;
      const across = t.axis ? eye.z : eye.x;
      const drift = t.street - Math.round(across / BLOCK);
      if (Math.abs(drift) > 4) t.street -= Math.sign(drift) * 7;

      let room = 60;
      const next = t.dir > 0 ? Math.ceil((t.pos + 13.4) / BLOCK) * BLOCK : Math.floor((t.pos - 13.4) / BLOCK) * BLOCK;
      if (!green[t.axis]) room = Math.min(room, Math.abs(next - t.pos) - 15);
      for (const o of this.traffic) {
        if (o === t || o.axis !== t.axis || o.street !== t.street || o.dir !== t.dir) continue;
        const gap = (o.pos - t.pos) * t.dir;
        if (gap > 0) room = Math.min(room, gap - 6.5);
      }
      for (const p of [this.pos, eye]) {
        const lat = Math.abs((t.axis ? p.z : p.x) - this.lane(t));
        const gap = ((t.axis ? p.x : p.z) - t.pos) * t.dir;
        if (lat < 2.2 && gap > 0) room = Math.min(room, gap - 7);
      }

      const want = Math.max(0, Math.min(11.5, room * 0.8));
      t.speed += Math.max(-14 * dt, Math.min(3.4 * dt, want - t.speed));
      t.pos += t.speed * t.dir * dt;
      t.x = t.axis ? t.pos : this.lane(t);
      t.z = t.axis ? this.lane(t) : t.pos;
    }
    const set = (k: number, on: boolean) => {
      (this.bulbs[k].material as THREE.MeshBasicMaterial).color.setRGB(on ? 0.02 : 7, on ? 0.02 : 0.25, on ? 0.02 : 0.1);
      (this.bulbs[k + 1].material as THREE.MeshBasicMaterial).color.setRGB(on ? 0.3 : 0.015, on ? 5 : 0.03, on ? 2.6 : 0.02);
    };
    set(0, green[0]);
    set(2, green[1]);
  }

  /** Traffic keeps right. */
  private lane(t: TrafficCar) {
    return t.street * BLOCK + (t.axis ? t.dir * LANE : -t.dir * LANE);
  }

  private placeCars() {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Vector3(0, 1, 0);
    const one = new THREE.Vector3(1, 1, 1);
    const p = new THREE.Vector3();
    const b = new THREE.Matrix4();
    const eye = this.camera.position;
    const f = this.look;
    let n = 0;
    this.traffic.forEach((t, id) => {
      // Skip cars well behind the camera; near ones may still cast a shadow into view.
      const dx = t.x - eye.x;
      const dz = t.z - eye.z;
      if (dx * dx + dz * dz > 1600 && dx * (f.x - eye.x) + dz * (f.z - eye.z) < 0) return;
      this.fleet[0].setColorAt(n, this.trafficPaint[id]);
      const ry = t.axis ? (t.dir > 0 ? Math.PI / 2 : -Math.PI / 2) : t.dir > 0 ? 0 : Math.PI;
      m.compose(p.set(t.x, 0, t.z), q.setFromAxisAngle(e, ry), one);
      for (const part of this.fleet) part.setMatrixAt(n, m);
      this.beams.setMatrixAt(n, b.copy(m).multiply(BEAM));
      this.blobs.setMatrixAt(n + 1, b.copy(m).multiply(BLOB));
      n++;
    });
    this.fleet[0].instanceColor!.needsUpdate = true;
    const gone = b.makeScale(0, 0, 0);
    for (let k = n; k < TRAFFIC; k++) this.blobs.setMatrixAt(k + 1, gone);
    for (const part of this.fleet) {
      part.count = n;
      part.instanceMatrix.needsUpdate = true;
    }
    this.beams.setMatrixAt(n, b.makeRotationY(this.heading).setPosition(this.pos.x, 0, this.pos.z).multiply(HERO_BEAM));
    this.beams.count = n + 1;
    this.beams.instanceMatrix.needsUpdate = true;
    this.hero.position.set(this.pos.x, 0, this.pos.z);
    this.hero.rotation.y = this.heading;
    this.heroWheels.forEach((w, i) => {
      w.rotation.set(0, i < 2 ? this.steer : 0, 0);
      w.children[0].rotation.x = this.spin;
    });
    this.hero.updateMatrix();
    this.blobs.setMatrixAt(0, b.copy(this.hero.matrix).multiply(BLOB));
    this.blobs.instanceMatrix.needsUpdate = true;
  }

  private moveCamera(dt: number) {
    if (this.onFoot) {
      const w = this.walker;
      this.zoom(this.camera.aspect < 1 ? 72 : 62);
      this.camera.position.set(w.x, 1.86 + Math.sin(w.bob) * 0.035, w.z);
      this.look.set(w.x + Math.sin(w.yaw) * Math.cos(w.pitch), this.camera.position.y + Math.sin(w.pitch), w.z + Math.cos(w.yaw) * Math.cos(w.pitch));
      this.camera.lookAt(this.look);
      return;
    }
    const mode = this.opts.camera ?? "chase";
    const speed = Math.hypot(this.vel.x, this.vel.z);
    const back = mode === "low" ? 6.4 : mode === "high" ? 30 : 6.9 + speed * 0.035;
    const height = mode === "low" ? 0.95 : mode === "high" ? 46 : 2.25;
    const off = mode === "low" ? 2.1 : 0;
    const fx = Math.sin(this.heading);
    const fz = Math.cos(this.heading);
    let reach = back;
    for (let r = 1; r <= back; r += 0.5) {
      if (mode !== "high" && insideBuilding(this.pos.x - fx * r, this.pos.z - fz * r)) {
        reach = Math.max(2.2, r - 0.8);
        break;
      }
    }
    // With a parked car close behind, look over its roof instead of through it.
    let lift = 0;
    if (mode === "chase") {
      const near = this.obstacles(this.pos);
      for (let r = 2.6; r <= reach + 0.6 && !lift; r += 0.4) {
        const [x, z] = [this.pos.x - fx * r, this.pos.z - fz * r];
        if (near.some((c) => x > c.x0 - 0.5 && x < c.x1 + 0.5 && z > c.z0 - 0.5 && z < c.z1 + 0.5)) {
          lift = 2.4;
          reach = Math.min(reach, Math.max(4, r + 0.6));
        }
      }
    }
    const want = new THREE.Vector3(this.pos.x - fx * reach + fz * off, height + lift, this.pos.z - fz * reach - fx * off);
    const ahead = 6 - lift * 2;
    const aim = new THREE.Vector3(this.pos.x + fx * ahead + fz * off * 0.6, mode === "high" ? 0 : mode === "low" ? 1.75 : 1.2, this.pos.z + fz * ahead - fx * off * 0.6);
    if (!this.camReady) {
      this.camPos.copy(want);
      this.look.copy(aim);
      this.camReady = true;
    }
    this.camPos.lerp(want, 1 - Math.exp(-dt * 7));
    this.look.lerp(aim, 1 - Math.exp(-dt * 11));
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.look);
    this.zoom((this.camera.aspect < 1 ? 74 : 56) + Math.min(12, speed * 0.28));
  }

  private zoom(fov: number) {
    if (Math.abs(fov - this.camera.fov) < 0.05) return;
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
  }

  // ————— rendering —————

  private renderMirror() {
    const c = this.camera;
    c.updateMatrixWorld();
    this.mirror.position.set(c.position.x, -c.position.y, c.position.z);
    const f = new THREE.Vector3(0, 0, -1).applyQuaternion(c.quaternion);
    const u = new THREE.Vector3(0, 1, 0).applyQuaternion(c.quaternion);
    this.mirror.up.set(u.x, -u.y, u.z);
    this.mirror.lookAt(this.mirror.position.x + f.x, this.mirror.position.y - f.y, this.mirror.position.z + f.z);
    this.mirror.projectionMatrix.copy(c.projectionMatrix);
    this.mirror.updateMatrixWorld();
    shared.uReflectMat.value
      .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(this.mirror.projectionMatrix)
      .multiply(this.mirror.matrixWorldInverse);

    const hidden = [this.road, this.slabs, this.beams, this.blobs, this.signals, this.lamps[0], ...this.farTrees];
    hidden.forEach((h) => (h.visible = false));
    const auto = this.renderer.shadowMap.autoUpdate;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.setRenderTarget(this.mirrorTarget);
    this.renderer.clear();
    this.renderer.render(this.scene, this.mirror);
    this.renderer.setRenderTarget(null);
    this.renderer.shadowMap.autoUpdate = auto;
    hidden.forEach((h) => (h.visible = true));
  }

  private relight() {
    setTimeOfDay(this.hour, this.sun, this.hemi);
    const lampOn = shared.uLamp.value;
    // Sunlit walls are not light sources, so only the sun itself blooms by day.
    this.bloom.threshold = 1.2 + 2.6 * (1 - shared.uNight.value);
    this.lampGlow.color.setRGB(0.05 + 13 * lampOn, 0.05 + 7.6 * lampOn, 0.05 + 3.2 * lampOn);
    this.head.intensity = 760 * lampOn;
    (this.beams.material as THREE.ShaderMaterial).uniforms.uPower.value = lampOn;
    const eye = this.onFoot ? this.walker : this.pos;
    // Snap the shadow frustum to texels so edges do not crawl while driving.
    const step = 220 / 2048;
    const sx = Math.round(eye.x / step) * step;
    const sz = Math.round(eye.z / step) * step;
    this.sun.target.position.set(sx, 0, sz);
    this.sun.position.multiplyScalar(350).add(this.sun.target.position);
    if (Math.abs(this.hour - this.envHour) > 0.12) {
      this.envHour = this.hour;
      const next = this.pmrem.fromScene(this.envScene, 0, 0.1, 100);
      this.envTarget?.dispose();
      this.envTarget = next;
      this.scene.environment = next.texture;
    }
    this.scene.environmentIntensity = 0.95 + 1.5 * (1 - shared.uNight.value) * Math.max(0, shared.uSunDir.value.y);
  }

  private resize() {
    const w = this.canvas.clientWidth || 1;
    const h = this.canvas.clientHeight || 1;
    const ratio = this.opts.pixelRatio ?? Math.min(window.devicePixelRatio, 1.75) * this.scale;
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(ratio);
    this.composer.setSize(w, h);
    this.mirrorTarget.setSize(Math.ceil((w * ratio) / 2), Math.ceil((h * ratio) / 2));
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }
  private scale = 1;

  /**
   * Step resolution, then reflections, down when a machine cannot hold ~45 fps.
   * Vsync can hide the gain of a single step, so two are tried. If neither helps
   * the frame rate is capped (battery saver, a 30 Hz display): both are undone,
   * and nothing more happens unless frames later get slower than that cap.
   */
  private adapt(ms: number) {
    if (this.opts.frozen || ms > 250) return;
    this.speedAvg += (ms - this.speedAvg) * 0.05;
    // A step that helped is kept for good, however long ago it was.
    if (this.trial && this.speedAvg < this.trial.ms * 0.93) this.trial = null;
    this.slowFrames = this.speedAvg > Math.max(22, this.cap * 1.2) ? this.slowFrames + 1 : 0;
    if (this.slowFrames < 75) return;
    this.slowFrames = 0;
    if (this.trial && this.trial.steps >= 2) {
      this.cap = this.speedAvg;
      this.scale = this.trial.scale;
      this.setReflect(this.trial.reflect);
      this.trial = null;
      this.resize();
      return;
    }
    if (this.scale <= 0.5 && !this.reflect) return;
    this.trial ??= { ms: this.speedAvg, scale: this.scale, reflect: this.reflect, steps: 0 };
    this.trial.steps++;
    if (this.scale > 0.5) {
      this.scale *= 0.8;
      this.resize();
    } else this.setReflect(false);
  }
  private cap = 0;
  private trial: { ms: number; scale: number; reflect: boolean; steps: number } | null = null;

  private setReflect(on: boolean) {
    this.reflect = on;
    shared.uReflectOn.value = on ? 1 : 0;
  }

  private frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame);
    const ms = now - this.last;
    this.last = now;
    if (!this.active) this.keys.clear();
    this.adapt(ms);
    const dt = this.opts.frozen ? 0 : Math.min(0.05, ms / 1000);
    this.clock += dt;
    shared.uTime.value = this.clock;
    if (!this.opts.frozen) this.hour = (this.hour + dt / 60) % 24;

    if (this.onFoot) this.walk(dt);
    else this.drive(dt);
    this.moveTraffic(dt);

    const eye = this.onFoot ? this.walker : this.pos;
    const ci = Math.floor(eye.x / BLOCK);
    const cj = Math.floor(eye.z / BLOCK);
    if (ci !== this.center.i || cj !== this.center.j) {
      this.center = { i: ci, j: cj };
      this.populate(ci, cj);
      this.road.position.set(ci * BLOCK, 0, cj * BLOCK);
      for (const [a, b] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) this.surveyed.add(`${ci + a + (eye.x / BLOCK - ci > 0.5 ? 1 : 0)},${cj + b + (eye.z / BLOCK - cj > 0.5 ? 1 : 0)}`);
      this.save();
    }
    this.placeCars();
    this.moveCamera(dt);
    this.sky.position.copy(this.camera.position);
    this.relight();
    if (this.reflect) this.renderMirror();
    this.composer.render();

    if (now - this.hudAt > 100) {
      this.hudAt = now;
      this.onHud({
        speed: Math.hypot(this.vel.x, this.vel.z) * 3.6,
        hour: this.hour,
        district: districtName(ci, cj),
        onFoot: this.onFoot,
        nearCar: Math.hypot(this.walker.x - this.pos.x, this.walker.z - this.pos.z) < 5,
        surveyed: this.surveyed.size,
        x: eye.x,
        z: eye.z,
        heading: this.onFoot ? this.walker.yaw : this.heading,
      });
    }
  };
}

const RANGE = BLOCK * 4;
/** Shut lines, sills and handles, drawn in the car's own space so they cost no geometry. */
const PAINT = {
  occlusion: "1.25",
  vertexHead: "varying vec3 vL;",
  vertexMain: "vL=position;",
  coat: "material.clearcoat*=1.-gwGap; material.roughness=mix(material.roughness,1.,gwGap);",
  head: `varying vec3 vL; float gwGap;
    float seam(float d){ float w=max(fwidth(d),.0015); return (1.-smoothstep(.004,.004+w*1.3,abs(d)))*.85; }
    float within(float x,float a,float b){ return step(a,x)*step(x,b); }`,
  color: `{ float flank=step(.62,abs(vL.x)); float y=vL.y, z=vL.z, gap=0.;
    gap+=flank*within(y,.36,.95)*(seam(z-.74+.1*(y-.4))+seam(z+.62-.16*(y-.4)));
    gap+=flank*within(z,-.62,.74)*seam(y-.36);
    gap+=(1.-flank)*step(.72,y)*(seam(z-.98)*step(y,1.1)+seam(z+1.62)*step(y,1.15));
    gap+=step(.86,y)*step(.8,abs(z))*step(y,1.1)*seam(abs(vL.x)-.7)*step(z,-1.62);
    gap+=step(z,-2.1)*seam(y-.5)*.8+step(2.,z)*seam(y-.52)*.8;
    float handle=flank*within(z,-.5,-.26)*within(y,.79,.815);
    float sill=(1.-smoothstep(.33,.37,y))*step(abs(z),2.3);
    gwGap=max(clamp(gap,0.,1.),max(sill,handle)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.004),gwGap); }`,
  // Clearcoat under street lamps: a soft wrap plus a glint, so dark cars keep their shape at night.
  emissive: `{ vec3 wn=normalize(vWN), cv=normalize(cameraPosition-vW), up=normalize(wn+vec3(0.,.9,0.));
    float rim=pow(clamp(1.-dot(wn,cv),0.,1.),3.);
    vec3 coat=diffuseColor.rgb*1.6+(.022+.06*rim)*(1.-gwGap);
    totalEmissiveRadiance+=coat*(lampLight(vW,up)*uLamp*.55+(uFog*1.6+vec3(.24,.29,.36))*uNight*(.4+.6*max(wn.y,0.)+rim)); }`,
};
const NEAR_TREES = 9 * 26;
const FAR_TREES = 900;
const BEAM = new THREE.Matrix4().makeTranslation(0, 0.05, 8.4).multiply(new THREE.Matrix4().makeScale(5.4, 1, 12.5));
const HERO_BEAM = new THREE.Matrix4().makeTranslation(0, 0.05, 13.2).multiply(new THREE.Matrix4().makeScale(10.5, 1, 22));
const BLOB = new THREE.Matrix4().makeTranslation(0, 0.035, 0).multiply(new THREE.Matrix4().makeScale(2.7, 1, 5.5));

/** Ground decals: additive headlight spill, or a soft contact shadow under a car. */
function decal(beam: boolean) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: beam ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { uPower: { value: 1 } },
    vertexShader: `varying vec2 vP; void main(){ vP=position.xz*2.; gl_Position=projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.); }`,
    fragmentShader: beam
      ? `varying vec2 vP; uniform float uPower; void main(){ float t=(vP.y+1.)*.5; float w=mix(.3,.95,t);
          float a=(1.-smoothstep(0.,w,abs(vP.x)))*smoothstep(0.,.12,t)*pow(max(1.-t,0.),1.6); gl_FragColor=vec4(vec3(.2,.175,.135)*a*uPower,1.); }`
      : `varying vec2 vP; void main(){ vec2 q=max(abs(vP)-vec2(.52,.74),0.)/vec2(.48,.26); float a=1.-smoothstep(0.,1.,length(q)); gl_FragColor=vec4(0.,0.,0.,a*.82); }`,
  });
}

const GRADE = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
    void main(){ vec3 c=texture2D(tDiffuse,vUv).rgb; vec2 q=vUv-.5;
      c=mix(c,c*c*(3.-2.*c),.22); c*=1.-dot(q,q)*.5; c+=(h(gl_FragCoord.xy)-.5)*.014; gl_FragColor=vec4(c,1.); }`,
};
